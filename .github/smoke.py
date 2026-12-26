"""Scaffold and exercise Cloud SDK templates from this checkout."""

import json
import os
import socket
import subprocess
import sys
import time
from contextlib import ExitStack, contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]

# Paths are relative to the app's api gateway or the generated service's host.
# Each check specifies the path, expected status, response text and optional curl args.
HELLO = [("/hello/World", 200, "Hello, World!")]
GREETING = [("/sample-svc", 200, "Hello from sample-svc!")]
TODO = [("/sample-svc/todos", 201, "Buy milk", "--json", '{"title":"Buy milk"}')]
NOTES = [("/sample-svc/notes", 201, "Shopping", "--json", '{"title":"Shopping","body":"Milk"}')]
URL = [("/sample-svc/url", 201, "example.org", "--json", '{"url":"https://example.org"}')]
SITES = [("/sample-svc/sites", 200, '"sites"')]
EVENTS = [("/sample-svc/events", 200, '"events"')]
HEALTH = [("/health", 204, "")]
TEMPORAL = "apps/temporal-orders"

PROBES = {
    "apps/fastapi-postgres-queue": [("/orders/1001/receipt", 202, "message_id", "-X", "POST")],
    "apps/hello-world-go": HELLO,
    "apps/hello-world-python": HELLO,
    "apps/hello-world-rust": HELLO,
    "apps/hello-world-typescript": HELLO,
    "apps/nextjs-postgres": [("/guestbook/entries", 200, '"entries"'), ("/", 200, "<h1>Guestbook</h1>")],
    "apps/polar-checkout": [("/confirmation", 200, "Thanks. You can close this tab.")],
    "apps/resend-go": HEALTH,
    "apps/resend-typescript": HEALTH,
    "apps/uptime-monitor": [
        ("/site/sites", 200, '"sites"'),
        ("/monitor/status", 200, '"sites"'),
        ("/notify/alerts", 200, '"alerts"'),
    ],
    "services/go-hello-world": GREETING,
    "services/go-slack-bot": [("/sample-svc", 200, "cowsay")],
    "services/go-todo-api": TODO,
    "services/go-uptime-monitor": SITES,
    "services/go-url-shortener": URL,
    "services/go-webhook-processor": EVENTS,
    "services/python-django": NOTES,
    "services/python-fastapi": NOTES,
    "services/python-flask": NOTES,
    "services/python-hello-world": GREETING,
    "services/python-starlette": [("/sample-svc/exports", 202, '"id"', "-X", "POST")],
    "services/rust-axum": TODO,
    "services/rust-axum-object-storage": [("/sample-svc/orders/1001", 200, "2499")],
    "services/rust-hello-world": GREETING,
    "services/typescript-adonisjs": [
        (
            "/sample-svc/auth/signup",
            200,
            '"token"',
            "--json",
            '{"email":"test@example.com","password":"testing123","passwordConfirmation":"testing123","fullName":"Ada"}',
        ),
    ],
    "services/typescript-clerk": [("/sample-svc/profile", 503, "ClerkJwtKey")],
    "services/typescript-directus": [("/sample-svc/blog", 200, "Hello from Directus on Encore")],
    "services/typescript-elysia": [("/sample-svc/shows/matinee", 200, '"remaining"')],
    "services/typescript-express": [("/sample-svc/shipments/order-1001", 202, "Accepted", "-X", "POST")],
    "services/typescript-fastify": TODO,
    "services/typescript-file-upload": [("/sample-svc/files", 200, '"files"')],
    "services/typescript-hello-world": GREETING,
    "services/typescript-hono": [
        ("/sample-svc/drafts", 201, '"id"', "-H", "Content-Type: text/plain", "-d", "Draft"),
    ],
    "services/typescript-nestjs": [
        ("/sample-svc/notes", 202, '"digest"', "-F", "file=@sample-svc/README.md;type=text/plain"),
    ],
    "services/typescript-nextjs": [("/api/entries", 200, '"entries"')],
    "services/typescript-primitive": [("/sample-svc/estimate", 503, "PrimitiveReadKey")],
    "services/typescript-prisma": [("/sample-svc/users", 200, '"result"')],
    "services/typescript-resend": [
        (
            "/sample-svc/send",
            202,
            "Email queued",
            "--json",
            '{"to":"test@example.invalid","subject":"Hello","html":"Test"}',
        ),
    ],
    "services/typescript-sentry": [("/sample-svc/users?page=1&limit=2", 200, '"data"')],
    "services/typescript-signup-events": [
        ("/sample-svc/users", 201, "Ada", "--json", '{"name":"Ada","email":"test@example.invalid"}'),
    ],
    "services/typescript-slack-bot": [("/sample-svc/cowsay", 503, "SlackSigningSecret", "-X", "POST")],
    "services/typescript-stripe": [("/sample-svc/payments", 200, '"payments"')],
    "services/typescript-todo-api": TODO,
    "services/typescript-uptime-monitor": SITES,
    "services/typescript-url-shortener": URL,
    "services/typescript-webhook-processor": EVENTS,
}


def run(cwd, *args, **kwargs):
    return subprocess.run(args, cwd=cwd, check=True, timeout=600, stdin=subprocess.DEVNULL, **kwargs)


def scaffold(template, app):
    kind, name = template.split("/")
    if kind == "apps":
        cwd = app.parent
        command = ["encore", "app", "new", app.name, "--llm-rules", "none"]
    else:
        app.mkdir()
        run(app, "encore", "app", "init")
        cwd = app
        command = ["encore", "service", "new", "sample-svc"]
    # The CLI can exit successfully after an install failure. Don't let a later
    # test or dev command silently repair the scaffold.
    result = subprocess.run(
        [*command, "--template", name],
        cwd=cwd,
        check=False,
        text=True,
        timeout=600,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
    )
    print(result.stdout, flush=True)
    result.check_returncode()
    for warning in ("could not install dependencies", "could not complete the go module"):
        if warning in result.stdout.lower():
            raise RuntimeError(warning)


@contextmanager
def server(cwd, port, *command):
    with subprocess.Popen(command, cwd=cwd, stdin=subprocess.DEVNULL) as proc:
        try:
            deadline = time.monotonic() + 120
            while time.monotonic() < deadline:
                if proc.poll() is not None:
                    raise RuntimeError(f"{command[0]} exited before listening on {port}")
                try:
                    socket.create_connection(("127.0.0.1", port), timeout=1).close()
                    break
                except OSError:
                    time.sleep(0.25)
            else:
                raise TimeoutError(f"{command[0]} did not listen on {port}")
            yield
        finally:
            proc.terminate()
            try:
                proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                proc.kill()


def exercise(template, app):
    with socket.socket() as sock:
        # The existing Temporal smoke script explicitly uses localhost:4000.
        sock.bind(("127.0.0.1", 4000 if template == TEMPORAL else 0))
        port = sock.getsockname()[1]
    with ExitStack() as stack:
        if template == TEMPORAL:
            with socket.socket() as sock:
                sock.bind(("127.0.0.1", 7233))
            stack.enter_context(
                server(app, 7233, "temporal", "server", "start-dev", "--headless", "--ip", "127.0.0.1")
            )
        stack.enter_context(
            server(app, port, "encore", "run", "--port", str(port), "--watch=false", "--ui", "plain")
        )
        if template == TEMPORAL:
            run(app, "npm", "--prefix", "temporal", "run", "smoke")
            return

        host = "api.localhost" if template.startswith("apps/") else "sample-svc.localhost"
        if template == "services/typescript-directus":
            host = "localhost"
        for path, expected, marker, *args in PROBES[template]:
            response = run(
                app,
                "curl",
                "-qsS",
                "--noproxy",
                "*",
                "--max-time",
                "180",
                "-H",
                f"Host: {host}:{port}",
                "-w",
                "\\n%{http_code}",
                *args,
                f"http://127.0.0.1:{port}{path}",
                stdout=subprocess.PIPE,
                text=True,
            )
            body, status = response.stdout.rsplit("\n", 1)
            if int(status) != expected or marker not in body:
                raise RuntimeError(
                    f"{path} expected {expected} containing {marker!r}, got {status}: {body[:200]}"
                )


def smoke(template):
    with TemporaryDirectory() as work:
        app = Path(work) / "demo"
        scaffold(template, app)
        try:
            run(app, "encore", "test", "--pass-with-no-tests")
            for package in app.glob("*/package.json"):
                if "typecheck" in json.loads(package.read_text()).get("scripts", {}):
                    manager = "bun" if (package.parent / "bun.lock").exists() else "npm"
                    run(package.parent, manager, "run", "typecheck")
            exercise(template, app)
        finally:
            # Detaching the CLI alone leaves both the test and run sessions alive.
            run(app, "encore", "run", "stop")


if __name__ == "__main__":
    os.environ.update(
        ENCORE_APP_TEMPLATES_DIR=str(ROOT / "apps"), ENCORE_SERVICE_TEMPLATES_DIR=str(ROOT / "services")
    )
    if len(sys.argv) < 2:
        sys.exit("Pass one or more template paths, e.g. apps/hello-world-go")
    failures = []
    for template in sys.argv[1:]:
        if template != TEMPORAL and not PROBES.get(template):
            sys.exit(f"No smoke test for {template}")
        print(f"::group::{template}", flush=True)
        try:
            smoke(template)
        except (OSError, RuntimeError, ValueError, subprocess.SubprocessError) as exc:
            print(f"::error::{template} failed: {exc}", flush=True)
            failures.append(template)
        else:
            print(f"Passed {template}", flush=True)
        finally:
            print("::endgroup::", flush=True)
    if failures:
        sys.exit("Failed: " + ", ".join(failures))
