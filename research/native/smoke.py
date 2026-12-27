"""Synthetic-data smoke test only; not a measure of assistant intelligence."""
import hashlib
import subprocess
import sys
import tempfile
from pathlib import Path
import torch
from infer import load_model, generate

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
        assert result.startswith("DIAMOND")
        print("PASS training, checkpoint loading and inference")
        print("Checkpoint SHA256:",hashlib.sha256(checkpoint.read_bytes()).hexdigest())
if __name__ == "__main__":
    main()
