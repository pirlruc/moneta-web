/*
 * Health probe of the moneta-web image. It asks the server of its own container for "/"
 * and exits 0 only when a complete answer head with status 200 arrives in time. It reads
 * no argument, variable, or file, and it starts no program.
 */
#include <netinet/in.h>
#include <signal.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>

enum { PORT = 8080, SECONDS = 2, HEAD_LIMIT = 4096 };

/* A handler, because process 1 of a container ignores a signal that has none. */
static void expired(int signal_number) {
    (void)signal_number;
    _exit(1);
}

static int request_head(int fd) {
    static const char request[] = "HEAD / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n";
    size_t sent = 0;
    while (sent < sizeof request - 1) {
        ssize_t written = send(fd, request + sent, sizeof request - 1 - sent, MSG_NOSIGNAL);
        if (written <= 0) {
            return 0;
        }
        sent += (size_t)written;
    }
    return 1;
}

static int is_ok(const char *head) {
    return strncmp(head, "HTTP/1.1 200 ", 13) == 0 || strncmp(head, "HTTP/1.0 200 ", 13) == 0;
}

int main(void) {
    struct sigaction on_alarm = {.sa_handler = expired};
    if (sigaction(SIGALRM, &on_alarm, NULL) != 0) {
        return 1;
    }
    alarm(SECONDS); /* One limit for connect, send, and every read. */

    struct sockaddr_in server = {.sin_family = AF_INET,
                                 .sin_port = htons(PORT),
                                 .sin_addr = {.s_addr = htonl(INADDR_LOOPBACK)}};
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0 || connect(fd, (const struct sockaddr *)&server, sizeof server) != 0 ||
        !request_head(fd)) {
        return 1;
    }

    char head[HEAD_LIMIT + 1];
    size_t used = 0;
    while (used < HEAD_LIMIT) {
        ssize_t received = recv(fd, head + used, HEAD_LIMIT - used, 0);
        if (received <= 0) {
            break;
        }
        used += (size_t)received;
        head[used] = '\0';
        if (strstr(head, "\r\n\r\n") != NULL) {
            return is_ok(head) ? 0 : 1;
        }
    }
    return 1; /* Closed early, or a head that does not fit. */
}
