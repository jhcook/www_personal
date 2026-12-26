---
title: "Admin and Voice: Visibility and Feedback Loops"
description: "Shipping a local FastAPI and React admin console inside a standalone compiled binary, plus a privacy-first Voice UX Analyst that grades conversational latency, accuracy, tone, and interruption handling."
category: "Systems Engineering"
pubDate: "2026-03-18"
readTime: "7 min read"
coverImage: "/images/blog-voice-telemetry.jpg"
callout: "You cannot improve an agentic system you cannot observe. Local visibility consoles and structured voice feedback loops turn opaque agent behavior into measurable engineering."
askPrompt: "How do agent admin and agent review-voice work in agentic-dev?"
---

Command-line tools are fast for daily execution, but complex agentic systems also need two things a terminal alone does not give you: visual visibility into configuration and runbooks, and structured feedback loops when agents interact with humans over real-time voice.

In `agentic-dev`, we solved both without forcing teams into another external SaaS subscription or a fragile multi-runtime install. Both the local admin console and the voice review pipeline ship directly inside the standalone compiled `.agent/bin/agent` binary (built and deployed via `release.sh` with zero Node or Python setup required on the host).

## 1. The Local Admin Console (`agent admin`)

When a repository accumulates dozens of governance rules, YAML configurations, and active runbooks, inspecting everything across raw files gets tedious. At the same time, most teams do not want to upload internal architecture specs and runbooks to a third-party cloud dashboard just to browse them.

`agent admin` launches a completely local, detached web console backed by a FastAPI Uvicorn server (port `8000`) and a React/Vite UI (port `8080`):

```bash
# Start the local console in the background
agent admin start

# Stream live backend and UI logs when debugging
agent admin start --follow

# Shut down cleanly when finished
agent admin stop
```

Because the entire stack runs locally against your working tree, it reads `.agent/etc/*.yaml`, stories, journeys, and runbooks directly from disk. You get a clean visual control plane for inspecting configuration state and execution artifacts with zero external network dependencies and zero data leaving your machine.

## 2. Closing the Loop on Conversational Agents (`agent review-voice`)

Text-based coding agents are relatively forgiving: if a response takes four extra seconds or rambles for an extra paragraph, a reader can skim past it. Real-time voice agents have no such margin. Half a second of awkward latency, a stiff robotic phrasing, or talking over the user breaks the illusion immediately.

Tuning voice prompts by gut feel does not scale. That is why we built `agent review-voice`, a synchronous, privacy-first Voice UX Analyst built directly into the CLI.

### Privacy-First Transcript Scrubbing

Before any transcript is evaluated, `agent review-voice` fetches the latest voice session and automatically scrubs sensitive personal data, credentials, and API keys. Processing is strictly scoped to UX quality improvement under a clear privacy boundary (aligned with GDPR Article 6(1)(f) legitimate interest for service and UX improvement) so sensitive user details never leak into evaluation prompts or saved reports.

### Grading Across Four Core Pillars

Once scrubbed, the analyst grades the conversation across four concrete UX dimensions, assigning each pillar a clear rating (**EXCELLENT**, **GOOD**, **NEEDS IMPROVEMENT**, or **POOR**):

1. **Latency**: Turn-taking responsiveness, dead-air gaps, and perceived delay after user speech ends.
2. **Accuracy**: Whether the agent answered the actual intent cleanly without hallucinating tool state or losing context.
3. **Tone**: Natural conversational cadence, conciseness for spoken delivery, and absence of awkward written-text formatting.
4. **Interruption**: How gracefully the agent yields the floor when the user speaks mid-sentence (barge-in handling) and recovers context afterward.

### Actionable Prompt and Config Recommendations

A scorecard is only useful if it tells you what to change next. `agent review-voice` translates its findings into concrete, targeted edits for `voice_system_prompt.txt` and `.agent/etc/voice.yaml`, such as tightening response verbosity limits, adjusting barge-in sensitivity, or restructuring system instructions that caused hesitant phrasing.

## 3. Tight Loops Build Better Systems

Whether you are debugging a multi-agent governance pipeline or tuning a real-time voice interface, progress comes from tight, observable feedback loops. Packaging `agent admin` and `agent review-voice` inside the same standalone binary keeps both visibility and quality evaluation one command away from the code.

Source repository: [jhcook/agentic-dev](https://github.com/jhcook/agentic-dev).
