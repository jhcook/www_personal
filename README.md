# www_personal

Personal website replacing `about.me/jhcook`, built with **Astro** and **Cloudflare Workers**.

## Architecture (Static-First, $0-Cost Target)
- **Pre-rendered Static Edge Pages (`export const prerender = true`):**
  - `/`: Editorial visual home page with full poached `about.me/jhcook` bio, throughline, GitHub projects, blog preview, and off-duty section.
  - `/cv`: Printable Curriculum Vitae (`Print / Save PDF` stylesheet + GitHub CV link).
  - `/blog` & `/blog/[slug]`: Astro Content Collections (`src/content/blog/*.md`) compiled to static HTML at build time.
  - `/games`: Frontend shell for modernized GitHub games.
- **On-Demand Cloudflare Workers (`export const prerender = false`):**
  - `/api/chat`: Virtual Justin with server-side pre-flight topic gate + Cloudflare Workers AI (`@cf/meta/llama-3.1-8b-instruct`) + deterministic fallback.
  - `/api/games/wordle` & `/api/games/hangman`: Stateless Worker game engines using deterministic seeding and zero KV/D1 database writes.

## Git LFS for Static Media
Binary media assets (`public/images/*.jpg`, PDFs, etc.) are tracked via Git LFS in `.gitattributes`. Before your first commit:
```bash
git lfs install
git status
```
In Cloudflare Workers Builds, enable **Git LFS** in your project build settings so images are fetched during `npm run build`.

## Local Development
```bash
npm install
npm run dev
```

To test on the local Cloudflare Workers runtime:
```bash
npm run preview
```

## Deploy via Cloudflare Git Integration
1. Push to `https://github.com/jhcook/www_personal`.
2. In Cloudflare Dashboard -> **Workers & Pages -> Create -> Continue with GitHub** -> select `jhcook/www_personal`.
3. Build command: `npm run build` · Deploy command: `npx wrangler deploy`.
4. Under the Worker's **Settings -> Domains & Routes**, attach whichever Custom Domain(s) you want to serve.
