"""Experimental local-only inference endpoint. Never expose directly to the internet."""
import argparse
import json
import os
import hmac
from http.server import BaseHTTPRequestHandler, HTTPServer


def main():
    p = argparse.ArgumentParser()
    p.add_argument("checkpoint")
    p.add_argument("--port", type=int, default=8791)
    p.add_argument("--device", default="cpu")
    a = p.parse_args()
    token = os.environ.get("DIAMOND_NATIVE_TOKEN", "")
    if len(token) < 32:
        p.error("Set DIAMOND_NATIVE_TOKEN to a random secret of at least 32 characters")
    if a.checkpoint.endswith(".npz"):
        if a.device != "cpu":
            p.error("NumPy checkpoints require CPU")
        from cpu import load, generate
        model = load(a.checkpoint)
    else:
        from infer import load_model, generate
        model = load_model(a.checkpoint, a.device)
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass
        def reply(self, status, data):
            body = json.dumps(data).encode()
            self.send_response(status)
            self.send_header("Content-Type","application/json")
            self.send_header("Content-Length",str(len(body)))
            self.send_header("Cache-Control","no-store")
            self.end_headers()
            self.wfile.write(body)
        def setup(self):
            super().setup()
            self.connection.settimeout(15)
        def do_POST(self):
            if not hmac.compare_digest(self.headers.get("Authorization","").encode(), ("Bearer "+token).encode()):
                return self.reply(401,{"error":"Unauthorized"})
            if self.path != "/generate":
                return self.reply(404,{"error":"Not found"})
            try:
                size = int(self.headers.get("Content-Length","0"))
                if not 0 < size <= 8192:
                    return self.reply(413,{"error":"Invalid body size"})
                data = json.loads(self.rfile.read(size))
                prompt = data["prompt"]
                count = data.get("count",64)
                if not isinstance(prompt,str) or not 0 < len(prompt.encode()) <= 4096 or type(count) is not int or not 0 <= count <= 128:
                    raise ValueError()
            except (ValueError,KeyError,TypeError,TimeoutError):
                return self.reply(400,{"error":"Invalid request"})
            try:
                result = generate(model,prompt,count)
                self.reply(200,{"text":result,"model":"diamond-native-experimental"})
            except Exception:
                self.reply(500,{"error":"Inference failed"})
    with HTTPServer(("127.0.0.1",a.port),Handler) as server:
        print(server.server_port, flush=True)
        server.serve_forever()

if __name__ == "__main__":
    main()
