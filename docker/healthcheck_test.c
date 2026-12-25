/*
 * Tests of healthcheck.c. The image build runs them without a network, so 127.0.0.1:8080
 * is free. Each case starts the probe against one fake server.
 * Usage: healthcheck_test PATH_OF_PROBE
 */
#include <netinet/in.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

enum behaviour {
    NO_SERVER, /* nothing listens */
    CLOSE,     /* send both parts, then close */
    HOLD,      /* send both parts, then keep the connection open */
    TRICKLE    /* send the first part one byte at a time, two bytes a second */
};

struct test_case {
    const char *name;
    enum behaviour behaviour;
    const char *first;
    const char *second;
    int status;
};

#define OK_HEAD "HTTP/1.1 200 OK\r\nContent-Length: 0\r\n\r\n"

static char long_head[6000];

static const struct test_case cases[] = {
    {"200", CLOSE, OK_HEAD, "", 0},
    {"200 in two parts", CLOSE, "HTTP/1.1 2", "00 OK\r\n\r\n", 0},
    {"200 on an open connection", HOLD, OK_HEAD, "", 0},
    {"connection refused", NO_SERVER, "", "", 1},
    {"500", CLOSE, "HTTP/1.1 500 Internal Server Error\r\n\r\n", "", 1},
    {"404", CLOSE, "HTTP/1.1 404 Not Found\r\n\r\n", "", 1},
    {"301", CLOSE, "HTTP/1.1 301 Moved Permanently\r\n\r\n", "", 1},
    {"2000 is not 200", CLOSE, "HTTP/1.1 2000 OK\r\n\r\n", "", 1},
    {"not HTTP", CLOSE, "200 OK\r\n\r\n", "", 1},
    {"never answers", HOLD, "", "", 1},
    {"closes without an answer", CLOSE, "", "", 1},
    {"part of the status line, then closes", CLOSE, "HTTP/1.1 2", "", 1},
    {"part of the status line, then silent", HOLD, "HTTP/1.1 2", "", 1},
    {"200 without the end of the head, then closes", CLOSE, "HTTP/1.1 200 OK\r\n", "", 1},
    {"200 without the end of the head, then silent", HOLD, "HTTP/1.1 200 OK\r\n", "", 1},
    {"answer that trickles", TRICKLE, OK_HEAD, "", 1},
    {"head that does not fit", CLOSE, long_head, "", 1},
};

static void fail(const char *what) {
    perror(what);
    exit(2);
}

static void pause_ms(long milliseconds) {
    struct timespec wait = {milliseconds / 1000, (milliseconds % 1000) * 1000000L};
    nanosleep(&wait, NULL);
}

static double now(void) {
    struct timespec moment;
    clock_gettime(CLOCK_MONOTONIC, &moment);
    return (double)moment.tv_sec + (double)moment.tv_nsec / 1e9;
}

static int listener(void) {
    struct sockaddr_in address = {.sin_family = AF_INET,
                                  .sin_port = htons(8080),
                                  .sin_addr = {.s_addr = htonl(INADDR_LOOPBACK)}};
    int reuse = 1;
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0 || setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &reuse, sizeof reuse) != 0 ||
        bind(fd, (const struct sockaddr *)&address, sizeof address) != 0 || listen(fd, 1) != 0) {
        fail("listen on 127.0.0.1:8080");
    }
    return fd;
}

static void put(int fd, const char *text, size_t length) {
    if (length > 0 && send(fd, text, length, MSG_NOSIGNAL) < 0) {
        return; /* The probe has already gone. */
    }
}

/* Returns the connection, which stays open until the probe has ended. */
static int has_ended(pid_t child) {
    siginfo_t state = {0};
    return waitid(P_PID, (id_t)child, &state, WEXITED | WNOHANG | WNOWAIT) == 0 &&
           state.si_pid == child;
}

static int serve(int server, pid_t child, const struct test_case *test, int *request_is_right) {
    char request[512] = {0};
    int fd = accept(server, NULL, NULL);
    if (fd < 0 || recv(fd, request, sizeof request - 1, 0) <= 0) {
        fail("read the request");
    }
    *request_is_right = strncmp(request, "HEAD / HTTP/1.1\r\n", 17) == 0;
    if (test->behaviour == TRICKLE) {
        for (const char *byte = test->first; *byte != '\0' && !has_ended(child); byte++) {
            put(fd, byte, 1);
            pause_ms(500);
        }
        return fd;
    }
    put(fd, test->first, strlen(test->first));
    pause_ms(50);
    put(fd, test->second, strlen(test->second));
    if (test->behaviour == CLOSE) {
        shutdown(fd, SHUT_WR);
    }
    return fd;
}

static int run(const char *probe, const struct test_case *test) {
    int server = test->behaviour == NO_SERVER ? -1 : listener();
    int request_is_right = 1;
    int connection = -1;
    double started = now();
    pid_t child = fork();
    if (child < 0) {
        fail("fork");
    }
    if (child == 0) {
        /* The argument has to change nothing. */
        execl(probe, probe, "http://192.0.2.1/", (char *)NULL);
        _exit(127);
    }
    if (server >= 0) {
        connection = serve(server, child, test, &request_is_right);
    }
    int result = 0;
    if (waitpid(child, &result, 0) != child) {
        fail("wait for the probe");
    }
    double seconds = now() - started;
    if (connection >= 0) {
        close(connection);
        close(server);
    }
    int status = WIFEXITED(result) ? WEXITSTATUS(result) : 128;
    int passed = status == test->status && seconds < 5.0 && request_is_right;
    printf("%s  exit %d in %.2f s  %s\n", passed ? "ok  " : "FAIL", status, seconds, test->name);
    return passed;
}

int main(int argc, char **argv) {
    if (argc != 2) {
        fputs("usage: healthcheck_test PATH_OF_PROBE\n", stderr);
        return 2;
    }
    alarm(120); /* The longest wait of this program. */
    setvbuf(stdout, NULL, _IONBF, 0);
    memset(long_head, 'a', sizeof long_head - 1);
    memcpy(long_head, "HTTP/1.1 200 OK\r\nX-Long: ", 25);
    int failed = 0;
    for (size_t index = 0; index < sizeof cases / sizeof cases[0]; index++) {
        failed += !run(argv[1], &cases[index]);
    }
    return failed == 0 ? 0 : 1;
}
