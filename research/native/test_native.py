import tempfile
import unittest
from pathlib import Path
import torch
from train import Model
from infer import load_model, generate

class NativeTests(unittest.TestCase):
    def test_causality(self):
        torch.manual_seed(1)
        model = Model().eval()
        a = torch.tensor([[1,2,3,4]])
        b = torch.tensor([[1,2,5,6]])
        with torch.no_grad():
            torch.testing.assert_close(model(a)[:,:2], model(b)[:,:2])
    def test_checkpoint(self):
        model = Model().eval()
        with tempfile.TemporaryDirectory() as d:
            path = Path(d)/"model.pt"
            torch.save({"model":model.state_dict(),"context":128,"width":128},path)
            restored = load_model(path)
            x = torch.tensor([[1,2,3]])
            with torch.no_grad():
                torch.testing.assert_close(model(x), restored(x))
            self.assertEqual(generate(restored,"DIAMOND",0),"DIAMOND")
            self.assertTrue(generate(restored,"DIAMOND",2).startswith("DIAMOND"))

if __name__ == "__main__":
    unittest.main()
