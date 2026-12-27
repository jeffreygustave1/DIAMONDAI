"""Generate text from a trusted local DIAMOND Native checkpoint."""
import argparse
import torch
from train import Model

def load_model(path, device="cpu"):
    checkpoint = torch.load(path, map_location=device, weights_only=True)
    model = Model(context=checkpoint["context"], width=checkpoint["width"]).to(device)
    model.load_state_dict(checkpoint["model"])
    return model.eval()

@torch.inference_mode()
def generate(model, prompt, count=128, temperature=0.8):
    if not prompt or not 0 <= count <= 1024 or not 0 < temperature <= 2:
        raise ValueError("Invalid generation settings")
    device = next(model.parameters()).device
    tokens = list(prompt.encode("utf-8"))
    for _ in range(count):
        x = torch.tensor([tokens[-model.context:]], device=device)
        probs = (model(x)[0,-1]/temperature).softmax(-1)
        tokens.append(torch.multinomial(probs, 1).item())
    return bytes(tokens).decode("utf-8", errors="replace")

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("checkpoint")
    p.add_argument("prompt")
    p.add_argument("--device", default="cpu")
    p.add_argument("--count", type=int, default=128)
    a = p.parse_args()
    print(generate(load_model(a.checkpoint, a.device), a.prompt, a.count))
