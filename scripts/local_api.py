"""Fast local API: serves every HttpApi route in infra/template.yaml by calling the Lambda handlers in-process.
Same handlers and same event shape (API Gateway HTTP API v2) as AWS; use `make api` (sam local) for a container check."""
import importlib.util
import json
import re
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qsl, urlsplit

import yaml

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "services" / "core"))


class CfnLoader(yaml.SafeLoader):
    pass


CfnLoader.add_multi_constructor("!", lambda loader, suffix, node: None)


def routes():
    """[(method, path regex, routeKey, handler)] from the template's HttpApi events."""
    out, modules = [], {}
    for res in yaml.load((ROOT / "infra/template.yaml").read_text(), Loader=CfnLoader)["Resources"].values():
        if res.get("Type") != "AWS::Serverless::Function":
            continue
        p = res["Properties"]
        code = (ROOT / "infra" / p["CodeUri"]).resolve()
        mod_name, fn = p["Handler"].rsplit(".", 1)
        for ev in (p.get("Events") or {}).values():
            if ev["Type"] != "HttpApi":
                continue
            key = (code, mod_name)
            if key not in modules:
                spec = importlib.util.spec_from_file_location(f"{code.name}_{mod_name}", code / f"{mod_name}.py")
                m = importlib.util.module_from_spec(spec)
                sys.path.insert(0, str(code))
                spec.loader.exec_module(m)
                modules[key] = m
            path, method = ev["Properties"]["Path"], ev["Properties"]["Method"].upper()
            rx = "^" + re.sub(r"\{(\w+)\}", r"(?P<\1>[^/]+)", path) + "$"
            out.append((method, re.compile(rx), f"{method} {path}", getattr(modules[key], fn)))
    # literal paths before templated ones, e.g. /households/me before /households/{householdId}
    return sorted(out, key=lambda r: r[2].count("{"))


ROUTES = routes()


class Handler(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("access-control-allow-origin", "*")
        self.send_header("access-control-allow-headers", "authorization, content-type")
        self.send_header("access-control-allow-methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def _any(self):
        url = urlsplit(self.path)
        for method, rx, key, fn in ROUTES:
            m = rx.match(url.path)
            if m and method == self.command:
                break
        else:
            return self._send(404, {"error": f"no route {self.command} {url.path}"})
        length = int(self.headers.get("content-length") or 0)
        event = {"routeKey": key, "rawPath": url.path, "pathParameters": m.groupdict() or None,
                 "queryStringParameters": dict(parse_qsl(url.query)) or None,
                 "headers": {k.lower(): v for k, v in self.headers.items()},
                 "body": self.rfile.read(length).decode() if length else None,
                 "requestContext": {"http": {"method": self.command, "path": url.path}}}
        try:
            r = fn(event, None)
        except Exception as e:  # noqa: BLE001 - surface handler crashes as 500 like Lambda would
            return self._send(500, {"error": repr(e)})
        self.send_response(r.get("statusCode", 200))
        self._cors()
        for k, v in (r.get("headers") or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if r.get("body"):
            self.wfile.write(r["body"].encode() if isinstance(r["body"], str) else r["body"])

    def _send(self, code, body):
        self.send_response(code)
        self._cors()
        self.send_header("content-type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(body).encode())

    do_GET = do_POST = do_PUT = do_PATCH = do_DELETE = _any


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 3000
    print(f"{len(ROUTES)} routes on http://127.0.0.1:{port}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
