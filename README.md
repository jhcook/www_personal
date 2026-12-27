# www_personal

Personal website, blog, arcade, and multi-owner CMS built with **Astro**, **Cloudflare Workers**, and **Cloudflare D1**.

## Quickstart

Get the full site, OIDC sign-in, D1 database, and `/admin` studio running in five steps:

### 1. Install dependencies & Git LFS
```bash
git lfs install
npm install
```

### 2. Create & migrate the D1 database
Create the database (skip if `www-personal-db` already exists in your Cloudflare account) and ensure its `database_id` is set under the `DB` binding in `wrangler.jsonc`:
```bash
npx wrangler d1 create www-personal-db
```

Apply all three migrations locally and remotely:
```bash
# Local development database
npx wrangler d1 execute www-personal-db --local --file=./migrations/0001_init.sql
npx wrangler d1 execute www-personal-db --local --file=./migrations/0002_cms.sql
npx wrangler d1 execute www-personal-db --local --file=./migrations/0003_ghostwire.sql

# Production Cloudflare D1 database
npx wrangler d1 execute www-personal-db --remote --file=./migrations/0001_init.sql
npx wrangler d1 execute www-personal-db --remote --file=./migrations/0002_cms.sql
npx wrangler d1 execute www-personal-db --remote --file=./migrations/0003_ghostwire.sql
```

### 3. Configure secrets (`.dev.vars` locally, `wrangler secret put` in production)
Generate a strong session signing secret:
```bash
openssl rand -base64 32
```

Create a gitignored `.dev.vars` file in the repo root for local testing:
```dotenv
# Core Auth & Admin Bootstrap (required)
SESSION_SECRET=replace-with-random-32-byte-secret
ADMIN_EMAILS=you@example.com

# Break-Glass Manual Admin Login (optional, for OAuth outages)
# Generate hash with: npm run hash-password
BREAK_GLASS_USERNAME=admin
BREAK_GLASS_PASSWORD_HASH=

# Enable whichever OIDC / OAuth 2.0 providers you want (unconfigured providers are hidden automatically)
# Free providers:
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
LINKEDIN_CLIENT_ID=
LINKEDIN_CLIENT_SECRET=
DISCORD_CLIENT_ID=
DISCORD_CLIENT_SECRET=
FACEBOOK_CLIENT_ID=
FACEBOOK_CLIENT_SECRET=
# Optional paid/enterprise providers:
MICROSOFT_CLIENT_ID=
MICROSOFT_CLIENT_SECRET=
APPLE_CLIENT_ID=
APPLE_TEAM_ID=
APPLE_KEY_ID=
APPLE_PRIVATE_KEY=

# Email Magic Links (auto-enabled when RESEND_API_KEY + SESSION_SECRET + DB are set), Contact relay & Turnstile
TURNSTILE_SITE_KEY=
TURNSTILE_SECRET_KEY=
RESEND_API_KEY=
CONTACT_TO_EMAIL=
CONTACT_FROM_EMAIL=
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_TO_NUMBER=
CONTACT_WEBHOOK_URL=

# Ghostwire Studio LLM Overrides (optional; falls back to Cloudflare Workers AI automatically)
OMLX_URL=
OMLX_MODEL=
OMLX_API_KEY=
GEMINI_API_KEY=
GEMINI_MODEL=
```

Push all secrets from `.dev.vars` to Cloudflare Workers in one command (note that `npx wrangler deploy` never uploads `.dev.vars`; it is only read locally):
```bash
npx wrangler secret bulk .dev.vars
```

Or set individual secrets one by one:
```bash
npx wrangler secret put SESSION_SECRET
npx wrangler secret put ADMIN_EMAILS
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
```

You can verify which auth methods are active in production at any time (no secret values are exposed):
```bash
curl -sS https://<your-domain>/api/auth/me
```

### 4. Run locally
```bash
npm run dev
# Or test directly on the local Cloudflare Workers runtime:
npm run preview
```

### 5. Build, deploy, and open `/admin`
```bash
npm run check && npm run build && npx wrangler deploy
```
Visit `https://<your-domain>/admin`, sign in with an email listed in `ADMIN_EMAILS`, and you are automatically promoted to `admin`.

---

## OIDC / OAuth 2.0 Provider Setup

Sign-in is required to comment on blog posts, submit game feedback, chat with Virtual Justin, send contact messages, or access `/admin`. Reading pages, blog posts, and playing arcade games remains public.

Only providers whose secrets are configured (alongside `SESSION_SECRET`) appear as buttons in the Sign-In modal. Unconfigured providers stay hidden automatically. Configure the redirect URI for each provider using your domain (and `http://localhost:4321` for local dev if desired):

| Provider | Cost | Callback / Redirect URI | Required Secrets |
| --- | --- | --- | --- |
| **Google** | Free | `https://<your-domain>/api/auth/callback/google` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| **GitHub** | Free | `https://<your-domain>/api/auth/callback/github` | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` |
| **LinkedIn** | Free | `https://<your-domain>/api/auth/callback/linkedin` | `LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET` |
| **Discord** | Free | `https://<your-domain>/api/auth/callback/discord` | `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` |
| **Facebook** | Free | `https://<your-domain>/api/auth/callback/facebook` | `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET` |
| **Email Magic Links** | Free (uses Resend) | Built-in (`/api/auth/magic-link`) | `RESEND_API_KEY` (plus optional `CONTACT_FROM_EMAIL`) |
| **Microsoft** | Optional | `https://<your-domain>/api/auth/callback/microsoft` | `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET` |
| **Apple** | Optional ($99/yr) | `https://<your-domain>/api/auth/callback/apple` | `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` |

### Step-by-Step Provider Configuration

After adding any provider's keys to `.dev.vars`, upload them to Cloudflare Workers with `npx wrangler secret bulk .dev.vars` (no redeploy required).

#### Google (Free)
1. Open Google Cloud Console -> **APIs & Services -> OAuth consent screen** and configure your app (External, Testing or Production).
2. Open **Credentials -> Create Credentials -> OAuth client ID** -> choose **Web application**.
3. Under **Authorized redirect URIs**, add `https://<your-domain>/api/auth/callback/google`.
4. Copy **Client ID** and **Client Secret** into `.dev.vars` as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

#### GitHub (Free)
1. Open GitHub -> **Settings -> Developer settings -> OAuth Apps -> New OAuth App**.
2. Set **Homepage URL** to `https://<your-domain>`.
3. Set **Authorization callback URL** to `https://<your-domain>/api/auth/callback/github`.
4. Click **Register application**, then click **Generate a new client secret**.
5. Add `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` to `.dev.vars`.

#### LinkedIn (Free)
1. Open the LinkedIn Developer Portal (`developer.linkedin.com`) -> **Create app** (LinkedIn requires associating the app with a LinkedIn Page; you can create a lightweight personal brand page during setup).
2. Open the app -> **Products** tab -> click **Request access** on **Sign In with LinkedIn using OpenID Connect** (approved automatically).
3. Open the **Auth** tab -> under **OAuth 2.0 settings**, add Authorized redirect URL `https://<your-domain>/api/auth/callback/linkedin`.
4. Copy **Client ID** and **Primary Client Secret** into `.dev.vars` as `LINKEDIN_CLIENT_ID` and `LINKEDIN_CLIENT_SECRET`.

#### Discord (Free)
1. Open the Discord Developer Portal (`discord.com/developers/applications`) -> **New Application**.
2. Open **OAuth2** in the left sidebar -> under **Redirects**, add `https://<your-domain>/api/auth/callback/discord` and save.
3. Copy **Client ID** and click **Reset Secret** to copy **Client Secret** into `.dev.vars` as `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET`.

#### Facebook (Free)
1. Open Meta for Developers (`developers.facebook.com`) -> **My Apps -> Create App** -> choose **Authenticate and request data from users with Facebook Login** (or **Consumer -> Facebook Login**).
2. Under **Facebook Login -> Settings** (or **Use cases -> Authentication and account creation**), add `https://<your-domain>/api/auth/callback/facebook` to **Valid OAuth Redirect URIs** and confirm `email` and `public_profile` permissions are enabled.
3. Under **App settings -> Basic**, copy **App ID** and **App Secret** into `.dev.vars` as `FACEBOOK_CLIENT_ID` and `FACEBOOK_CLIENT_SECRET`.
4. To allow public visitors to sign in, add a Privacy Policy URL (you can create a `/privacy` page inside `/admin` -> **Pages**) and switch the app from **Development** to **Live** mode.

#### Email Magic Links (Free via Resend)
1. Automatically enabled whenever `RESEND_API_KEY`, `SESSION_SECRET`, and the D1 `DB` binding are configured (no extra callback URL needed).
2. Optionally set `CONTACT_FROM_EMAIL` to a verified sender on your domain (defaults to Resend's onboarding sender).
3. Sends a single-use, 15-minute sign-in link (SHA-256 hashed in the `magic_links` D1 table, protected by Cloudflare Turnstile and 15-minute IP rate limiting) so visitors without an OAuth account can still sign in.

#### Optional Enterprise / Paid Providers (Microsoft & Apple)
- **Microsoft:** Microsoft Entra ID -> **App registrations -> New registration** -> Supported account types: *"Accounts in any organizational directory and personal Microsoft accounts"* -> Web redirect URI `https://<your-domain>/api/auth/callback/microsoft` -> create a Client Secret under **Certificates & secrets** and set `MICROSOFT_CLIENT_ID` and `MICROSOFT_CLIENT_SECRET`.
- **Apple:** Apple Developer Portal -> **Certificates, Identifiers & Profiles** -> create a Services ID (`APPLE_CLIENT_ID`) with Sign in with Apple enabled, configure your domain and Return URL `https://<your-domain>/api/auth/callback/apple`, and create a Sign in with Apple key (download the `.p8` file for `APPLE_PRIVATE_KEY`; newlines can be stored as literal `\n`). Set `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, and `APPLE_PRIVATE_KEY`.

---

## Break-Glass Manual Admin Login (OAuth Fallback)

Break-glass login gives you direct `/admin` access if an OAuth provider is unavailable or misconfigured.

### Setup
1. Ensure `SESSION_SECRET` is set and both D1 migrations (`0001_init.sql` and `0002_cms.sql`) have been applied.
2. Generate a salted PBKDF2-SHA256 hash (100,000 iterations; never store a plaintext password):
   ```bash
   npm run hash-password
   ```
3. Add `BREAK_GLASS_USERNAME` (defaults to `admin` if omitted) and the generated `BREAK_GLASS_PASSWORD_HASH` to `.dev.vars`, then push secrets to Cloudflare Workers:
   ```bash
   npx wrangler secret bulk .dev.vars
   # Or push only the break-glass secrets individually:
   npx wrangler secret put BREAK_GLASS_USERNAME
   npx wrangler secret put BREAK_GLASS_PASSWORD_HASH
   ```
4. Verify `"breakGlassEnabled": true` in `curl -sS https://<your-domain>/api/auth/me`.
5. Click **Sign In** on the site and expand **Break-Glass Admin Login**.

### Rotating or Disabling Break-Glass
- **Rotate password:** Re-run `npm run hash-password`, update `BREAK_GLASS_PASSWORD_HASH`, and re-upload secrets.
- **Disable completely:** Delete the secret from Cloudflare Workers (`npx wrangler secret delete BREAK_GLASS_PASSWORD_HASH`). The Break-Glass section disappears from the Sign-In modal automatically whenever `BREAK_GLASS_PASSWORD_HASH` is unset.

### Security Controls
- Uses constant-time PBKDF2-SHA256 verification (100,000 iterations) in Web Crypto.
- Enforces Cloudflare Turnstile whenever `TURNSTILE_SECRET_KEY` is configured.
- Locks out an IP address for 15 minutes after 5 failed attempts (tracked in the `login_attempts` D1 table).
- Logs every failed and successful attempt to the `/admin` **Audit Log**.

---

## Roles, Moderation & Page Owners

All sessions use HMAC-SHA256 signed `HttpOnly` cookies (`SESSION_SECRET`) paired with live Cloudflare D1 lookups so bans and role changes take effect immediately.

| Role | Capabilities |
| --- | --- |
| **user** (default) | Comment on blog posts and pages, submit game feedback, use Virtual Justin chat, send contact messages, delete own comments. |
| **moderator** | Everything in `user`, plus delete inappropriate comments/feedback and ban/unban standard `user` accounts in `/admin`. |
| **publisher** | Everything in `user`, plus publish/edit/draft/delete blog posts, blog topics (such as `Current Events`), custom sandboxed arcade games, pictures, and custom pages. |
| **Page Owner** (per-page) | Any signed-in user assigned as `owner_id` on a page (for example `/kids/jake`) automatically gains scoped `/admin` access to edit their page, create child pages under it, upload pictures, and publish blog posts attached to their page. |
| **admin** | Full control over everything: Home, CV, Contact, Theme & Layout, all pages and owner assignments, pictures, posts, topics, games, moderation, role promotion/demotion, bans, and the Audit Log. |

You can bootstrap admins via `ADMIN_EMAILS` (comma-separated) or `ADMIN_USER_IDS` (comma-separated, e.g. `google:12345,github:67890`).

---

## Admin & Site Studio (`/admin`) Guide

Once signed in with an eligible role or page ownership, open `/admin`:

1. **Pages:** Create top-level or nested pages (such as `kids` and `kids/jake`).
   - Selecting a **Parent Page** automatically nests the URL (`/kids/jake`), displays breadcrumb navigation, lists child pages automatically on the parent page, and builds a `Kids > Jake` dropdown menu in the top navigation bar when "Show in site navigation menu" is enabled.
   - Admins can assign any signed-in user as the **Page Owner**.
   - Supports Markdown body content (including `![alt](url)` images), photo galleries (`URL | Caption`), cover images, and optional comments.
2. **Pictures:** Upload JPG, PNG, WebP, or GIF images (up to 2 MB) stored in D1 and served from `/api/media/[id]`. Copy the URL, copy ready-to-paste Markdown, or set an uploaded image as the site favicon with one click.
3. **Blog Posts & Topics:** Publish Markdown articles to `/blog`, manage filter topics (including built-in `Field Notes & Essays`, `Current Events`, and `Random Technical Confrontations`), and optionally attach posts to a custom page (so they appear on `/kids/jake` as well as `/blog`).
4. **Games:** Publish self-contained HTML/CSS/JS arcade games to `/games/[slug]` with a built-in starter template. Publisher games execute inside sandboxed iframes.
5. **Home / CV / Contact (Admin only):** Edit the Home hero/bio/off-duty copy, full CV (summary, capabilities, certifications, education, military service, and experience JSON), and Contact page copy, external links, and Email/WhatsApp toggles, with 1-click reset to code defaults.
6. **Theme & Layout (Admin only):** Customize brand name, default dark/light mode, favicon, 4 hex color tokens (plus quick presets), Google Font pairings (body, heading, monospace), container width, corner radius, navbar alignment, footer text, and Home page section visibility toggles.
7. **Comments, Feedback, Users & Audit Log:** Moderate discussions, promote/demote roles, ban/unban accounts with reasons, and review the full Audit Log of staff actions.
8. **Ghostwire Studio (`/admin/ghostwire`, Publisher/Admin only):** Voice-first editorial workflow bolted into `/admin`. Runs live web-validated research (via oMLX `/v1/web/search` or Gemini Search), conducts On The Record voice or text interviews, fact-checks transcripts on Copy Desk with an optional `## Sources & Further Reading` footer (opt-out supported), generates theme-aligned cover artwork via Workers AI (`@cf/black-forest-labs/flux-1-schnell`) saved directly to `/api/media/[id]`, and publishes directly to `/blog/[slug]`.

---

## Security Model

- **Zero raw CSS, HTML, or script injection:** Theme and layout settings are validated server-side (`src/lib/cms.ts`) against strict allowlists: `#RRGGBB` regex for colors, enumerated keys for fonts/widths/radii/nav styles, and local-only paths (`/favicon.svg`, `/images/...`, `/api/media/...`) for favicons.
- **Safe image uploads:** `/api/media` permits only `image/jpeg`, `image/png`, `image/webp`, and `image/gif` (blocking SVG to prevent embedded script XSS) and serves images with `X-Content-Type-Options: nosniff`.
- **Safe Markdown & sandboxed games:** Markdown rendering escapes raw HTML and validates link/image protocols; publisher arcade games run inside sandboxed iframes.
- **No ads, no trackers:** Zero third-party analytics or ad scripts.

---

## Architecture Overview

- **Hybrid Static + On-Demand Cloudflare Workers:**
  - Built-in client-side arcade games (`Wordle`, `Wordle Solver`, `Hangman`, `Sudoku`, `Math Sprint`, `World Quiz`, `Word Hive`, `Memory Match`, `Typing Test`, `2048`) are pre-rendered statically (`export const prerender = true`).
  - Dynamic pages (`/`, `/cv`, `/contact`, `/blog`, `/blog/[slug]`, `/games`, `/games/[slug]`, `/[...slug]`, `/admin`, `/admin/ghostwire`) and APIs (`/api/auth/*`, `/api/admin/*`, `/api/admin/ghostwire/*`, `/api/media/*`, `/api/comments`, `/api/feedback`, `/api/chat`, `/api/contact`, `/api/nav`) run on Cloudflare Workers backed by Cloudflare D1 (`DB`) and Workers AI (`AI`).
- **Git LFS for Static Media:** Binary media under `public/images/` is tracked via Git LFS in `.gitattributes`. In Cloudflare Workers Builds, enable **Git LFS** in project build settings so static images are fetched during `npm run build`.

## Deploy via Cloudflare Git Integration

1. Push to your GitHub repository.
2. In Cloudflare Dashboard -> **Workers & Pages -> Create -> Continue with GitHub** -> select `www_personal`.
3. Build command: `npm run build` · Deploy command: `npx wrangler deploy`.
4. Enable **Git LFS** in build settings, confirm the D1 `DB` binding points to `www-personal-db`, add your Worker secrets, and attach your Custom Domain(s) under **Settings -> Domains & Routes**.
