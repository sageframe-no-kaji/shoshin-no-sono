"""The development server: static files at :8788, never cached.

The site is no-build ESM — the browser fetches each module in src/ on its
own. Python's stock http.server sends no cache headers, so a browser keeps
some modules and refetches others, and a page can run new code against a
stale module (2026-12-03: an old register.js under new water code drew the
lakes black). `Cache-Control: no-store` makes every reload read the tree as
it stands. Repo tooling only; not shipped.

The listen backlog is raised (ho-08.57). socketserver's default is 5
pending connections, and a first load asks for some forty modules at once,
each on its own connection: past the fifth the OS could refuse one, the
browser saw ERR_CONNECTION_RESET on a module fetch, and the page sat
unbooted until a reload.
"""

import http.server

PORT = 8788


class NoStore(http.server.SimpleHTTPRequestHandler):
    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128
    daemon_threads = True


if __name__ == "__main__":
    print(f"serving at http://localhost:{PORT}/ (no-store)")
    Server(("", PORT), NoStore).serve_forever()
