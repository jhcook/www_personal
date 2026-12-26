---
title: "Notes from the Local AI Workbench"
description: "Running Ollama, MLX, and ComfyUI on Apple Silicon alongside Python binary pipelines and automated solar-battery dispatch."
category: "The Bench"
pubDate: "2026-11-10"
readTime: "4 min read"
coverImage: "/images/blog-local-workbench.jpg"
callout: "Bench rule: If you can run the control loop locally and inspect every byte, you understand the failure modes."
askPrompt: "What is Justin running on his local AI workbench?"
---

Cloud APIs are convenient, but running local inference and tooling on Apple Silicon forces a sharper understanding of memory bandwidth, quantization trade-offs, and latency budgets. **The Bench** is where those constraints get tested directly using Ollama, MLX, and ComfyUI.

Alongside local AI orchestration, the workbench doubles as a testing ground for narrow, deterministic utilities, including multithreaded Python video-to-QR binary reassembly (`decode.py`), modernized classic games running on Cloudflare Workers, and practical home energy automation pairing Amber Electric wholesale pricing with Sungrow hardware.

The common thread across local AI, binary tooling, and home energy dispatch is control: owning the orchestration loop, measuring real throughput, and keeping critical automation resilient even when external services are unavailable.
