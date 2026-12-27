"""Compare NumPy logits and gradients directly against PyTorch on identical weights."""
import unittest

import numpy as np
import torch
from cpu import forward, initialize
from train import Model


class Parity(unittest.TestCase):
    def test_reference(self):
        p = initialize(width=16, context=8)
        model = Model(width=16, context=8)
        model.load_state_dict({k: torch.from_numpy(v) for k, v in p.items()})
        x = np.array([1, 7, 7, 9, 2])
        y = np.array([7, 7, 9, 2, 3])
        logits = model(torch.from_numpy(x)[None])[0]
        loss = torch.nn.functional.cross_entropy(logits, torch.from_numpy(y))
        loss.backward()
        value, grads = forward(p, x, y)
        np.testing.assert_allclose(forward(p, x), logits.detach().numpy(), atol=2e-5)
        np.testing.assert_allclose(value, loss.item(), atol=2e-5)
        for name, param in model.named_parameters():
            np.testing.assert_allclose(grads[name], param.grad.numpy(), atol=2e-5,
                                       rtol=1e-4, err_msg=name)
