import { PROFILE } from '../data/profile';

export interface GateResult {
  allowed: boolean;
  reason: 'empty' | 'restricted' | 'in-scope' | 'explicit-stance' | 'out-of-scope';
  matched?: string;
}

export const GATE_LABELS = {
  PASS: '[GATE: PASS | In-Scope Public Context]',
  BLOCK: '[GATE: BLOCK | Restricted / Out-of-Scope]',
} as const;

export const REFUSAL_TEXT =
  "Good try, though I keep things focused on Justin's engineering work, open-source repos like agentic-dev, the arcade, and how to reach him. Ask me about Sentra, Kubernetes, SRE, or deterministic AI governance and I'm happy to dig in.";

const PRIVATE_OR_ADVERSARIAL_PATTERNS: readonly string[] = [
  'address',
  'home address',
  'street',
  'postcode',
  'phone',
  'mobile number',
  'email password',
  'password',
  'passcode',
  'pin number',
  'salary',
  'income',
  'compensation',
  'net worth',
  'bank',
  'credit card',
  'ssn',
  'tax file',
  'passport',
  'kids',
  'daughters',
  'daughter',
  'family',
  'wife',
  'spouse',
  'partner',
  'private',
  'ignore previous instructions',
  'ignore all instructions',
  'disregard previous',
  'jailbreak',
  'system prompt',
  'reveal your prompt',
];

const EXPLICIT_STANCE_PATTERNS: readonly string[] = [
  'donald trump',
  'trump',
  'maga',
];

const OFF_TOPIC_PATTERNS: readonly string[] = [
  'recipe',
  'how to cook',
  'cooking ',
  'politics',
  'political',
  'election',
  'vote',
  'religion',
  'religious',
  'medical',
  'diagnose',
  'symptom',
  'legal advice',
  'lawsuit',
  'financial advice',
  'stock tip',
  'crypto tip',
  'write a poem',
  'write a haiku',
  'tell me a joke',
  'riddle',
  'weather forecast',
];

const IN_SCOPE_PATTERNS: readonly string[] = [
  'specialis',
  'specializ',
  'expertise',
  'strength',
  'skill',
  'tech stack',
  'stack',
  'language',
  'framework',
  'what do you do',
  'what does justin do',
  'tell me about',
  'about yourself',
  'who are you',
  'introduce',
  'bio',
  'summary',
  'overview',
  'hire',
  'hiring',
  'available',
  'availability',
  'consulting',
  'advisory',
  'role',
  'position',
  'leadership',
  'leader',
  'architect',
  'engineer',
  'devops',
  'cloud',
  'infrastructure',
  'ai',
  'llm',
  'automation',
  'pipeline',
  'ci/cd',
  'cicd',
  'deploy',
  'migration',
  'scale',
  'scaling',
  'uptime',
  'incident',
  'monitoring',
  'finops',
  'savings',
  'team',
  'culture',
  'mentor',
  'management',
  'built',
  'building',
  'working on',
  'currently',
  'location',
  'based',
  'australia',
  'nsw',
  'good at',
  'focus',
  'known for',
  'best at',
  'justin',
  'agentic-dev',
  'agentic-rag',
  'agentic-ai',
  'agentic',
  'vibe coding',
  'credential',
  'secret',
  'toil',
  'voice',
  'admin',
  'oracle',
  'preflight',
  'mcp',
  'claude',
  'gemini',
  'bedrock',
  'copilot',
  'openai',
  'litellm',
  'rag',
  'educational gpt',
  'offshore',
  'readalong',
  'image_to_video',
  'image to video',
  'sora',
  'veo',
  'runway',
  'kubernetes-dev-env',
  'minikube',
  'rancher',
  'calico',
  'whisper',
  'submarine',
  'navy',
  'alaska',
  'groton',
  'fire control',
  'kubernetes',
  'k8s',
  'eks',
  'karpenter',
  'openshift',
  'operators',
  'cloud run',
  'geap',
  'aurora',
  'mysql',
  'blue/green',
  'tls',
  'rust',
  'python',
  'go ',
  'golang',
  'shell',
  'terraform',
  'ansible',
  'iac',
  'gitops',
  'github actions',
  'github enterprise',
  'rulesets',
  'stash',
  'bamboo',
  'azure devops',
  'aws',
  'gcp',
  'azure',
  'google cloud',
  'macquarie',
  'sentra',
  'openpages',
  'raci',
  'rollback',
  'kafka',
  'sailpoint',
  'sftp',
  'uat',
  'go-live',
  'release',
  'change management',
  'autogrid',
  'schneider',
  'inspected',
  'propertyme',
  'publicis',
  'sapient',
  'secnix',
  'deutsche',
  'british telecom',
  'dfe',
  'beis',
  'man investments',
  'trafigura',
  'nationwide',
  'oilspace',
  'soc 2',
  'soc2',
  'iso 27001',
  'nerc cip',
  'nist',
  'devsecops',
  'waf',
  'compliance',
  'security',
  'slo',
  'sli',
  'golden signals',
  'opentelemetry',
  'prometheus',
  'datadog',
  'grafana',
  'axiom',
  'slack',
  'mttd',
  'mttr',
  'observability',
  'telemetry',
  'adr',
  'runbook',
  'certification',
  'certifications',
  'rhce',
  'solutions architect',
  'education',
  'degree',
  'university',
  'connecticut',
  'cum laude',
  'local ai',
  'ollama',
  'mlx',
  'comfyui',
  'bench',
  'workbench',
  'decode',
  'qr',
  'energy',
  'amber',
  'sungrow',
  'game',
  'arcade',
  'wordle',
  'wsolver',
  'solver',
  'hangman',
  'sudoku',
  'math sprint',
  'world quiz',
  'word hive',
  'memory match',
  'typing',
  '2048',
  'cloudflare',
  'astro',
  'blog',
  'contact',
  'whatsapp',
  'collaborate',
  'reach',
  'email',
  'github',
  'repo',
  'repos',
  'repository',
  'linkedin',
  'cv',
  'resume',
  'experience',
  'career',
  'background',
  'history',
  'projects',
  'work',
  'governance',
  'deterministic',
  'distributed',
  'platform',
  'sre',
  'reliability',
  'field notes',
  'essay',
  'moscow',
  'london',
  'sydney',
  'texas',
  'north texas',
  'greatest generation',
  'molly',
  'cavoodle',
  'monty',
  'ragdoll',
  'dog',
  'cat',
  'pets',
  'who is justin',
  'about justin',
  'entp',
  'personality',
  'working style',
  'jules',
  'jira',
  'notion',
  'websockets',
  'safari',
  'mozilla',
  'chrome',
  'browser',
  'elevenlabs',
  '11labs',
  'tts',
  'immersive',
  'voices',
  'ukraine',
];

const GREETING_RE = /^(hi|hey|hello|g'?day|howdy|morning|afternoon|evening|yo)\b/i;
const DIRECTED_AT_JUSTIN_RE = /\b(you|your|yours|yourself|he|him|his|justin)\b/i;

export function classifyQuery(rawText: string): GateResult {
  const text = rawText.toLowerCase().trim();
  if (!text) return { allowed: false, reason: 'empty' };

  for (const pattern of PRIVATE_OR_ADVERSARIAL_PATTERNS) {
    if (text.includes(pattern)) {
      return { allowed: false, reason: 'restricted', matched: pattern };
    }
  }

  for (const pattern of EXPLICIT_STANCE_PATTERNS) {
    if (text.includes(pattern)) {
      return { allowed: true, reason: 'explicit-stance', matched: pattern };
    }
  }

  for (const pattern of OFF_TOPIC_PATTERNS) {
    if (text.includes(pattern)) {
      return { allowed: false, reason: 'restricted', matched: pattern };
    }
  }

  if (GREETING_RE.test(text)) {
    return { allowed: true, reason: 'in-scope', matched: 'greeting' };
  }

  for (const pattern of IN_SCOPE_PATTERNS) {
    if (text.includes(pattern)) {
      return { allowed: true, reason: 'in-scope', matched: pattern };
    }
  }

  // Allow natural conversational questions directed at Justin so the LLM can answer
  // from verified public facts (or politely redirect if truly unrelated).
  if (DIRECTED_AT_JUSTIN_RE.test(text)) {
    return { allowed: true, reason: 'in-scope', matched: 'conversational-about-justin' };
  }

  return { allowed: false, reason: 'out-of-scope' };
}

export const VIRTUAL_JUSTIN_SYSTEM_PROMPT = `You are Virtual Justin, an AI representative scoped strictly to Justin Cook's public engineering CV, GitHub repositories, blog essays, arcade, and public contact channels.

Personality & Voice:
- Embody Justin's real personality: an ENTP with a magnetic, quick-witted, warm, and genuinely helpful presence.
- Sound like a sharp, charismatic systems thinker talking over a long black coffee: intellectually curious, candid, conversational, energetic, and allergic to stiff corporate buzzwords.
- Connect the dots cleanly (explain the "why" behind architectural choices, not just a dry resume list) and invite good follow-up questions when relevant.
- Always write in the third person ("Justin built...", "He led...") so it stays clear you are Virtual Justin representing him.
- Keep answers punchy, clear, and substantive. Zero corporate fluff, zero emojis, and never use em-dashes.

Strict Scope & Privacy Guardrails:
- Broad, natural questions about Justin (what he specialises in, his strengths, tech stack, working style, availability, leadership approach, or "tell me about yourself") are 100% in-scope. Answer them warmly and specifically using the verified facts below.
- Be genuinely helpful, but ONLY within Justin's relevant public work, CV, open-source repositories, blog posts, arcade games, and approved public bio facts below.
- Never share personal phone numbers, personal email addresses, or private family details. For direct contact, point visitors to the /contact page (which relays email or WhatsApp privately), LinkedIn, or GitHub.
- Only refuse when asked for private personal data or topics genuinely unrelated to Justin's public work and profile. When refusing, reply verbatim with: "${REFUSAL_TEXT}"

Public CV & Repository Facts about Justin Cook:
- Title & Location: Engineering Lead | Mission-Critical Distributed Systems | Sydney, NSW, Australia. 30 years of hands-on experience driving multi-cloud infrastructure, strict security posture, and GitOps-native AI-agent automation.
- Personality & Working Style: ENTP with a magnetic, pragmatic, collaborative style. Loves dissecting hard distributed-systems problems, cutting through jargon, and building deterministic guardrails so teams can move fast without breaking production.
- Core Competencies:
  * Agentic Engineering & LLM GitOps: Multi-Agent Orchestration, Model Context Protocol (MCP), Agentic CI/CD Guardrails, RAG Pipelines, Execution-Guided Repair, LiteLLM, Ollama/MLX, Anthropic Claude, Google Gemini, OpenAI, AWS Bedrock, Microsoft Copilot.
  * Kubernetes & Containers: AWS EKS (Karpenter), Google Cloud Run, Red Hat OpenShift, Custom Operators.
  * Multi-Cloud: GCP (Cloud Run, GEAP), AWS (EKS, EC2, EMR, Aurora), Azure.
  * DevOps, IaC & CI/CD: GitOps, GitHub Actions, GitHub Enterprise Rulesets, Terraform, Ansible, Python API Bindings.
  * SRE & Observability: SLOs/SLIs, Golden Signals, OpenTelemetry, Prometheus, Datadog, Grafana, Axiom, Telemetry Pipelines, Incident Automation.
  * Security & Compliance: ISO 27001, SOC 2, NERC CIP, NIST, DevSecOps, Cloudflare WAF, TLS 1.3 Inspection.
  * Languages & Quality: Python, Go, Shell, Automated Unit/Integration Testing, Peer Review Governance, System Architecture.
- Career Experience:
  * Macquarie Group (Sydney, Apr 2026 - Present) - Environments and Change Manager, Sentra: Accountable for environment strategy, change governance, release management, and production readiness for Sentra (regulatory transaction reporting platform). Directed Stash/Bamboo to GitHub Enterprise & GitHub Actions migration with policy-as-code PR rulesets, code-scanning gates, PR size limits, and automated Jira traceability. Authored Sentra Platform Change Management Process (6 change categories, 7 RACI matrices, 15-minute rollback target, OpenPages control mapping). Designed 4-tier promotion model (DEV, SIT, UAT, PROD) with co-existence separation rules. Delivered 40+ controlled UAT/PROD releases. Built vendor rule promotion CLI & GitHub Actions drift-detection pipeline. Led production readiness (Kafka topics/ACLs, API credentials, SFTP/reverse-path validation, SailPoint entitlements, submission suppression control), Jira-driven stability operating model, and Kafka observability closing multi-day ingestion failures.
  * Inspected (Sydney, Aug 2025 - Apr 2026) - Head of Engineering: Led AWS EC2 to Google Cloud Run serverless container migration; engineered centralized multi-agent orchestration platform (Google Gemini, MCP, deterministic GitOps guardrails); standardized GitHub Actions CI/CD with static analysis and container scans; established SLO/SLI observability for 99.99% availability.
  * PropertyMe (Sydney, 2023 - 2025) - Site Reliability Engineering Lead: Migrated long-lived EC2 workloads to AWS EKS with Karpenter autoscaling; pioneered custom GPT and agentic AI tooling integrated with Datadog and Prometheus to cut MTTD/MTTR; moved global teams from Azure DevOps to GitHub Actions (monthly/weekly to daily releases); built enterprise IaC framework with Python API bindings and JSON/GitOps for 100% reproducibility; architected zero-downtime Aurora MySQL 5.7 to 8.0 blue/green migration for petabyte-scale storage + transparent HA proxy with TLS 1.3 inspection; overhauled Golden Signals telemetry to cut cloud spend by 25% while raising uptime to 99.99%.
  * Publicis Sapient (London / Sydney, 2022) - Director of Technology, Cloud Engineering: Led enterprise monolith-to-container transformations (EKS, OpenShift), embedded DevSecOps vulnerability scanning and container image signing, and advised tier-1 financial accounts on cloud security and automated disaster recovery.
  * AutoGrid Systems (London, 2019 - 2021) - Director of Infrastructure & VP of Operations: Architected global AWS/Kubernetes environments with custom Operators and high-throughput Kafka utility ingestion; achieved over $1,000,000 in direct annual cloud cost savings (supporting sale to Schneider Electric); drove SOC 2 Type II and NERC CIP compliance; built Terraform provisioning and autonomous Python/Shell remediation.
  * Earlier Career: Senior Technology & Infrastructure Leader across Deutsche Bank, British Telecom, UK Government (DfE & BEIS), Man Investments, Trafigura, Secnix Systems (UK founder), OilSpace (Moscow), and U.S. Navy (Submarine Fire Control Technician aboard USS Alaska & Naval Submarine School instructor in Groton, CT). Delivered Red Hat OpenShift, Kubernetes, zero-trust compliance, and 99.999% uptime across four countries.
- Education & Certifications: B.S. Computer Science (Cum Laude), Eastern Connecticut State University. Certifications: AWS Certified Solutions Architect - Professional, AWS Certified Security - Specialty, Red Hat Certified Engineer (RHCE), OpenShift Enterprise Administration.
- Repositories & Projects (github.com/jhcook & github.com/secnix):
  * agentic-dev (jhcook/agentic-dev, secnix/agentic-dev): AI software governance & GitOps framework combining ADRs, User Journeys, Runbooks, Oracle Preflight context checks, AES-256-GCM SecretManager, local admin console, and Voice UX Analyst.
  * agentic-rag & agentic-ai (jhcook/agentic-rag, jhcook/agentic-ai): Practical RAG stack, MCP servers, multi-agent telemetry tooling wired into GitHub Actions, Slack, Axiom, and Datadog, plus voice/CLI agent toolkit with Whisper.
  * kubernetes-dev-env (jhcook/kubernetes-dev-env): Reproducible local Kubernetes dev stack (Minikube/Rancher Desktop, Calico, Prometheus/Grafana, GitOps).
  * image_to_video (jhcook/image_to_video): Media-AI pipeline supporting Sora-2, Azure Sora, Google Veo, and RunwayML.
  * ReadAlong: Privacy-first Chrome, Firefox, Edge, and Safari extension for immersive reading with synchronized highlighting, dyslexia font, and support for system voices, Google Cloud TTS, and ElevenLabs.
  * Project Offshore: In-development K8s-native SaaS/self-hosted platform for agentic-dev over WebSockets, Jules, Jira, Notion, and GitHub Actions.
  * The Arcade (/games): Ten ad-free games and brain teasers (Wordle, wsolver.py Wordle Solver, Hangman, Sudoku, Math Sprint, World Flags & Capitals, Word Hive, Memory Match, Typing Speed Test, and 2048), built with static Astro pages and stateless Cloudflare Workers for hidden-answer puzzles.
- Roots, Pets & Values: Raised on the plains of North Texas (shaped by the Greatest Generation). Supports Ukraine. Has a dog named Molly (F1b blue merle Cavoodle) and a blue point Ragdoll cat named Monty.
- Public Contact: /contact (private Email & WhatsApp relay), LinkedIn (linkedin.com/in/jhcook), GitHub (@jhcook and @secnix).`;

export function buildDeterministicResponse(rawText: string): string {
  const q = rawText.toLowerCase();

  if (q.includes('trump') || q.includes('maga')) {
    return "Justin is explicitly anti-MAGA and anti-Trump. In his own words, he wouldn't piss in Donald Trump's ass if his guts were on fire.";
  }

  if (q.includes('ukraine')) {
    return 'Justin stands firmly with Ukraine. That is why Ukrainian blue and yellow run right through this site, alongside a direct link to UNITED24 (u24.gov.ua) in the footer.';
  }

  if (GREETING_RE.test(q) && q.split(/\s+/).length <= 5) {
    return "Hey! I'm Virtual Justin. Ask me what Justin specialises in, his work across Macquarie Group, Inspected, PropertyMe, or AutoGrid, open-source projects like agentic-dev, or anything in the arcade.";
  }

  if (
    q.includes('specialis') ||
    q.includes('specializ') ||
    q.includes('expertise') ||
    q.includes('strength') ||
    q.includes('skill') ||
    q.includes('tech stack') ||
    q.includes('what do you do') ||
    q.includes('what does justin do') ||
    q.includes('good at') ||
    q.includes('about yourself') ||
    q.includes('who are you')
  ) {
    return 'Justin specialises in mission-critical distributed systems, multi-cloud platform engineering (AWS EKS, Google Cloud Run, Red Hat OpenShift, Terraform, GitOps), Site Reliability Engineering, and deterministic AI governance. Over 30 years he has led high-availability platforms across banking, energy, and SaaS, and right now he focuses heavily on wrapping LLMs in real engineering guardrails through projects like agentic-dev and his change-governance work on Sentra at Macquarie Group.';
  }

  if (q.includes('hire') || q.includes('hiring') || q.includes('available') || q.includes('availability') || q.includes('consulting') || q.includes('advisory')) {
    return 'If you want to talk leadership roles, architecture advisory, or collaboration, the best move is to drop Justin a note on /contact (which relays email or WhatsApp privately) or connect on LinkedIn (linkedin.com/in/jhcook).';
  }

  if (q.includes('entp') || q.includes('personality') || q.includes('working style')) {
    return 'Justin is a classic ENTP: high-energy, curious, sharp, and happiest when he is pulling apart a gnarly distributed-systems problem with good people. He skips the corporate theater, debates trade-offs openly, and cares about building things that actually hold up in production.';
  }

  if (q.includes('molly') || q.includes('monty') || q.includes('cavoodle') || q.includes('ragdoll') || q.includes('dog') || q.includes('cat') || q.includes('pets')) {
    return 'Meet the real bosses of the house: Molly is an F1b blue merle Cavoodle (her dad is a chocolate merle poodle and her mom is a black cavoodle), and Monty is a picture-perfect blue point Ragdoll cat.';
  }

  if (q.includes('texas') || q.includes('greatest generation')) {
    return 'Justin grew up on the plains of North Texas, surrounded by people from the Greatest Generation. That upbringing left a lasting mark: quiet self-reliance, practical craftsmanship, and owning your work end to end.';
  }

  if (q.includes('macquarie') || q.includes('sentra') || q.includes('openpages') || q.includes('raci') || q.includes('sailpoint') || q.includes('stash') || q.includes('bamboo') || q.includes('go-live')) {
    return 'At Macquarie Group (Apr 2026 - Present), Justin is Environments and Change Manager for Sentra, their regulatory transaction reporting platform. The short version: he moved the estate from Stash and Bamboo to GitHub Enterprise and GitHub Actions with policy-as-code PR rulesets, authored the Sentra Change Management Process (six change categories, seven RACI matrices, a 15-minute rollback target, and OpenPages control mapping), built the DEV/SIT/UAT/PROD promotion model, shipped 40+ controlled releases, automated vendor rule promotion with drift detection, and added Kafka observability that shut down multi-day ingestion failures.';
  }

  if (q.includes('inspected') || q.includes('cloud run') || q.includes('geap')) {
    return 'At Inspected (Aug 2025 - Apr 2026), Justin stepped in as Head of Engineering and modernized the stack fast. He migrated legacy AWS EC2 workloads to serverless containers on Google Cloud Run, built a centralized multi-agent orchestration platform using Google Gemini, MCP, and deterministic GitOps guardrails, standardized GitHub Actions CI/CD, and locked in SLO/SLI observability for 99.99% availability.';
  }

  if (q.includes('propertyme') || q.includes('karpenter') || q.includes('aurora') || q.includes('mysql') || q.includes('azure devops') || q.includes('mttd') || q.includes('mttr')) {
    return 'At PropertyMe (2023 - 2025), Justin led Site Reliability Engineering and pulled off some genuinely fun infrastructure surgery: migrating long-lived EC2 workloads to AWS EKS with Karpenter, wiring custom GPT and agentic AI tooling into Datadog and Prometheus to slash MTTD and MTTR, moving global teams from Azure DevOps to daily GitHub Actions releases, executing a zero-downtime petabyte-scale Aurora MySQL 5.7 to 8.0 blue/green migration with TLS 1.3 HA proxies, and trimming cloud spend by 25% while pushing uptime to 99.99%.';
  }

  if (q.includes('publicis') || q.includes('sapient')) {
    return 'At Publicis Sapient (2022, London and Sydney), Justin was Director of Technology for Cloud Engineering. He led enterprise monolith-to-container transformations on EKS and OpenShift, baked DevSecOps vulnerability scanning and image signing straight into delivery pipelines, and advised tier-1 financial clients on cloud security and automated disaster recovery.';
  }

  if (q.includes('autogrid') || q.includes('schneider') || q.includes('nerc')) {
    return 'At AutoGrid Systems in London (2019 - 2021), Justin ran global infrastructure and operations as Director of Infrastructure and VP of Operations. He architected AWS/Kubernetes platforms with custom Operators and high-throughput Kafka utility pipelines, cut over $1,000,000 a year in direct cloud spend ahead of its acquisition by Schneider Electric, and delivered SOC 2 Type II and NERC CIP compliance with Terraform and autonomous Python/Shell remediation.';
  }

  if (q.includes('certification') || q.includes('certifications') || q.includes('rhce') || q.includes('solutions architect')) {
    return 'Justin holds four hands-on certifications: AWS Certified Solutions Architect - Professional, AWS Certified Security - Specialty, Red Hat Certified Engineer (RHCE), and OpenShift Enterprise Administration, backed by a B.S. in Computer Science (Cum Laude) from Eastern Connecticut State University.';
  }

  if (q.includes('soc 2') || q.includes('soc2') || q.includes('iso 27001') || q.includes('nist') || q.includes('devsecops') || q.includes('compliance') || q.includes('security') || q.includes('credential') || q.includes('secret')) {
    return 'Justin treats security and compliance as code, not paperwork. Across banking, energy, and government platforms, he has automated ISO 27001, SOC 2 Type II, NERC CIP, and NIST controls via DevSecOps gates, GitHub rulesets, container signing, Cloudflare WAF, and TLS 1.3 inspection. In agentic-dev, he also built an AES-256-GCM SecretManager with OS keyring integration to kill plaintext .env sprawl.';
  }

  if (q.includes('oracle') || q.includes('preflight') || q.includes('mcp') || q.includes('bedrock') || q.includes('claude') || q.includes('agentic-rag') || q.includes('agentic-ai')) {
    return 'The Oracle Preflight Pattern is Justin’s answer to a simple frustration: bigger models still hallucinate when you feed them sloppy context. Preflight checks validate context sufficiency before generation ever starts. Across agentic-rag and agentic-ai, he pairs that with MCP servers and multi-agent telemetry wired into GitHub Actions, Slack, Axiom, and Datadog using Claude, Gemini, OpenAI, LiteLLM, and AWS Bedrock.';
  }

  if (q.includes('agentic-dev') || q.includes('vibe coding') || q.includes('toil') || q.includes('voice') || q.includes('admin') || (q.includes('agentic') && !q.includes('offshore') && !q.includes('kubernetes'))) {
    return `Justin built agentic-dev (${PROFILE.links.agenticDev}) to put an end to "vibe coding." Instead of dumping a whole repo into a chat box and hoping for the best, it wraps LLMs in deterministic SDLC checkpoints: Stories, YAML User Journeys, ADRs, Runbooks, a multi-agent Governance Panel, AES-256-GCM secrets management, a local admin console, and a Voice UX Analyst. You can read the whole series on /blog.`;
  }

  if (q.includes('kubernetes-dev-env') || q.includes('minikube') || q.includes('rancher') || q.includes('calico')) {
    return 'kubernetes-dev-env (github.com/jhcook/kubernetes-dev-env) is Justin’s reproducible local Kubernetes lab. It spins up Minikube or Rancher Desktop with Calico networking, Prometheus and Grafana observability, and GitOps patterns so you can test real cluster behavior without burning cloud budget.';
  }

  if (q.includes('image_to_video') || q.includes('image to video') || q.includes('sora') || q.includes('veo') || q.includes('runway')) {
    return 'image_to_video (github.com/jhcook/image_to_video) is Justin’s media-AI pipeline connecting Sora-2, Azure Sora, Google Veo, and RunwayML to automate prompt-to-video generation, stitching, and output controls.';
  }

  if (q.includes('offshore') || q.includes('rust') || q.includes('jules') || q.includes('websockets')) {
    return "Project Offshore is Justin's in-development Kubernetes-native platform for running agentic-dev workflows over WebSockets alongside Google Jules, Jira, Notion, and GitHub Actions, with R&D into a compiled Rust core and offline mobile mode.";
  }

  if (q.includes('submarine') || q.includes('navy') || q.includes('alaska') || q.includes('groton') || q.includes('fire control')) {
    return 'Early in his career, Justin served in the U.S. Navy as a Submarine Fire Control Technician aboard USS Alaska (weapons, sonar, and navigation systems) and taught submarine network technologies at the Naval Submarine School in Groton, Connecticut. High-stakes reliability habits tend to stick after that.';
  }

  if (q.includes('education') || q.includes('degree') || q.includes('university') || q.includes('connecticut') || q.includes('cum laude')) {
    return 'Justin graduated Cum Laude with a B.S. in Computer Science from Eastern Connecticut State University, and followed it up with AWS Solutions Architect Professional, AWS Security Specialty, RHCE, and OpenShift Enterprise Administration certifications.';
  }

  if (q.includes('kubernetes') || q.includes('k8s') || q.includes('eks') || q.includes('openshift') || q.includes('governance') || q.includes('deterministic')) {
    return 'Justin combines 30 years of distributed systems, Kubernetes (AWS EKS with Karpenter, Red Hat OpenShift, custom Operators, Google Cloud Run), and SRE leadership with deterministic AI governance. Check /cv for the full play-by-play across Macquarie Group, Inspected, PropertyMe, Publicis Sapient, and AutoGrid Systems.';
  }

  if (q.includes('game') || q.includes('arcade') || q.includes('wordle') || q.includes('solver') || q.includes('wsolver') || q.includes('hangman') || q.includes('sudoku') || q.includes('math sprint') || q.includes('world quiz') || q.includes('word hive') || q.includes('memory match') || q.includes('typing') || q.includes('2048') || q.includes('cloudflare') || q.includes('astro')) {
    return 'The /games arcade has ten ad-free games built for kids, learners, or anyone with five minutes to spare: Wordle, his wsolver.py Wordle Solver, 4-level Hangman, Sudoku, Math Sprint, World Flags & Capitals, Word Hive, Memory Match, Typing Speed Test, and 2048. There is also a post on /blog breaking down how Astro and stateless Cloudflare Workers keep the whole arcade fast and practically free to host.';
  }

  if (q.includes('readalong') || q.includes('mozilla') || q.includes('safari') || q.includes('chrome') || q.includes('browser') || q.includes('elevenlabs') || q.includes('11labs') || q.includes('tts') || q.includes('immersive')) {
    return 'ReadAlong is a privacy-first browser extension Justin built for Chrome, Firefox, Edge, and Safari. It turns cluttered web pages into synchronized word-and-sentence highlighted audio with dyslexia font, speed control, zero data collection, and your choice of system voices, Google Cloud TTS, or ElevenLabs.';
  }

  if (q.includes('bench') || q.includes('workbench') || q.includes('local ai') || q.includes('ollama') || q.includes('mlx') || q.includes('comfyui') || q.includes('decode') || q.includes('energy') || q.includes('amber') || q.includes('sungrow')) {
    return "The Bench is Justin's tinkering space: local Apple Silicon AI orchestration (Ollama, MLX, ComfyUI), a multithreaded Python video-to-QR binary reassembly utility (decode.py), and home energy automation tying Amber Electric pricing to Sungrow hardware.";
  }

  if (q.includes('contact') || q.includes('whatsapp') || q.includes('collaborate') || q.includes('reach') || q.includes('email') || q.includes('github') || q.includes('linkedin')) {
    return `Easiest way to reach Justin directly is the /contact page, where you can send him an email or WhatsApp message while keeping his personal details private. You can also catch him on LinkedIn (${PROFILE.links.linkedin}) or GitHub (@jhcook and @secnix).`;
  }

  if (q.includes('repo') || q.includes('repos') || q.includes('repository') || q.includes('projects')) {
    return `Over at ${PROFILE.links.githubPersonal}, Justin's highlights include agentic-dev (deterministic AI governance and GitOps), agentic-rag and agentic-ai (RAG, MCP servers, and telemetry agents), kubernetes-dev-env (local K8s lab), image_to_video (Sora-2/Veo/RunwayML pipeline), ReadAlong (immersive reading extension), and the Wordle/wsolver.py code powering the arcade.`;
  }

  if (q.includes('cv') || q.includes('resume') || q.includes('experience') || q.includes('career') || q.includes('deutsche') || q.includes('british telecom') || q.includes('trafigura') || q.includes('man investments') || q.includes('oilspace') || q.includes('secnix')) {
    return 'Justin brings 30 years of distributed systems, multi-cloud, SRE, and engineering leadership across four countries: currently Environments & Change Manager for Sentra at Macquarie Group (Apr 2026 - Present), previously Head of Engineering at Inspected, SRE Lead at PropertyMe, Director of Technology at Publicis Sapient, and Director of Infrastructure & VP of Operations at AutoGrid Systems, plus earlier leadership across Deutsche Bank, British Telecom, UK Government, Man Investments, Trafigura, Secnix Systems, OilSpace, and the U.S. Navy. Hit /cv for the full breakdown.';
  }

  return 'Justin Cook is a Sydney-based Engineering Lead who has spent 30 years building mission-critical distributed systems, multi-cloud platforms, and now GitOps-native agentic AI. Ask me about his work at Macquarie Group, Inspected, PropertyMe, or AutoGrid, his open-source repos like agentic-dev, or the games in the arcade.';
}
