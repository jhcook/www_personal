---
title: "Engineering Discipline in the Age of AI: The End of Vibe Coding"
description: "Why unstructured context stuffing breaks down at enterprise scale, and how agentic-dev wraps LLMs in deterministic SDLC boundaries, User Journeys, and multi-agent governance."
category: "AI Governance"
pubDate: "2026-10-18"
readTime: "8 min read"
coverImage: "/images/blog-engineering-discipline.jpg"
callout: "AI coding requires more discipline and curated context, not less. Stop treating LLMs as omniscient oracles and manage them as capable, easily distracted junior developers."
askPrompt: "What is agentic-dev and how does it replace vibe coding?"
---

The rise of generative AI has fundamentally altered how software is written. Amidst impressive demos of applications conjured from a single prompt, a dangerous anti-pattern has taken hold: **vibe coding**.

Vibe coding is the reliance on unstructured prompts, massive context windows, and iterative guessing without formal engineering rigor. It feels fast on day one, but it breaks down rapidly at enterprise scale. To harness Large Language Models (LLMs) in real production engineering, we have to stop treating them as omniscient oracles and start managing them like highly capable, easily distracted junior developers.

That is why I built **`agentic-dev`**.

## 1. The Crisis of Vibe Coding

Vibe coding happens when an engineer dumps an entire codebase into an LLM, types a vague prompt like "add a user profile page," and accepts the resulting diff without architectural boundaries.

### The Context Stuffing Trap

The core fallacy of vibe coding is **context stuffing**: assuming that a million-token context window means a model can reason reliably across an entire application at once. In practice, stuffing a context window creates cognitive overload. As the window swells, attention degrades, critical constraints get ignored, dependencies are hallucinated, and unrelated logic gets silently overwritten.

### The Production Fallout

In a probabilistic system, relying on context stuffing guarantees non-deterministic outcomes:

- **Silent Regressions**: The model implements a new feature while unknowingly breaking a bespoke authentication flow it lost track of midway through generation.
- **Architectural Decay**: Without hard boundaries, an LLM takes the path of least resistance, bypassing service layers or mixing frontend concerns directly into backend APIs.
- **Unverifiable PRs**: Human reviewers get buried under massive, undocumented diffs generated in seconds.

AI-assisted engineering requires *more* discipline and *curated* context, not less.

## 2. The Solution: `agentic-dev`

`agentic-dev` is a deterministic framework that treats AI as a suite of tightly constrained virtual developers. Rather than one sprawling prompt, it breaks the Software Development Lifecycle (SDLC) into discrete, verifiable stages.

### Provider Agnosticism

Vendor lock-in is a real risk in a fast-moving AI ecosystem. `agentic-dev` abstracts the model layer so teams can swap cleanly between Google Gemini, OpenAI, Vertex AI, Anthropic Claude, and GitHub Models based on latency, reasoning strength, or privacy constraints.

### Core Philosophy

1. **Workflows are Instructions**: If a disciplined human engineer can follow a repeatable procedure, an agent can automate it.
2. **Governance is Code**: Security, compliance, and architectural rules are not polite suggestions. They are explicit markdown rules in `.agent/rules/` that physically block pull requests when violated.

## 3. Natural Language as Code and Context Curation

In `agentic-dev`, the durable source of truth sits in structured Markdown and YAML alongside the codebase:

- **Stories, Journeys, ADRs, and Runbooks**: Business features are captured as **Stories**, testable UX contracts as **User Journeys**, architectural trade-offs as **ADRs**, and step-by-step file plans as **Runbooks**. Together they act as the literal compiler inputs for the implementing agent.
- **Context Curation**: Instead of dumping the whole repo into the prompt, `agentic-dev` actively *restricts* the context window to the active Runbook, linked Story, and explicitly relevant Rules. Narrower, cleaner context dramatically improves reasoning fidelity.
- **Multi-Agent Governance Panel**: Specialized roles (`@Architect`, `@Security`, `@QA`) review both the design plan and the staged diff in parallel before a human reviewer ever opens the PR.

## 4. User Journeys and the War on Regressions

The biggest recurring failure mode in AI-assisted development is the Context Window Fallacy: the model forgets subtle end-to-end user flows as the repository grows.

`agentic-dev` counters this with **User Journeys**, stored as YAML/Markdown contracts in `.agent/cache/journeys/` representing critical paths through the application (such as password reset or checkout flows).

This enforces the **Journey Gate**: the CLI refuses to let an agent implement code unless a User Journey is linked to the active Story. Because acceptance criteria are anchored to physical YAML contracts, the pipeline models every change against existing journeys and maps them directly to End-to-End tests so the UX contract stays intact.

## 5. Walking the Full AI Assembly Line

A complete feature lifecycle in `agentic-dev` moves through deterministic checkpoints from initial idea to merged PR:

1. `agent onboard` & `agent config`: Initializes schemas, rules, and provider configuration for immediate team standardization.
2. `agent mcp list`: Connects external Model Context Protocol (MCP) servers (such as corporate Notion or NotebookLM) to ground the agent in authoritative internal knowledge.
3. `agent new-story`: Interviews the author and writes traceable business requirements to Markdown.
4. `agent new-journey <STORY_ID>`: Distills acceptance criteria into a testable YAML UX contract.
5. `agent new-adr <STORY_ID>`: Forces architectural decisions and trade-offs to be documented before planning begins.
6. `agent new-runbook <STORY_ID>`: Generates a file-level implementation plan aligned with the approved ADR.
7. `agent panel`: Convenes the Governance Panel during the design phase to catch architectural flaws before code is written.
8. `agent implement <RUNBOOK_ID>`: Generates code strictly against the verified runbook without context stuffing.
9. `agent impact --base main`: Scans dependencies and models blast-radius regression risk on staged changes before review.
10. `agent validate-story` & `agent lint`: Enforces structural validity and syntax rules automatically.
11. `agent preflight`: Runs the full Governance Panel across staged diffs for security, QA, and compliance sign-off.
12. `agent visualize flow` & `agent pr`: Generates architecture diagrams, formats conventional commits, and opens a verified pull request.

## 6. Tradeoffs Worth Acknowledging

Rigor is never free, and adopting a structured agentic pipeline brings real tradeoffs:

- **Learning Curve**: Moving from ad-hoc chat prompts to CLI-driven Stories, ADRs, and YAML Journeys requires a deliberate shift in habits.
- **Documentation Overhead**: Full Runbooks, ADRs, and governance logs are invaluable in regulated or multi-team codebases, but can feel heavy for trivial one-line fixes.
- **API Dependency**: Even with provider abstraction, automated governance gates still depend on upstream LLM availability until you fail over with `--provider`.

## 7. Closing Thought

Typing vague prompts into a chat box and hoping for the best does not scale to production systems. Enterprise AI engineering is about curating context boundaries, encoding governance as executable policy, and verifying every change before merge.

Source repository: [jhcook/agentic-dev](https://github.com/jhcook/agentic-dev).
