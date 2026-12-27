"""NumPy CPU reference for the DIAMOND pre-norm transformer. Synthetic tests only."""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np


def initialize(width=128, context=128, seed=786):
    rng = np.random.default_rng(seed)
    def matrix(n, m):
        return (rng.standard_normal((n, m)) / np.sqrt(m)).astype('f')
    p = {'tokens.weight': matrix(256, width), 'positions.weight': matrix(context, width)}
    for i in range(4):
        key = f'blocks.layers.{i}.'
        for name, n, m in [('self_attn.in_proj_', 3*width, width),
                           ('self_attn.out_proj.', width, width),
                           ('linear1.', 4*width, width), ('linear2.', width, 4*width)]:
            p[key+name+'weight'] = matrix(n, m)
            p[key+name+'bias'] = np.zeros(n, 'f')
        for name in ['norm1.', 'norm2.']:
            p[key+name+'weight'] = np.ones(width, 'f')
            p[key+name+'bias'] = np.zeros(width, 'f')
    p.update({'head.0.weight': np.ones(width, 'f'), 'head.0.bias': np.zeros(width, 'f'),
              'head.1.weight': matrix(256, width), 'head.1.bias': np.zeros(256, 'f')})
    return p


def softmax(x):
    a = np.exp(x - x.max(-1, keepdims=True))
    return a / a.sum(-1, keepdims=True)


def forward(p, ids, targets=None):
    """One sequence, with optional analytical gradients of mean cross entropy."""
    n = len(ids)
    x = p['tokens.weight'][ids] + p['positions.weight'][:n]
    width = x.shape[1]
    scale = np.float32((width//4)**-.5)
    grads = {}

    def linear(x, key):
        w = p[key+'weight']
        def backward(g):
            grads[key+'weight'] = g.T @ x
            grads[key+'bias'] = g.sum(0)
            return g @ w
        return x @ w.T + p[key+'bias'], backward

    def norm(x, key):
        center = x - x.mean(-1, keepdims=True)
        inv = 1 / np.sqrt((center**2).mean(-1, keepdims=True) + 1e-5)
        z = center * inv
        w = p[key+'weight']
        def backward(g):
            grads[key+'weight'] = (z*g).sum(0)
            grads[key+'bias'] = g.sum(0)
            h = g*w
            return inv*(h-h.mean(-1, keepdims=True)-z*(h*z).mean(-1, keepdims=True))
        return z*w + p[key+'bias'], backward

    def attention(x, key):
        qkv, back = linear(x, key+'in_proj_')
        q, k, v = qkv.reshape(n, 3, 4, -1).transpose(1, 2, 0, 3)
        scores = (q @ k.swapaxes(1, 2))*scale
        scores[:, np.triu(np.ones((n, n), dtype=bool), 1)] = -np.inf
        a = softmax(scores)
        y, out = linear((a @ v).transpose(1, 0, 2).reshape(n, width), key+'out_proj.')
        def backward(g):
            h = out(g).reshape(n, 4, -1).transpose(1, 0, 2)
            da = h @ v.swapaxes(1, 2)
            ds = scale*a*(da-(da*a).sum(-1, keepdims=True))
            parts = [ds @ k, ds.swapaxes(1, 2) @ q, a.swapaxes(1, 2) @ h]
            return back(np.stack(parts).transpose(2, 0, 1, 3).reshape(n, -1))
        return y, backward

    tape = []
    for i in range(4):
        key = f'blocks.layers.{i}.'
        h, n1 = norm(x, key+'norm1.')
        h, att = attention(h, key+'self_attn.')
        x = x+h
        h, n2 = norm(x, key+'norm2.')
        h, fc1 = linear(h, key+'linear1.')
        y, fc2 = linear(np.maximum(h, 0), key+'linear2.')
        tape.append((n1, att, n2, fc1, h > 0, fc2))
        x = x+y
    x, last = norm(x, 'head.0.')
    logits, head = linear(x, 'head.1.')
    if targets is None:
        return logits
    prob = softmax(logits)
    idx = (np.arange(n), targets)
    loss = -np.log(prob[idx]).mean()
    prob[idx] -= 1
    g = last(head(prob/n))
    for n1, att, n2, fc1, active, fc2 in reversed(tape):
        g = g+n2(fc1(active*fc2(g)))
        g = g+n1(att(g))
    for key in ['tokens.weight', 'positions.weight']:
        grads[key] = np.zeros_like(p[key])
    np.add.at(grads['tokens.weight'], ids, g)
    grads['positions.weight'][:n] = g
    return loss, grads


def generate(p, prompt, count):
    data = bytearray(prompt.encode())
    for _ in range(count):
        ids = np.frombuffer(bytes(data[-len(p['positions.weight']):]), dtype=np.uint8)
        data.append(int(forward(p, ids)[-1].argmax()))
    return data.decode(errors='replace')


def train(output, steps=80):
    raw = b'ROYES: DIAMOND ready.\n'*200
    train_ids, val = np.split(np.frombuffer(raw, dtype=np.uint8), [3960])
    rng = np.random.default_rng(786)
    p = initialize()
    m, v = {}, {}
    for step in range(1, steps+1):
        i = rng.integers(len(train_ids)-128)
        loss, grad = forward(p, train_ids[i:i+128], train_ids[i+1:i+129])
        if not np.isfinite(loss):
            raise ArithmeticError('Non-finite loss')
        clip = max(1., np.sqrt(sum((g*g).sum() for g in grad.values())))
        for key, g in grad.items():
            g /= clip
            m[key] = .9*m.get(key, 0) + .1*g
            v[key] = .999*v.get(key, 0) + .001*g*g
            p[key] -= .0003*(m[key]/(1-.9**step)/(np.sqrt(v[key]/(1-.999**step))+1e-8)+.01*p[key])
        if step in (1, steps):
            held = forward(p, val[:128], val[1:129])[0]
            print(step, float(loss), float(held), flush=True)
    meta = dict(seed=786, steps=steps, width=128, context=128, license='Synthetic fixture',
                corpus_sha256=hashlib.sha256(raw).hexdigest(), validation_loss=float(held))
    with output.open('xb') as f:
        np.savez(f, metadata=json.dumps(meta), **p)
    return p


def load(path):
    with np.load(path, allow_pickle=False) as f:
        return {k: f[k] for k in f.files if k != 'metadata'}


if __name__ == '__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('output', type=Path)
    path = cli.parse_args().output
    train(path)
    print(generate(load(path), 'ROYES:', 15))
