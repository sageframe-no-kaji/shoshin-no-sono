"""The development server: static files at :8788, never cached.

The site is no-build ESM — the browser fetches each module in src/ on its
own. Python's stock http.server sends no cache headers, so a browser keeps
some modules and refetches others, and a page can run new code against a
stale module (2026-12-03: an old register.js under new water code drew the
lakes black). `Cache-Control: no-store` makes every reload read the tree as
it stands. Repo tooling only; not shipped.
"""

import http.server

PORT = 8788


class NoStore(http.server.SimpleHTTPRequestHandler):
    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    print(f"serving at http://localhost:{PORT}/ (no-store)")
    http.server.ThreadingHTTPServer(("", PORT), NoStore).serve_forever()
