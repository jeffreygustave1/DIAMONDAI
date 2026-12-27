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
