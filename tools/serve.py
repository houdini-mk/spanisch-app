"""Kleiner Testserver: python tools/serve.py [port] [zusatzordner]. /web/ ist die App, /x/ der Zusatzordner."""
import http.server, sys, pathlib, urllib.parse, mimetypes
ROOT = pathlib.Path(__file__).resolve().parent.parent
EXTRA = pathlib.Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else None
mimetypes.add_type("text/javascript", ".js"); mimetypes.add_type("text/javascript", ".mjs"); mimetypes.add_type("application/json", ".json")
class H(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def do_GET(self):
        p = urllib.parse.unquote(urllib.parse.urlparse(self.path).path)
        base, rel = (EXTRA, p[3:]) if EXTRA and p.startswith("/x/") else (ROOT, p[1:])
        f = (base / rel).resolve()
        if f.is_dir(): f = f / "index.html"
        if not f.is_relative_to(base) or not f.is_file(): self.send_response(404); self.send_header("Content-Length", "0"); self.end_headers(); return
        b = f.read_bytes(); self.send_response(200)
        self.send_header("Content-Type", mimetypes.guess_type(f.name)[0] or "application/octet-stream")
        self.send_header("Content-Length", str(len(b))); self.send_header("Cache-Control", "no-store"); self.end_headers(); self.wfile.write(b)
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8741), H).serve_forever()
