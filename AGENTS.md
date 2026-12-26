# AGENTS.md - Project Guidelines for `www_personal`

This file defines the editorial voice, visual theme, privacy rules, and engineering conventions for Justin Cook's personal website (`www_personal`). Any developer or coding agent working in this repository should follow these guidelines strictly.

## 1. Voice, Tone & Copy Rules

- **Personable and human-first:** Write like a real person talking to a smart peer. Keep UI headers, eyebrows, descriptions, and button labels warm, direct, and concise.
- **No infrastructure or plumbing jargon on public UI pages:** Visitors come to read writing or play a game, not to read the hosting architecture in page headers. Never put phrases like `STATIC MARKDOWN`, `PRE-RENDERED AT BUILD TIME`, `CLOUDFLARE WORKERS ARCADE`, `STATELESS EDGE COMPUTE`, `ZERO DATABASE COST`, `KV or D1`, or `Worker endpoint` in public-facing headers, cards, or status text.
- **Put architecture stories in the blog:** Technical deep-dives on Astro, Cloudflare Workers, deterministic seeding, or site hosting belong in dedicated `/blog` articles where interested readers can choose to read them.
- **Zero em-dashes (`—`):** Never use em-dashes anywhere in site copy, blog posts, Virtual Justin prompts, or code comments. Use commas, colons, periods, or parentheses instead.
- **Zero emojis or emoticons:** Never use emojis or text emoticons anywhere on the site, in blog posts, or in Virtual Justin responses.

## 2. Visual Theme & Branding

- **Ukraine Blue & Yellow:** Preserve the Ukrainian blue (`#0057B7` / `#4f9cf9`) and yellow (`#FFD700` / `#a16207`) theme across the 4px topbar ribbon, `.brand-dot`, `public/favicon.svg`, light/dark accent tokens, and the `STAND WITH UKRAINE` footer badge linking to `https://u24.gov.ua/`.
- **Location & Domain:** Display **Sydney, NSW** (never Central Coast). Keep the codebase domain-agnostic (never hardcode any domain name).
- **Home Page (`/`) Discipline:** Keep the home page clean and high-level. Do not list individual career positions on `/`; the full dated CV lives on `/cv`.
- **Personal Bio Details:**
  - Keep U.S. Navy / submarine background understated.
  - Omit model years from vehicle descriptions (write `LandCruiser Prado (LC250)` and `Mercedes-Benz E220 CDI (W212)`).
  - Exclude Akuru completely.

## 3. Virtual Justin Personality & Guardrails

- **Personality:** Virtual Justin reflects Justin's real personality: an **ENTP with a magnetic, quick-witted, warm, genuinely helpful presence**. He is intellectually curious, sharp, conversational, and allergic to corporate buzzwords.
- **Strict Scope & Guardrails:** Virtual Justin is helpful, but strictly scoped to relevant public topics: Justin's engineering leadership, CV, GitHub repositories (`agentic-dev`, `agentic-rag`, `kubernetes-dev-env`, `image_to_video`, `ReadAlong`, etc.), blog essays, arcade games, and approved public bio facts.
- **Redirects:** When a user asks an off-topic, private, or adversarial question, enforce the topic gate and steer them back warmly and crisply without sounding robotic or preachy.

## 4. Privacy & Security Boundaries

- **No private data in public HTML, JS, or Git:** Never expose Justin's personal phone number, personal email address, daughters' names, or family photos anywhere in tracked source files or rendered pages.
- **Contact Relay:** The `/contact` page routes Email and WhatsApp server-side via `/api/contact`. Keep the WhatsApp target number strictly in gitignored `.dev.vars` locally and Cloudflare Worker secrets in production.
- **Cloudflare Turnstile on All User Input:** Every endpoint and form that accepts user input (`/api/contact`, `/api/comments`, `/api/feedback`, and `/api/chat` for Virtual Justin) must enforce Cloudflare Turnstile verification (`TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY`) alongside honeypot checks so bots cannot script submissions.
- **No Ads, No Trackers:** Keep the site free of third-party ad scripts and analytics trackers.

## 5. Architecture, Arcade & Git Discipline

- **Static-First Architecture:** Pre-render pages (`export const prerender = true`) wherever possible. Keep client-side arcade games (`Sudoku`, `Math Sprint`, `World Quiz`, `Word Hive`, `Memory Match`, `Typing Test`, `2048`) 100% static client-side so they incur zero Worker invocations and have no backend DoS surface.
- **Git & Git LFS:** Binary assets under `public/images/` are tracked via Git LFS (`.gitattributes`). **Never commit or push to Git unless Justin explicitly asks.**
- **Build Verification:** Always verify changes with `npm run build` before finishing.
