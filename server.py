"""Run the Trackzio site and APIs with Python 3.9+ and no external packages."""
import argparse
import base64
import json
import mimetypes
import os
import re
import shutil
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, unquote_plus, urlsplit, urlunsplit

from partner import submit, text

HERE = Path(__file__).resolve().parent
REDIRECTS = json.loads((HERE / "redirects.json").read_text())
PUBLIC_KEYS = ("NEXT_PUBLIC_PARTNER_APPLICATION_ENDPOINT",
               "NEXT_PUBLIC_ACCOUNT_DELETION_ENDPOINT", "NEXT_PUBLIC_RECAPTCHA_SITE_KEY")
PUBLIC_FILES = {
    "robots.txt", "sitemap.xml", ".well-known/assetlinks.json", "apple-touch-icon.png",
    "favicon.ico", "favicon.png", "placeholder.svg", "trackzio-logo.svg",
    "site.css", "site.js", "ui.js", "forms.js", "404.html", "index.html",
}
ASSET_SUFFIXES = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif", ".svg", ".ico",
                  ".mp4", ".woff", ".woff2", ".ttf", ".otf", ".css", ".js"}


def location(headers):
    geo = {}
    try:
        value = json.loads(base64.b64decode(headers.get("x-nf-geo", "")))
        if isinstance(value, dict):
            geo = value
    except (ValueError, RecursionError):
        pass

    def place(*keys):
        for key in keys:
            name = unquote_plus(headers.get(key, "")).strip()
            if name and name.lower() != "unknown":
                return name
        return None

    def code(name):
        return name.upper() if re.fullmatch("[a-zA-Z]{2}", name) else None

    country = next((headers.get(k).strip() for k in ("x-visitor-country", "x-vercel-ip-country",
                    "cf-ipcountry", "x-country", "x-nf-country") if headers.get(k, "").strip()), "")
    fallback = geo.get("country")
    sub = geo.get("subdivision")
    if not isinstance(sub, dict):
        sub = {}
    return {
        "country": code(country) or code(text(fallback, "code") if isinstance(fallback, dict) else text(geo, "country")),
        "city": place("x-visitor-city", "x-vercel-ip-city", "x-city", "cf-ipcity") or text(geo, "city") or None,
        "region": place("x-visitor-region", "x-vercel-ip-country-region", "x-region", "x-subdivision", "cf-region")
                  or text(sub, "name") or text(sub, "code") or text(geo, "region") or None,
    }


def public_file(root, raw):
    path = unquote(raw).lstrip("/")
    parts = path.split("/")
    if "\\" in path or "\0" in path:
        return None
    if path not in PUBLIC_FILES:
        if any(p.startswith(".") for p in parts):
            return None
        if path.startswith(("assets/", "content/", "coinzy/", "og/", "_next/static/")):
            if Path(path).suffix.lower() not in ASSET_SUFFIXES:
                return None
        else:
            route = path.rstrip("/").removesuffix("/index.html")
            if route and not re.fullmatch(r"(?:(?:apps|blog)/)?[a-zA-Z0-9:-]+", route):
                return None
            path = route + "/index.html" if route else "index.html"
    file = root
    for part in path.split("/"):
        file = file / part
        if file.is_symlink():
            return None
    return file if file.is_file() else None


class Handler(BaseHTTPRequestHandler):
    def respond(self, status, body=b"", mime="text/plain", **headers):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        for key, value in headers.items():
            self.send_header(key, value)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def json(self, status, value, **headers):
        self.respond(status, json.dumps(value).encode(), "application/json", **headers)

    def partner(self):
        if self.command != "POST":
            return self.json(405, {"error": "Please use the application form."}, Allow="POST")
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 <= length <= 1048576:
                return self.json(413, {"error": "Request too large."})
            data = json.loads(self.rfile.read(length))
        except (ValueError, RecursionError):
            data = {}
        ip = self.headers.get("x-forwarded-for", "").split(",")[0].strip() or self.client_address[0]
        self.json(*submit(data if isinstance(data, dict) else {}, ip))

    def dispatch(self):
        raw, _, query = self.path.partition("?")
        if raw in REDIRECTS:
            status, target = REDIRECTS[raw]
            destination = urlsplit(target)._replace(query=query)
            return self.respond(status, Location=urlunsplit(destination))
        if raw == "/api/visitor-country":
            return self.json(200, location(self.headers), **{"Cache-Control": "private, max-age=3600"})
        if raw == "/api/partner-application":
            return self.partner()
        if self.command not in ("GET", "HEAD"):
            return self.respond(405, Allow="GET, HEAD")
        if raw in ("/config.js", "/forms.js"):
            config = {k: os.getenv(k, "") for k in PUBLIC_KEYS}
            config["visitorEndpoint"] = "/api/visitor-country"
            source = "window.TRACKZIO_CONFIG = " + json.dumps(config) + ";\n"
            if raw == "/forms.js":
                script = public_file(self.server.root, raw)
                if not script:
                    return self.respond(404, b"Not found")
                source += script.read_text(encoding="utf-8")
            return self.respond(200, source.encode(), "text/javascript", **{"Cache-Control": "no-store"})
        root = self.server.root
        file = public_file(root, raw)
        status = 200
        if not file:
            status = 404
            file = public_file(root, "/404.html")
            if not file:
                return self.respond(status, b"Not found")
        mime = mimetypes.guess_type(str(file))[0] or "application/octet-stream"
        if mime.startswith("text/"):
            mime += "; charset=utf-8"
        with file.open("rb") as stream:
            self.send_response(status)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(os.fstat(stream.fileno()).st_size))
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            if self.command != "HEAD":
                shutil.copyfileobj(stream, self.wfile)

    do_GET = do_HEAD = do_POST = do_PUT = do_PATCH = do_DELETE = do_OPTIONS = dispatch


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("port", nargs="?", type=int, default=3000)
    parser.add_argument("--port", dest="override", type=int)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--root", type=Path, default=HERE)
    args = parser.parse_args()
    with ThreadingHTTPServer((args.host, args.override or args.port), Handler) as server:
        server.root = args.root.resolve()
        print(f"Trackzio running on http://{args.host}:{server.server_port}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
