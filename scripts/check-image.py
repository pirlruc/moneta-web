#!/usr/bin/env python3
"""Check a built image of moneta-web: its files, and what it answers while it runs.

The container runs as a deployment has to run it: read-only root, /tmp in memory, no
capability, no new privilege. Every wait has a limit, and the container is removed.

Usage: check-image.py IMAGE
"""

from __future__ import annotations

import http.client
import re
import secrets
import socket
import subprocess
import sys
import tarfile
import tempfile
import time

SECURITY = {
    "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; "
    "img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; "
    "form-action 'self'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
    "Cross-Origin-Opener-Policy": "same-origin",
}
IMMUTABLE = "public, max-age=31536000, immutable"
PROBE = "/usr/bin/moneta-healthcheck"
SHELLS = {"sh", "ash", "bash", "dash", "busybox", "wget"}
# Docker adds these to every container that it creates.
ADDED = re.compile(r"^(\.dockerenv|dev(/.*)?|etc/(hostname|hosts|resolv\.conf|mtab))$")
# nginx, the probe, the libraries, and the modules that OpenSSL can load.
PROGRAMS = re.compile(
    r"^(usr/sbin/nginx|usr/bin/moneta-healthcheck|(usr/)?lib/((engines-3|ossl-modules)/)?[^/]+\.so[.0-9]*)$"
)

problems: list[str] = []


def expect(condition: bool, what: str) -> None:
    """Record a problem when the condition is false."""
    if not condition:
        problems.append(what)


def docker(*args: str) -> str:
    """Run one docker command and return what it printed, errors included."""
    done = subprocess.run(
        ["docker", *args], stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        text=True, timeout=120, check=False,
    )
    if done.returncode != 0:
        raise RuntimeError(f"docker {args[0]} failed: {done.stdout.strip()}")
    return done.stdout


def check_files(image: str) -> None:
    """Root owns every file, nothing but /tmp is writable, and only two programs exist."""
    # A warning about the platform comes before the id.
    container = docker("create", image).split()[-1]
    try:
        with tempfile.NamedTemporaryFile() as archive:
            docker("export", "-o", archive.name, container)
            with tarfile.open(archive.name) as tree:
                for entry in tree.getmembers():
                    check_entry(entry)
    finally:
        docker("rm", "-f", container)


def check_entry(entry: tarfile.TarInfo) -> None:
    """Check one file of the image."""
    name = entry.name
    if ADDED.match(name):
        return
    expect(name.rsplit("/", 1)[-1] not in SHELLS, f"/{name}: a shell is in the image")
    expect(entry.uid == 0, f"/{name}: owner is {entry.uid}, not root")
    if entry.issym():
        return
    expect(name == "tmp" or not entry.mode & 0o022, f"/{name}: writable by others than root")
    if entry.isfile():
        expect(not entry.mode & 0o6000, f"/{name}: setuid or setgid")
        expect(not entry.mode & 0o111 or bool(PROGRAMS.match(name)), f"/{name}: unknown program")


def fetch(port: int, path: str, method: str = "GET", headers: dict | None = None) -> tuple:
    """Return status, headers, and body. A redirect is not followed."""
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
    try:
        connection.request(method, path, headers=headers or {})
        answer = connection.getresponse()
        return answer.status, answer.headers, answer.read()
    finally:
        connection.close()


def raw(port: int, request: bytes) -> tuple:
    """Send bytes that are not a request, and return what a fetch returns."""
    with socket.create_connection(("127.0.0.1", port), timeout=10) as connection:
        connection.sendall(request)
        answer = b""
        while chunk := connection.recv(4096):
            answer += chunk
    head, _, body = answer.partition(b"\r\n\r\n")
    lines = head.decode("latin-1").split("\r\n")
    headers = http.client.HTTPMessage()
    for line in lines[1:]:
        name, _, value = line.partition(": ")
        headers[name] = value
    return int(lines[0].split()[1]), headers, body


def check_answer(label: str, answer: tuple, status: int, cache: str | None) -> None:
    """Check one answer, and print its row of the table."""
    got, headers, _ = answer
    expect(got == status, f"{label}: status {got}, expected {status}")
    for name, value in SECURITY.items():
        expect(headers.get_all(name) == [value], f"{label}: {name} is {headers.get_all(name)}")
    expect(headers.get("Cache-Control") == cache,
           f"{label}: Cache-Control is {headers.get('Cache-Control')!r}, expected {cache!r}")
    sent = sum(headers.get(name) is not None for name in SECURITY)
    print(f"  {label:<34} {got}  security {sent}/{len(SECURITY)}  "
          f"cache: {headers.get('Cache-Control') or '-'}  "
          f"encoding: {headers.get('Content-Encoding') or '-'}")


def check_paths(port: int) -> None:
    """Every kind of path sends the headers, and only a hashed asset is immutable."""
    entry = fetch(port, "/")
    check_answer("GET /", entry, 200, "no-cache")
    for path in ("/dashboard", "/index.html", "/assets"):
        answer = fetch(port, path)
        check_answer(f"GET {path}", answer, 200, "no-cache")
        expect(answer[2] == entry[2], f"{path}: not the entry page")
    assets = re.findall(r'(?:src|href)="(/assets/[^"]+)"', entry[2].decode())
    expect(len(assets) >= 2, f"the entry page names {len(assets)} assets")
    for path in assets:
        check_answer(f"GET {path}", fetch(port, path), 200, IMMUTABLE)
        packed = fetch(port, path, headers={"Accept-Encoding": "gzip"})
        check_answer(f"GET {path} (gzip)", packed, 200, IMMUTABLE)
        expect(packed[1].get("Content-Encoding") == "gzip", f"{path}: not compressed")
    tag = entry[1].get("ETag")
    expect(tag is not None, "/: no ETag, so it cannot be revalidated")
    again = fetch(port, "/", headers={"If-None-Match": tag or ""})
    check_answer("GET / (If-None-Match)", again, 304, "no-cache")
    for path in ("/assets/missing-0000.js", "/assets/"):
        answer = fetch(port, path)
        check_answer(f"GET {path}", answer, 404, None)
        expect(b'id="root"' not in answer[2], f"{path}: answers with the entry page")
    check_answer("POST / (error page)", fetch(port, "/", "POST"), 405, None)
    check_answer("bad request (error page)", raw(port, b"nonsense\r\n\r\n"), 400, None)


def check_log(name: str, port: int) -> None:
    """No request leaves its query string in the log, whatever its outcome."""
    mark = f"query{secrets.token_hex(8)}"
    referer = {"Referer": f"http://127.0.0.1/transactions?q={mark}"}
    fetch(port, f"/transactions?q={mark}", headers=referer)
    fetch(port, f"/assets/missing.js?q={mark}")
    fetch(port, f"/index.html/x?q={mark}")
    fetch(port, f"/{'a' * 300}?q={mark}")
    fetch(port, f"/?q={mark}", "POST")
    raw(port, f"POST /?q={mark} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n"
              "Content-Length: 99999999\r\n\r\n".encode())
    time.sleep(1)
    log = docker("logs", name)
    expect(mark not in log, "the log holds a query string")
    expect('"GET /transactions HTTP/1.1" 200' in log, "the log does not hold the path")
    line = next((row for row in log.splitlines() if "/transactions" in row), "none")
    print(f"  log line of /transactions?q=...: {line}")


def wait_healthy(name: str) -> None:
    """Wait at most 30 seconds for the health check of the image."""
    state = "unknown"
    for _ in range(60):
        state = docker("inspect", "-f", "{{.State.Status}} {{.State.Health.Status}}", name).strip()
        if state == "running healthy":
            return
        time.sleep(0.5)
    raise RuntimeError(f"not healthy in 30 s: {state}\n{docker('logs', name)}")


def check_running(image: str) -> None:
    """Start the image hardened and check what it answers."""
    name = f"moneta-web-check-{secrets.token_hex(4)}"
    docker("run", "-d", "--name", name, "--read-only", "--tmpfs", "/tmp", "--cap-drop", "ALL",
           "--security-opt", "no-new-privileges", "--memory", "64m", "--pids-limit", "64",
           "--health-interval", "1s", "-p", "127.0.0.1::8080", image)
    try:
        wait_healthy(name)
        port = int(docker("port", name, "8080/tcp").splitlines()[0].rsplit(":", 1)[1])
        check_paths(port)
        check_log(name, port)
        expect("[alert]" not in docker("logs", name), "nginx logged an alert")
        docker("exec", name, PROBE)
    finally:
        docker("rm", "-f", name)


def main() -> int:
    """Run every check and print every problem."""
    if len(sys.argv) != 2:
        print(__doc__, file=sys.stderr)
        return 2
    image = sys.argv[1]
    user = docker("image", "inspect", "-f", "{{.Config.User}}", image).strip()
    expect(bool(re.match(r"^[1-9][0-9]*(:[1-9][0-9]*)?$", user)), f"user is {user!r}, not a non-root number")
    for check in (check_files, check_running):
        try:
            check(image)
        except (RuntimeError, OSError, http.client.HTTPException) as error:
            problems.append(f"{check.__name__}: {error}")
    for problem in problems:
        print(f"error: {problem}", file=sys.stderr)
    if problems:
        return 1
    print("image checks passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
