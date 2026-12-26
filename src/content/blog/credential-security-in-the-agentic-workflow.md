---
title: "Credential Security in the Agentic Workflow: Safety Meets Convenience"
description: "Why plaintext .env files break down in AI-assisted repositories, and how agentic-dev secures API keys with AES-256-GCM encryption, PBKDF2 key derivation, native OS keyrings, and SOC2-ready audit logs."
category: "Security"
pubDate: "2026-06-24"
readTime: "7 min read"
coverImage: "/images/blog-credential-security.jpg"
callout: "If security adds friction, developers will bypass it. True credential hygiene pairs authenticated encryption at rest with zero-friction OS keyring integration."
askPrompt: "How does agentic-dev handle secrets and API keys safely?"
---

AI-assisted development multiplies the number of sensitive credentials sitting on a developer's machine. Between LLM provider keys, MCP server tokens, cloud service credentials, and staging API keys, a typical local workspace quickly accumulates a fragile pile of `.env` files.

Plaintext `.env` sprawl is a security accident waiting to happen:

- **Accidental Commits**: One careless `git add .` or misconfigured `.gitignore` pushes live keys straight to a remote repository.
- **Unencrypted Disk Storage**: Any process running under the user account, including rogue scripts or over-broad AI file-reading tools, can scrape plaintext keys directly from disk.
- **Zero Auditability**: There is no record of when a secret was created, rotated, or accessed.

In `agentic-dev`, we built a native `SecretManager` so engineers never have to choose between strong cryptography and a fast daily workflow.

## 1. Authenticated Encryption at Rest (`agent secret init`)

Instead of scattering plaintext `.env` files around a project, `agentic-dev` stores secrets in an encrypted vault under `.agent/secrets/`.

When you initialize the vault with `agent secret init`, the `SecretManager` enforces modern cryptographic defaults:

- **AES-256-GCM Authenticated Encryption**: Every secret is encrypted with AES-256 in Galois/Counter Mode, providing both confidentiality and tamper detection. If a single byte of the ciphertext is modified on disk, decryption fails immediately.
- **PBKDF2-HMAC-SHA256 Key Derivation**: Master passphrases are stretched using PBKDF2-HMAC-SHA256 with **100,000 iterations** and unique salts, raising the cost of offline brute-force attacks.

Because the vault is encrypted at rest, even if an agent scans the working tree or a laptop backup is inspected, the raw API tokens are never exposed in plaintext.

## 2. Native OS Keyring Integration (`agent secret login`)

The classic failure mode of developer security tools is friction. If an engineer has to type a 24-character master passphrase every time they run `agent preflight` or `agent implement`, they will abandon the vault within a week and go right back to `.env`.

`agent secret login` removes that friction by delegating session key storage to the operating system's native keyring over secure IPC:

- **macOS**: Apple Keychain
- **Windows**: Windows Credential Locker
- **Linux**: Secret Service API (GNOME Keyring / KDE KWallet)

You authenticate once, and subsequent CLI commands unlock the vault seamlessly through the OS keyring without prompting on every invocation and without writing the master key to a plaintext file in `$HOME`.

## 3. Enterprise Readiness: Audit Logs, Rotation, and CI/CD

Local ergonomics matter, but security controls also have to survive enterprise compliance reviews and automated pipelines.

### Structured Audit Logging

Every vault mutation and access emits a structured, non-sensitive JSON audit entry tagged `SECRET_OP`. The log records the operation type, timestamp, and key identifier while guaranteeing that secret values are never written to stdout, stderr, or log files. That gives security teams a clean, SOC2-ready audit trail out of the box.

### Atomic Key Rotation

Rotating a master key across dozens of stored credentials is notoriously error-prone when done manually. `agent secret rotate-key` re-encrypts the vault atomically with a new master key, ensuring the vault never lands in a half-migrated or corrupted state if the process is interrupted.

### Headless CI/CD Execution

Interactive OS keyrings do not exist inside ephemeral GitHub Actions runners. For automated pipelines, `agentic-dev` supports headless decryption by injecting `AGENT_MASTER_KEY` via your CI platform's encrypted secrets store. The exact same `agent preflight` and governance checks that run locally execute cleanly in CI without maintaining a parallel secrets mechanism.

## 4. Security That Developers Actually Use

Good developer security is quiet. When authenticated encryption, OS keyring integration, atomic rotation, and headless CI support are built directly into the CLI, doing the safe thing becomes the easiest thing. Plaintext `.env` files stop being a necessary evil and become a legacy habit you can safely leave behind.

Source repository: [jhcook/agentic-dev](https://github.com/jhcook/agentic-dev).
