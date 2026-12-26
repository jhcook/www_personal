export interface TrackRecordEntry {
  org: string;
  role: string;
  location: string;
  dates: string;
  detail: string;
  highlights?: string[];
  current?: boolean;
}

export interface ProjectEntry {
  id: string;
  title: string;
  codeTitle?: boolean;
  statusKey: 'active' | 'dev' | 'shipped' | 'lab';
  statusLabel: string;
  statusVariant?: 'active' | 'shipped' | 'default';
  descriptionHtml: string;
  links?: Array<{ label: string; href: string }>;
  stackLabel?: string;
  askPrompt: string;
}

export const PROFILE = {
  name: 'Justin Cook',
  handle: 'jhcook',
  avatarPath: '/images/justin-avatar.jpg',
  tagline: 'Engineering Lead | Mission-Critical Distributed Systems & Agentic AI',
  location: 'Sydney, NSW, Australia',
  coordsLabel: 'SYDNEY, NSW · AU',
  headline: 'Agentic AI, LLM governance, and mission-critical distributed systems.',
  shortBio:
    'Hands-on Engineering Leader with 30 years of experience driving multi-cloud infrastructure, strict security posture, and GitOps-native AI-agent automation across complex distributed systems.',
  cvSummary:
    'Seasoned, hands-on Engineering Leader with 30 years of experience driving multi-cloud infrastructure, strict security posture, and AI-agent automation across complex distributed systems. Proven track record of architecting mission-critical platforms on-prem and across multiple cloud providers, migrating legacy monoliths to Kubernetes, and enforcing robust SRE practices anchored by strict SLOs and SLIs. Delivers turnkey, GitOps-native LLM and agentic engineering pipelines, embedding Model Context Protocol (MCP) servers, multi-agent orchestration, and deterministic guardrails directly into CI/CD, pull-request governance, telemetry analysis, and incident response to eliminate hallucinations, prevent regressions, and slash MTTD/MTTR. Experienced in highly regulated environments, having established SOC 2, ISO 27001, and NERC CIP compliance controls through automated DevSecOps guardrails.',
  aboutMeParagraphs: [
    "I work in AI, orchestration, and distributed systems, mostly building practical agentic platforms with Claude, Google Gemini, and Model Context Protocol (MCP) integrations. I've spent time across Microsoft Copilot, Claude, and AWS Bedrock, and I've built MCP server integrations across a few content providers to make day-to-day work a bit smoother.",
    "I've also put together open-source projects like Educational GPT Agents and the agentic-dev framework, mainly to explore multi-agent coordination, RAG, and autonomous workflow execution, and created the Oracle Preflight Pattern to help reduce AI hallucinations in production.",
    "I like building useful things, working with good people, and keeping the jargon to a minimum where I can.",
  ],
  education: {
    degree: 'B.S. Computer Science',
    institution: 'Eastern Connecticut State University',
    honors: 'Cum Laude',
  },
  certifications: [
    'AWS Certified Solutions Architect - Professional',
    'AWS Certified Security - Specialty',
    'Red Hat Certified Engineer (RHCE)',
    'OpenShift Enterprise Administration',
  ],
  military: {
    branch: 'United States Navy',
    role: 'Submarine Fire Control Technician & Technical Instructor',
    detail:
      'Served aboard the ballistic missile submarine USS Alaska working on weapons, sonar, and navigation systems; taught information systems administration, network security, and next-generation submarine network technologies at the Naval Submarine School in Groton, Connecticut.',
  },
  links: {
    githubPersonal: 'https://github.com/jhcook',
    githubSecnix: 'https://github.com/secnix',
    linkedin: 'https://www.linkedin.com/in/jhcook',
    agenticDev: 'https://github.com/jhcook/agentic-dev',
    agenticDevSecnix: 'https://github.com/secnix/agentic-dev',
    cvRepo: 'https://github.com/jhcook/cv',
  },
  capabilities: [
    'Agentic Engineering & LLM GitOps: Multi-Agent Orchestration, Model Context Protocol (MCP), Agentic CI/CD Guardrails, RAG Pipelines, Execution-Guided Repair, LiteLLM, Ollama/MLX, Anthropic Claude, Google Gemini, OpenAI',
    'Kubernetes & Container Orchestration: AWS EKS (Karpenter), Google Cloud Run, Red Hat OpenShift, Custom Operators',
    'Multi-Cloud Platforms: GCP (Cloud Run, GEAP), AWS (EKS, EC2, EMR, Aurora), Azure',
    'DevOps, IaC & CI/CD: GitOps, GitHub Actions, GitHub Enterprise Rulesets, Terraform, Ansible, Python API Bindings',
    'Site Reliability Engineering (SRE): SLOs/SLIs, Golden Signals, OpenTelemetry, Prometheus, Datadog, Grafana, Telemetry Pipelines, Incident Automation',
    'Security Posture & Compliance: ISO 27001, SOC 2, NERC CIP, NIST, DevSecOps, Cloudflare WAF, TLS 1.3 Inspection',
    'Software Engineering & Quality: Python, Go, Shell, Automated Unit/Integration Testing, Peer Review Governance, System Architecture',
  ],
} as const;

export const TRACK_RECORD: TrackRecordEntry[] = [
  {
    org: 'Macquarie Group',
    role: 'Environments and Change Manager, Sentra',
    location: 'Sydney, Australia',
    dates: 'Apr 2026 - Present',
    current: true,
    detail:
      'Accountable for environment strategy, change governance, release management, and production readiness for Sentra, the regulatory transaction reporting platform, delivered in co-existence with the incumbent reporting estate, a vendor reporting engine, and a large upstream producer estate.',
    highlights: [
      'Engineering Platform Uplift: Directed migration from Stash and Bamboo to GitHub Enterprise and GitHub Actions, enforcing quality at the pull-request boundary via repository rulesets, dependency and code-scanning gates, PR size limits, and automated Jira traceability checks.',
      'Change Management Framework: Authored the Sentra Platform Change Management Process and supporting standards, defining six change categories, seven RACI matrices, a 15-minute rollback recovery target, and OpenPages control mapping across every producer and consumer system.',
      'Environment Promotion Model: Designed the four-tier promotion model (DEV, SIT, UAT, PROD) with progressively stricter gates and co-existence separation rules preventing Sentra and incumbent production collisions during parallel run.',
      'Release Management: Ran UAT and production release management, delivering 40+ controlled, evidence-bearing releases spanning features, defect fixes, security remediation, and vendor rule promotions.',
      'Vendor Change Governance & Automation: Built a CLI utility and GitHub Actions pipeline to export, promote, release, and verify vendor reporting rules with auditable release manifests and drift detection.',
      'Production Readiness & Kafka Observability: Led production setup (Kafka topics/ACLs, API credentials, SFTP/reverse-path validation, SailPoint entitlements, submission suppression control), introduced a Jira-driven stability operating model, and delivered Kafka observability closing multi-day ingestion failures.',
    ],
  },
  {
    org: 'Inspected',
    role: 'Head of Engineering',
    location: 'Sydney, Australia',
    dates: 'Aug 2025 - Apr 2026',
    detail:
      'Led technology strategy, multi-cloud infrastructure, and AI-native engineering culture for a high-growth platform.',
    highlights: [
      'Multi-Cloud Transformation: Architected and executed cloud migration from legacy AWS EC2 infrastructure to a serverless containerized platform on Google Cloud Run.',
      'Agentic AI Pipeline Integration: Engineered a centralized multi-agent orchestration platform using Google Gemini, MCP integrations, and deterministic GitOps guardrails (automated testing, PR linting, compliance checks) to govern AI-generated changes before merge.',
      'DevOps & CI/CD Standardization: Standardized company-wide CI/CD pipelines on GitHub Actions with automated static analysis, peer-review governance, and container security scans.',
      'Reliability & Scale: Established SLO/SLI reliability metrics and full-stack observability for 99.99% availability across data-intensive workloads while scaling multi-disciplinary engineering teams.',
    ],
  },
  {
    org: 'PropertyMe',
    role: 'Site Reliability Engineering Lead',
    location: 'Sydney, Australia',
    dates: '2023 - 2025',
    detail:
      "Spearheaded SRE governance, cloud modernizations, and AI-driven operational automation for Australia's leading property management SaaS.",
    highlights: [
      'Kubernetes Migration: Led end-to-end migration of long-lived EC2 workloads to AWS EKS using Karpenter for cluster autoscaling.',
      'AI-Driven SRE & Incident Automation: Pioneered custom GPT and agentic AI tooling integrated with Datadog and Prometheus telemetry to automate log analysis, root-cause diagnosis, and change-impact assessments, cutting MTTD and MTTR.',
      'CI/CD & IaC Modernization: Transitioned global teams from Azure DevOps to GitHub Actions (monthly/weekly to daily releases) and built an enterprise IaC framework with Python API bindings, native JSON artifacts, and GitOps for 100% reproducibility.',
      'High-Availability & Observability: Architected a zero-downtime Aurora MySQL 5.7 to 8.0 blue/green migration for petabyte-scale storage, designed transparent HA proxy layers with TLS 1.3 inspection, and overhauled Golden Signals telemetry to cut cloud spend by 25% while raising uptime to 99.99%.',
    ],
  },
  {
    org: 'Publicis Sapient',
    role: 'Director of Technology, Cloud Engineering',
    location: 'London, UK / Sydney, Australia',
    dates: '2022',
    detail:
      'Directed enterprise-scale cloud modernizations, container security platforms, and AI-driven operational proofs-of-concept.',
    highlights: [
      'Enterprise Cloud Modernization: Delivered cloud transformation programs migrating legacy enterprise monoliths to multi-cloud containerized platforms (EKS, OpenShift).',
      'DevSecOps & Compliance: Embedded automated vulnerability scanning, container image signing, and compliance guardrails directly into cloud delivery pipelines.',
      'Architecture Governance: Served as principal technical advisor on cloud security posture, multi-cloud resiliency, and automated disaster recovery for tier-1 financial and commercial accounts.',
    ],
  },
  {
    org: 'AutoGrid Systems',
    role: 'Director of Infrastructure & VP of Operations',
    location: 'London, UK',
    dates: '2019 - 2021',
    detail:
      'Managed global infrastructure, cloud operations, and security compliance for an enterprise energy analytics SaaS provider (acquired by Schneider Electric).',
    highlights: [
      'Kubernetes & Distributed Data: Architected and managed global AWS/Kubernetes environments running custom Kubernetes Operators and high-throughput Kafka ingestion pipelines for real-time utility data.',
      'Cloud Cost Optimization: Directed strategic infrastructure consolidation and compute right-sizing, achieving over $1,000,000 in direct annual cloud cost savings.',
      'SOC 2 & NERC CIP Compliance: Drove complete regulatory compliance for SOC 2 Type II and NERC CIP critical infrastructure protection through automated cloud governance, access controls, and audit logs.',
      'IaC & Autonomous Remediation: Refactored unsupported legacy Linux workloads into containerized services and built Terraform provisioning with autonomous Python/Shell remediation workflows.',
    ],
  },
  {
    org: 'Earlier Career Experience',
    role: 'Senior Technology & Infrastructure Leader',
    location: 'UK, Russia, US (Four Countries)',
    dates: 'Prior',
    detail:
      'Deutsche Bank, British Telecom, UK Government (DfE & BEIS), Man Investments, Trafigura, Secnix Systems, OilSpace, and U.S. Navy. Delivered mission-critical distributed systems across financial services, energy, and defense sectors, spearheading Red Hat OpenShift, Kubernetes, automated IaC, zero-trust compliance, strict data residency, and 99.999% platform uptime.',
  },
];

export const PROJECTS: ProjectEntry[] = [
  {
    id: 'agentic-dev',
    title: 'agentic-dev',
    codeTitle: true,
    statusKey: 'active',
    statusLabel: 'Open Source / Active',
    statusVariant: 'active',
    descriptionHtml:
      'Open-source AI software governance and GitOps framework combining Architecture Decision Records (ADRs), User Journeys, operational Runbooks, Oracle Preflight context-retrieval checks, and execution-guided synthesis to prevent context rot, hallucinations, and coding regressions.',
    links: [
      { label: 'jhcook/agentic-dev', href: 'https://github.com/jhcook/agentic-dev' },
      { label: 'secnix/agentic-dev', href: 'https://github.com/secnix/agentic-dev' },
    ],
    askPrompt: 'What is agentic-dev and why did Justin build it?',
  },
  {
    id: 'project-offshore',
    title: 'Project Offshore',
    statusKey: 'dev',
    statusLabel: 'In Development',
    statusVariant: 'default',
    descriptionHtml:
      'Kubernetes-native SaaS and self-hosted platform exposing <code>agentic-dev</code> workflows via WebSockets, Google Jules, Jira, Notion, and GitHub Actions. Exploring a compiled Rust-core extension with offline mobile mode.',
    stackLabel: 'K8s · WebSockets · Rust-core',
    askPrompt: 'Tell me about Project Offshore and its architecture.',
  },
  {
    id: 'agentic-rag',
    title: 'agentic-rag & agentic-ai',
    codeTitle: true,
    statusKey: 'active',
    statusLabel: 'Open Source / Active',
    statusVariant: 'active',
    descriptionHtml:
      'Practical RAG stack for structured retrieval and agent orchestration (vector stores, REST/MCP servers, multi-agent routing) plus MCP and multi-agent telemetry tooling wired into GitHub Actions, Slack, Axiom, and Datadog for automated PR review, config linting, and root-cause summarization.',
    links: [
      { label: 'jhcook/agentic-rag', href: 'https://github.com/jhcook/agentic-rag' },
      { label: 'jhcook/agentic-ai', href: 'https://github.com/jhcook/agentic-ai' },
    ],
    askPrompt: 'Tell me about Justin’s MCP integrations and Oracle Preflight Pattern.',
  },
  {
    id: 'kubernetes-dev-env',
    title: 'kubernetes-dev-env',
    codeTitle: true,
    statusKey: 'active',
    statusLabel: 'Open Source / Active',
    statusVariant: 'active',
    descriptionHtml:
      'Full-stack, reproducible Kubernetes development environment supporting Minikube and Rancher Desktop with Calico networking, Prometheus/Grafana observability, and local GitOps patterns.',
    links: [{ label: 'jhcook/kubernetes-dev-env', href: 'https://github.com/jhcook/kubernetes-dev-env' }],
    askPrompt: 'Summarize his experience with Kubernetes and AI governance.',
  },
  {
    id: 'image-to-video',
    title: 'image_to_video',
    codeTitle: true,
    statusKey: 'lab',
    statusLabel: 'Lab',
    statusVariant: 'default',
    descriptionHtml:
      'Media-AI pipeline supporting Sora-2, Azure Sora, Google Veo, and RunwayML, automating prompt-to-video workflows with stitching and output controls.',
    links: [{ label: 'jhcook/image_to_video', href: 'https://github.com/jhcook/image_to_video' }],
    askPrompt: 'What is Justin running on his local AI workbench?',
  },
  {
    id: 'readalong',
    title: 'ReadAlong',
    statusKey: 'shipped',
    statusLabel: 'Shipped · Chrome / Firefox / Safari',
    statusVariant: 'shipped',
    descriptionHtml:
      'Privacy-first browser extension (Chrome, Firefox, Edge, and Safari) for immersive reading. Extracts clean webpage text with synchronized word and sentence highlighting, dyslexia font, high-contrast mode, auto-scroll, speed control (0.5x to 2.5x), offline mode, and zero data collection, supporting built-in system voices, Google Cloud TTS, and ElevenLabs.',
    links: [
      {
        label: 'Chrome Web Store ->',
        href: 'https://chromewebstore.google.com/detail/readalong/eogoanglgpnbonphbdcgefjegjbdncmb',
      },
      {
        label: 'Firefox Add-ons ->',
        href: 'https://addons.mozilla.org/en-US/firefox/addon/readalong/',
      },
    ],
    askPrompt: 'Tell me about ReadAlong and what voices it supports.',
  },
  {
    id: 'the-bench',
    title: 'The Bench & Arcade',
    statusKey: 'lab',
    statusLabel: 'Lab',
    statusVariant: 'default',
    descriptionHtml:
      'Local AI orchestration on Apple Silicon (Ollama, MLX, ComfyUI), multithreaded Python video-to-QR binary reassembly (<code>decode.py</code>), home energy automation (Amber Electric / Sungrow), and a 10-game educational and puzzle arcade (Wordle, <code>wsolver.py</code>, Hangman, Sudoku, Math Sprint, World Flags, Word Hive, Memory Match, Typing Test, and 2048).',
    links: [{ label: 'Play on /games ->', href: '/games' }],
    askPrompt: 'What is Justin running on his local AI workbench?',
  },
];
