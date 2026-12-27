"""Experimental DIAMOND native model; requires PyTorch and licensed UTF-8 corpus."""
import argparse
import hashlib
from pathlib import Path
import torch
from torch import nn

class Model(nn.Module):
    def __init__(self, context=128, width=128):
        super().__init__()
        self.context = context
        self.tokens = nn.Embedding(256, width)
        self.positions = nn.Embedding(context, width)
        self.blocks = nn.TransformerEncoder(nn.TransformerEncoderLayer(width, 4, width*4, dropout=0.0, batch_first=True, norm_first=True), 4)
        self.head = nn.Sequential(nn.LayerNorm(width), nn.Linear(width, 256))
    def forward(self, x):
        n = x.size(1)
        mask = torch.ones(n, n, device=x.device, dtype=torch.bool).triu(1)
        return self.head(self.blocks(self.tokens(x)+self.positions(torch.arange(n, device=x.device)), mask=mask))

def main():
    p = argparse.ArgumentParser()
    p.add_argument("corpus", type=Path)
    p.add_argument("--license", required=True)
    p.add_argument("--steps", type=int, default=200)
    p.add_argument("--output", type=Path, default=Path("diamond-native.pt"))
    p.add_argument("--device", default="cpu")
    a = p.parse_args()
    raw = a.corpus.read_bytes()
    raw.decode("utf-8")
    if len(raw)<4096 or a.steps<1:
        p.error("Need at least 4096 bytes and positive steps")
    if a.output.exists():
        p.error("Refusing to overwrite checkpoint")
    torch.manual_seed(786)
    device = torch.device(a.device)
    data = torch.tensor(list(raw), dtype=torch.long)
    split = int(len(data)*.9)
    train, val = data[:split], data[split:]
    model = Model().to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=3e-4)
    def loss(source):
        starts = torch.randint(0, len(source)-128, (8,))
        x = torch.stack([source[i:i+129] for i in starts]).to(device)
        return nn.functional.cross_entropy(model(x[:,:-1]).reshape(-1,256), x[:,1:].reshape(-1))
    for step in range(a.steps):
        model.train()
        opt.zero_grad()
        l = loss(train)
        l.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        opt.step()
        if step % 50 == 0 or step == a.steps-1:
            model.eval()
            with torch.no_grad():
                v = sum(loss(val).item() for _ in range(8))/8
            print(step, l.item(), v, flush=True)
    torch.save({"model":model.state_dict(),"optimizer":opt.state_dict(),"steps":a.steps,"context":128,"width":128,"seed":786,"corpus_sha256":hashlib.sha256(raw).hexdigest(),"license":a.license,"validation_loss":v}, a.output)

if __name__ == "__main__":
    main()
