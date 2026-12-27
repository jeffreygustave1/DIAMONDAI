# DIAMOND Native Research

Goal: independently train and serve original model weights, with no required remote inference API. This experimental track does not change production authentication or routing.

## First milestone
Train a small byte-level causal transformer from random initialization on explicitly licensed UTF-8 text. Record dataset SHA-256, license, seed, architecture, validation loss and checkpoint. Keep held-out data separate. Do not use member conversations without explicit consent.

## Execution
Use Python and PyTorch in an isolated environment on the DIAMOND-owned host. Start on CPU or a compatible CUDA build; older Pascal/Turing GPUs may require older supported binaries. Start with a small model, measure memory and throughput, and increase only after verification. Store checkpoints locally with backups and checksums. No paid services or external inference calls are required for this experiment.

## Scaling gates
1. Reproducible training and checkpoint restore.
2. Local inference with measured latency and quality.
3. Licensed dataset pipeline and tokenizer experiments.
4. Distributed training and model registry.
5. Independent reasoning, coding, safety and multilingual evaluations; publish limitations.
6. Frontier-scale compute and funding feasibility review before procurement.

Original weights do not imply original framework code. Frontier parity is a research target, not a demonstrated capability. Keep existing production services until replacements are independently tested.


## Offline CPU verification

From the repository root with Python 3.12, NumPy 2.3.5 and Node 24:

    OPENBLAS_NUM_THREADS=1 python research/native/check_cpu.py

The script trains a four-layer CPU reference model for 80 steps on a repeated synthetic string, restores an ephemeral checkpoint and starts a loopback service on a dynamically assigned port. The Node test redirects only the exact expected loopback request to that port. Session, database and grant records are synthetic. The repeated validation phrase tests memorization only. The NPZ files contain inference weights and provenance, without optimizer state. Never use this fixture for member conversations.

For an independent comparison with PyTorch installed:

    OMP_NUM_THREADS=1 python -m unittest discover -s research/native -v
    OMP_NUM_THREADS=1 python research/native/smoke.py

The parity test loads matching weights and compares logits, loss and every parameter gradient. The PyTorch smoke test uses a separate corpus and fresh training run.

## Self-hosted ROYES diagnostic

On an isolated staging host, create a fresh checkpoint with `OPENBLAS_NUM_THREADS=1 python research/native/cpu.py /private/path/fixture.npz`. Provision a random DIAMOND_NATIVE_TOKEN of at least 32 characters through the service environment for both processes. Start `OPENBLAS_NUM_THREADS=1 python research/native/serve.py /private/path/fixture.npz` in the same network namespace as the self-hosted chat handler. Leave port 8791 on loopback. Enable ROYES_NATIVE_PROBE=enabled only on that staging handler. A verified premium session may POST {"message":"/native-check","expectedCharacter":"royes","nativeProbe":true} to /api/chat. The only model input is the hard-coded synthetic prefix. Disable by removing the flag and stopping the staging listener. Normal chat routing remains unchanged.
