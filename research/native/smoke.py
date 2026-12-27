"""Synthetic-data smoke test only; not a measure of assistant intelligence."""
import json
import os
import secrets
import socket
import time
from http.client import HTTPConnection
import hashlib
import subprocess
import sys
import tempfile
from pathlib import Path
import torch
from infer import load_model, generate

def check_http(root, checkpoint):
    token = secrets.token_hex(32)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    server = subprocess.Popen(
        [sys.executable, str(root/"serve.py"), str(checkpoint), "--port", str(port)],
        env={**os.environ, "DIAMOND_NATIVE_TOKEN": token})
    def request(payload, key=token):
        client = HTTPConnection("127.0.0.1", port, timeout=10)
        try:
            client.request("POST", "/generate", json.dumps(payload),
                           {"Authorization": "Bearer "+key})
            reply = client.getresponse()
            return reply.status, json.loads(reply.read())
        finally:
            client.close()
    try:
        for _ in range(300):
            if server.poll() is not None:
                raise RuntimeError("Inference server exited")
            try:
                assert request({}, "invalid")[0] == 401
                break
            except ConnectionRefusedError:
                time.sleep(.1)
        else:
            raise TimeoutError("Server startup")
        assert request({"prompt": "DIAMOND", "count": 129})[0] == 400
        status, body = request({"prompt": "DIAMOND", "count": 8})
        assert status == 200 and body["model"] == "diamond-native-experimental"
        assert body["text"].startswith("DIAMOND") and len(body["text"]) > 7
        print("PASS authenticated HTTP inference and rejection checks")
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except subprocess.TimeoutExpired:
            server.kill()
            server.wait()

def main():
    torch.set_num_threads(1)
    root = Path(__file__).resolve().parent
    with tempfile.TemporaryDirectory() as d:
        corpus = Path(d)/"synthetic.txt"
        corpus.write_text("DIAMOND experimental synthetic sequence. 0123456789.\n"*100, encoding="utf-8")
        checkpoint = Path(d)/"model.pt"
        subprocess.run([sys.executable,str(root/"train.py"),str(corpus),"--license","Synthetic test fixture","--steps","2","--output",str(checkpoint)],check=True,timeout=600)
        model = load_model(checkpoint)
        result = generate(model,"DIAMOND",8)
        assert result.startswith("DIAMOND") and len(result) > 7
        check_http(root, checkpoint)
        print("PASS training, checkpoint loading and inference")
        print("Checkpoint SHA256:",hashlib.sha256(checkpoint.read_bytes()).hexdigest())
if __name__ == "__main__":
    main()
