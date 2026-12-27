"""Exercise training, checkpoint, live local HTTP and ROYES using synthetic identities."""
import os
import secrets
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from cpu import initialize, train, load, forward, generate

root = Path(__file__).resolve().parent


def test_gradients():
    p = {k: v.astype('d') for k, v in initialize(8, 8).items()}
    x = np.array([3, 4, 3, 8])
    y = np.array([4, 3, 8, 9])
    _, grads = forward(p, x, y)
    assert grads.keys() == p.keys()
    for key, g in grads.items():
        idx = np.unravel_index(abs(g).argmax(), g.shape)
        old = p[key][idx]
        def shifted(e):
            p[key][idx] = old+e
            return forward(p, x, y)[0]
        numerical = (shifted(1e-5)-shifted(-1e-5))/2e-5
        p[key][idx] = old
        np.testing.assert_allclose(g[idx], numerical, atol=1e-6, rtol=1e-4, err_msg=key)
    print('PASS gradient samples for', len(p), 'tensors')


def main():
    test_gradients()
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp)/'cpu.npz'
        original = train(path)
        p = load(path)
        x = np.array([1, 2, 3, 4])
        np.testing.assert_array_equal(forward(p, x), forward(original, x))
        np.testing.assert_allclose(forward(p, x)[:2], forward(p, [1, 2, 5, 6])[:2], atol=1e-5)
        assert generate(p, 'ROYES:', 15) == 'ROYES: DIAMOND ready.'
        print('PASS checkpoint, causality and greedy inference', flush=True)
        env = dict(os.environ, DIAMOND_NATIVE_TOKEN=secrets.token_hex(32))
        with subprocess.Popen([sys.executable, str(root/'serve.py'), str(path), '--port', '0'],
                              stdout=subprocess.PIPE, text=True, env=env) as server:
            try:
                port = int(server.stdout.readline())
                subprocess.run(['node', str(root/'probe.mjs'), str(port)], env=env,
                               check=True, timeout=30)
            finally:
                server.terminate()


if __name__ == '__main__':
    main()
