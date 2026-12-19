"""Exemplar: a surface. Thin: parse the input with the contract, call core with what adapters provide, render."""
import os
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlparse

from app.adapters.clock import now
from app.contracts.greeting import parse_greeting_request
from app.core.greeting import greet


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        url = urlparse(self.path)
        if url.path != "/":
            return self._send(404, "text/plain", "not found")
        q = parse_qs(url.query)
        if "name" not in q:
            return self._send(200, "text/html", '<form><input name="name" placeholder="Your name"><button>Greet me</button></form>')
        parsed = parse_greeting_request({"name": q["name"][0], "at": now()})
        if isinstance(parsed, str):
            return self._send(400, "text/plain", parsed)
        self._send(200, "text/plain", greet(parsed).text)

    def _send(self, code, kind, body):
        self.send_response(code)
        self.send_header("content-type", kind)
        self.end_headers()
        self.wfile.write(body.encode())


if __name__ == "__main__":
    HTTPServer(("", int(os.environ.get("PORT", "4000"))), Handler).serve_forever()
