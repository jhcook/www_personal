// CMS helpers for editable core pages (Home, CV, Contact, Appearance), hierarchical custom pages
// with owners, dynamic navigation trees, and D1-backed media uploads.
// All theme/appearance values are strictly allowlisted and sanitized to prevent CSS/XSS injection.

import { PROFILE, TRACK_RECORD, type TrackRecordEntry } from '../data/profile';
import type { AuthUser } from './auth';

export interface HomeConfig {
  heroBadge: string;
  coordsLabel: string;
  heroImage: string;
  avatarPath: string;
  name: string;
  location: string;
  tagline: string;
  headline: string;
  aboutMeParagraphs: string[];
  offDutyParagraphs: string[];
  offDutySub: string;
}

export interface CvConfig {
  name: string;
  tagline: string;
  location: string;
  avatarPath: string;
  cvSummary: string;
  capabilities: string[];
  experience: TrackRecordEntry[];
  educationDegree: string;
  educationInstitution: string;
  educationHonors: string;
  certifications: string[];
  militaryBranch: string;
  militaryRole: string;
  militaryLocation: string;
  militaryDetail: string;
}

export interface ContactLinkItem {
  label: string;
  href: string;
}

export interface ContactConfig {
  heading: string;
  subLabel: string;
  introHeading: string;
  introText: string;
  elsewhereHeading: string;
  elsewhereText: string;
  enableEmail: boolean;
  enableWhatsApp: boolean;
  links: ContactLinkItem[];
}

export type FontBodyPreset = 'inter' | 'plus-jakarta' | 'ibm-plex' | 'source-serif' | 'merriweather' | 'system';
export type FontHeadingPreset = 'same' | 'space-grotesk' | 'fraunces' | 'playfair' | 'jetbrains-mono';
export type FontMonoPreset = 'jetbrains-mono' | 'fira-code' | 'ibm-plex-mono' | 'system-mono';
export type LayoutWidthPreset = 'narrow' | 'standard' | 'wide';
export type RadiusPreset = 'sharp' | 'balanced' | 'rounded';
export type NavStylePreset = 'center' | 'left' | 'spread';

export interface AppearanceConfig {
  brandName: string;
  defaultTheme: 'dark' | 'light';
  faviconUrl: string;
  accentColor: string;
  warmAccentColor: string;
  darkBgColor: string;
  lightBgColor: string;
  bodyFont: FontBodyPreset;
  headingFont: FontHeadingPreset;
  monoFont: FontMonoPreset;
  layoutWidth: LayoutWidthPreset;
  radiusStyle: RadiusPreset;
  navStyle: NavStylePreset;
  footerLeft: string;
  footerRight: string;
  showHomeHighlights: boolean;
  showHomeThroughline: boolean;
  showHomeProjects: boolean;
  showHomeBlog: boolean;
  showHomeOffDuty: boolean;
}

export interface GalleryItem {
  url: string;
  caption: string;
}

export interface PageRecord {
  slug: string;
  parent_slug: string | null;
  title: string;
  description: string;
  nav_label: string | null;
  show_in_nav: number;
  nav_order: number;
  cover_image: string | null;
  body_md: string;
  gallery_json: string;
  owner_id: string | null;
  owner_name: string | null;
  allow_comments: number;
  status: 'draft' | 'published';
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface MediaSummary {
  id: string;
  filename: string;
  content_type: string;
  size_bytes: number;
  caption: string | null;
  page_slug: string | null;
  uploaded_by: string;
  uploaded_by_name: string;
  created_at: string;
}

export interface MediaRecord extends MediaSummary {
  data_base64: string;
}

export interface NavPageNode {
  slug: string;
  label: string;
  nav_order: number;
  children: Array<{ slug: string; label: string; nav_order: number }>;
}

const RESERVED_ROOT_SLUGS = new Set([
  'api',
  'admin',
  'blog',
  'games',
  'cv',
  'contact',
  '_astro',
  'images',
  'favicon.svg',
]);

export const FONT_BODY_MAP: Record<FontBodyPreset, { family: string; gf?: string }> = {
  inter: { family: "'Inter', system-ui, -apple-system, sans-serif", gf: 'Inter:wght@400;500;600;700' },
  'plus-jakarta': {
    family: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    gf: 'Plus+Jakarta+Sans:wght@400;500;600;700',
  },
  'ibm-plex': {
    family: "'IBM Plex Sans', system-ui, -apple-system, sans-serif",
    gf: 'IBM+Plex+Sans:wght@400;500;600;700',
  },
  'source-serif': {
    family: "'Source Serif 4', Georgia, serif",
    gf: 'Source+Serif+4:wght@400;600;700',
  },
  merriweather: {
    family: "'Merriweather', Georgia, serif",
    gf: 'Merriweather:wght@400;700',
  },
  system: { family: "system-ui, -apple-system, 'Segoe UI', sans-serif" },
};

export const FONT_HEADING_MAP: Record<FontHeadingPreset, { family: string | null; gf?: string }> = {
  same: { family: null },
  'space-grotesk': {
    family: "'Space Grotesk', system-ui, sans-serif",
    gf: 'Space+Grotesk:wght@500;600;700',
  },
  fraunces: {
    family: "'Fraunces', Georgia, serif",
    gf: 'Fraunces:wght@600;700',
  },
  playfair: {
    family: "'Playfair Display', Georgia, serif",
    gf: 'Playfair+Display:wght@600;700',
  },
  'jetbrains-mono': {
    family: "'JetBrains Mono', ui-monospace, monospace",
    gf: 'JetBrains+Mono:wght@500;600;700',
  },
};

export const FONT_MONO_MAP: Record<FontMonoPreset, { family: string; gf?: string }> = {
  'jetbrains-mono': {
    family: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
    gf: 'JetBrains+Mono:wght@400;500;600',
  },
  'fira-code': {
    family: "'Fira Code', ui-monospace, SFMono-Regular, monospace",
    gf: 'Fira+Code:wght@400;500;600',
  },
  'ibm-plex-mono': {
    family: "'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace",
    gf: 'IBM+Plex+Mono:wght@400;500;600',
  },
  'system-mono': { family: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" },
};

export const DEFAULT_APPEARANCE_CONFIG: AppearanceConfig = {
  brandName: 'justin cook',
  defaultTheme: 'dark',
  faviconUrl: '/favicon.svg',
  accentColor: '#38bdf8',
  warmAccentColor: '#facc15',
  darkBgColor: '#090d16',
  lightBgColor: '#f8fafc',
  bodyFont: 'inter',
  headingFont: 'same',
  monoFont: 'jetbrains-mono',
  layoutWidth: 'standard',
  radiusStyle: 'balanced',
  navStyle: 'center',
  footerLeft: 'JUSTIN COOK · SYDNEY, NSW',
  footerRight: 'NO ADS · NO TRACKERS',
  showHomeHighlights: true,
  showHomeThroughline: true,
  showHomeProjects: true,
  showHomeBlog: true,
  showHomeOffDuty: true,
};

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function safeHex(val: unknown, fallback: string): string {
  return typeof val === 'string' && HEX_COLOR_RE.test(val.trim()) ? val.trim().toLowerCase() : fallback;
}

function safeFavicon(val: unknown): string {
  if (typeof val !== 'string') return DEFAULT_APPEARANCE_CONFIG.faviconUrl;
  const trimmed = val.trim();
  if (
    trimmed === '/favicon.svg' ||
    trimmed.startsWith('/api/media/') ||
    trimmed.startsWith('/images/')
  ) {
    return trimmed.slice(0, 200);
  }
  return DEFAULT_APPEARANCE_CONFIG.faviconUrl;
}

export function sanitizeAppearanceConfig(input: Record<string, unknown>): AppearanceConfig {
  const bodyFont =
    typeof input.bodyFont === 'string' && input.bodyFont in FONT_BODY_MAP
      ? (input.bodyFont as FontBodyPreset)
      : DEFAULT_APPEARANCE_CONFIG.bodyFont;
  const headingFont =
    typeof input.headingFont === 'string' && input.headingFont in FONT_HEADING_MAP
      ? (input.headingFont as FontHeadingPreset)
      : DEFAULT_APPEARANCE_CONFIG.headingFont;
  const monoFont =
    typeof input.monoFont === 'string' && input.monoFont in FONT_MONO_MAP
      ? (input.monoFont as FontMonoPreset)
      : DEFAULT_APPEARANCE_CONFIG.monoFont;
  const layoutWidth: LayoutWidthPreset =
    input.layoutWidth === 'narrow' || input.layoutWidth === 'wide' ? input.layoutWidth : 'standard';
  const radiusStyle: RadiusPreset =
    input.radiusStyle === 'sharp' || input.radiusStyle === 'rounded' ? input.radiusStyle : 'balanced';
  const navStyle: NavStylePreset =
    input.navStyle === 'left' || input.navStyle === 'spread' ? input.navStyle : 'center';

  return {
    brandName:
      typeof input.brandName === 'string' && input.brandName.trim()
        ? input.brandName.trim().slice(0, 48)
        : DEFAULT_APPEARANCE_CONFIG.brandName,
    defaultTheme: input.defaultTheme === 'light' ? 'light' : 'dark',
    faviconUrl: safeFavicon(input.faviconUrl),
    accentColor: safeHex(input.accentColor, DEFAULT_APPEARANCE_CONFIG.accentColor),
    warmAccentColor: safeHex(input.warmAccentColor, DEFAULT_APPEARANCE_CONFIG.warmAccentColor),
    darkBgColor: safeHex(input.darkBgColor, DEFAULT_APPEARANCE_CONFIG.darkBgColor),
    lightBgColor: safeHex(input.lightBgColor, DEFAULT_APPEARANCE_CONFIG.lightBgColor),
    bodyFont,
    headingFont,
    monoFont,
    layoutWidth,
    radiusStyle,
    navStyle,
    footerLeft:
      typeof input.footerLeft === 'string' && input.footerLeft.trim()
        ? input.footerLeft.trim().slice(0, 80)
        : DEFAULT_APPEARANCE_CONFIG.footerLeft,
    footerRight:
      typeof input.footerRight === 'string' && input.footerRight.trim()
        ? input.footerRight.trim().slice(0, 80)
        : DEFAULT_APPEARANCE_CONFIG.footerRight,
    showHomeHighlights: input.showHomeHighlights !== false,
    showHomeThroughline: input.showHomeThroughline !== false,
    showHomeProjects: input.showHomeProjects !== false,
    showHomeBlog: input.showHomeBlog !== false,
    showHomeOffDuty: input.showHomeOffDuty !== false,
  };
}

export function buildGoogleFontsUrl(cfg: AppearanceConfig): string | null {
  const families = new Set<string>();
  const body = FONT_BODY_MAP[cfg.bodyFont];
  const head = FONT_HEADING_MAP[cfg.headingFont];
  const mono = FONT_MONO_MAP[cfg.monoFont];
  if (body?.gf) families.add(body.gf);
  if (head?.gf) families.add(head.gf);
  if (mono?.gf) families.add(mono.gf);
  if (families.size === 0) return null;
  const query = Array.from(families)
    .map((f) => `family=${f}`)
    .join('&');
  return `https://fonts.googleapis.com/css2?${query}&display=swap`;
}

export function buildAppearanceCss(cfg: AppearanceConfig): string {
  const maxW = cfg.layoutWidth === 'narrow' ? '940px' : cfg.layoutWidth === 'wide' ? '1340px' : '1140px';
  const rSm = cfg.radiusStyle === 'sharp' ? '3px' : cfg.radiusStyle === 'rounded' ? '12px' : '6px';
  const rMd = cfg.radiusStyle === 'sharp' ? '5px' : cfg.radiusStyle === 'rounded' ? '18px' : '10px';
  const rLg = cfg.radiusStyle === 'sharp' ? '8px' : cfg.radiusStyle === 'rounded' ? '24px' : '16px';
  const bodyFam = FONT_BODY_MAP[cfg.bodyFont].family;
  const headFam = FONT_HEADING_MAP[cfg.headingFont].family || bodyFam;
  const monoFam = FONT_MONO_MAP[cfg.monoFont].family;

  const navRule =
    cfg.navStyle === 'left'
      ? '.topbar-inner { justify-content: flex-start; gap: 24px; } .nav-actions { margin-left: auto; }'
      : cfg.navStyle === 'spread'
        ? '.topbar-inner { justify-content: space-between; } .nav-links { margin-left: auto; margin-right: 16px; }'
        : '';

  return [
    `:root { --accent: ${cfg.accentColor}; --accent-warm: ${cfg.warmAccentColor}; --font-sans: ${bodyFam}; --font-mono: ${monoFam}; --radius-sm: ${rSm}; --radius-md: ${rMd}; --radius-lg: ${rLg}; }`,
    `html[data-theme="dark"] { --bg-base: ${cfg.darkBgColor}; }`,
    `html[data-theme="light"], html.theme-light { --bg-base: ${cfg.lightBgColor}; }`,
    `.container { max-width: ${maxW}; }`,
    `h1, h2, h3, .blog-card-title { font-family: ${headFam}; }`,
    navRule,
  ]
    .filter(Boolean)
    .join('\n');
}

export const DEFAULT_HOME_CONFIG: HomeConfig = {
  heroBadge: 'AI & DISTRIBUTED SYSTEMS',
  coordsLabel: PROFILE.coordsLabel,
  heroImage: '/images/hero-coast.jpg',
  avatarPath: PROFILE.avatarPath,
  name: PROFILE.name,
  location: PROFILE.location,
  tagline: PROFILE.tagline,
  headline: PROFILE.headline,
  aboutMeParagraphs: [...PROFILE.aboutMeParagraphs],
  offDutyParagraphs: [
    'I grew up on the plains of North Texas, where people from the Greatest Generation had a profound impact on my formative years, instilling quiet self-reliance, practical craftsmanship, and accountability that still shape how I show up as a person and an engineer today.',
    'These days I am based in Sydney, NSW with my dog Molly (an F1b blue merle Cavoodle), my picture-perfect blue point Ragdoll cat Monty, and twin daughters. Off the keyboard, I split time between a LandCruiser Prado (LC250) and a Mercedes-Benz E220 CDI (W212), fueled by long black coffee, 90s grunge, and espionage or true-crime documentaries.',
  ],
  offDutySub: 'NORTH TEXAS TO SYDNEY, NSW',
};

export const DEFAULT_CV_CONFIG: CvConfig = {
  name: PROFILE.name,
  tagline: PROFILE.tagline,
  location: PROFILE.location,
  avatarPath: PROFILE.avatarPath,
  cvSummary: PROFILE.cvSummary,
  capabilities: [...PROFILE.capabilities],
  experience: TRACK_RECORD.map((t) => ({
    ...t,
    highlights: t.highlights ? [...t.highlights] : [],
  })),
  educationDegree: PROFILE.education.degree,
  educationInstitution: PROFILE.education.institution,
  educationHonors: PROFILE.education.honors,
  certifications: [...PROFILE.certifications],
  militaryBranch: PROFILE.military.branch,
  militaryRole: PROFILE.military.role,
  militaryLocation: 'USS Alaska · Groton, CT',
  militaryDetail: PROFILE.military.detail,
};

export const DEFAULT_CONTACT_CONFIG: ContactConfig = {
  heading: 'Get in Touch',
  subLabel: 'SYDNEY, NSW · AEST/AEDT',
  introHeading: 'Drop Me a Note',
  introText:
    'Send a message to my inbox or straight to WhatsApp. Sign in first so I know you are human and can reply directly.',
  elsewhereHeading: 'Other Ways to Connect',
  elsewhereText:
    'Based in Sydney, NSW. Always happy to chat about engineering leadership, AI architecture, or open source.',
  enableEmail: true,
  enableWhatsApp: true,
  links: [
    { label: 'LinkedIn', href: PROFILE.links.linkedin },
    { label: 'GitHub @jhcook', href: PROFILE.links.githubPersonal },
    { label: 'GitHub @secnix', href: PROFILE.links.githubSecnix },
    { label: 'Printable CV', href: '/cv' },
  ],
};

export function normalizePagePath(raw: string): string {
  const segments = raw
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, '')
    .split('/')
    .map((seg) =>
      seg
        .replace(/&/g, 'and')
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '')
    )
    .filter(Boolean)
    .slice(0, 4);
  return segments.join('/').slice(0, 140);
}

export function isReservedPagePath(slug: string): boolean {
  const first = slug.split('/')[0] || '';
  return !first || RESERVED_ROOT_SLUGS.has(first);
}

export function deriveParentSlug(slug: string): string | null {
  const idx = slug.lastIndexOf('/');
  return idx === -1 ? null : slug.slice(0, idx);
}

export function parseGallery(raw: string | null | undefined): GalleryItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x.url === 'string' && x.url.trim())
      .map((x) => ({
        url: String(x.url).trim(),
        caption: typeof x.caption === 'string' ? x.caption.trim().slice(0, 200) : '',
      }))
      .slice(0, 40);
  } catch {
    return [];
  }
}

async function readSiteConfig<T>(db: D1Database | undefined, key: string, fallback: T): Promise<T> {
  if (!db) return fallback;
  try {
    const row = await db
      .prepare('SELECT value_json FROM site_config WHERE key = ?')
      .bind(key)
      .first<{ value_json: string }>();
    if (!row || !row.value_json) return fallback;
    const parsed = JSON.parse(row.value_json);
    if (!parsed || typeof parsed !== 'object') return fallback;
    return { ...fallback, ...parsed };
  } catch {
    return fallback;
  }
}

export async function getHomeConfig(db: D1Database | undefined): Promise<HomeConfig> {
  return readSiteConfig(db, 'home', DEFAULT_HOME_CONFIG);
}

export async function getCvConfig(db: D1Database | undefined): Promise<CvConfig> {
  return readSiteConfig(db, 'cv', DEFAULT_CV_CONFIG);
}

export async function getContactConfig(db: D1Database | undefined): Promise<ContactConfig> {
  return readSiteConfig(db, 'contact', DEFAULT_CONTACT_CONFIG);
}

export async function getAppearanceConfig(db: D1Database | undefined): Promise<AppearanceConfig> {
  const raw = await readSiteConfig<Record<string, unknown>>(
    db,
    'appearance',
    DEFAULT_APPEARANCE_CONFIG as unknown as Record<string, unknown>
  );
  return sanitizeAppearanceConfig(raw);
}

export async function saveSiteConfig(
  db: D1Database,
  key: 'home' | 'cv' | 'contact' | 'appearance',
  value: unknown,
  actorId: string
): Promise<void> {
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO site_config (key, value_json, updated_by, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         value_json = excluded.value_json,
         updated_by = excluded.updated_by,
         updated_at = excluded.updated_at`
    )
    .bind(key, JSON.stringify(value), actorId, now)
    .run();
}

export async function resetSiteConfig(
  db: D1Database,
  key: 'home' | 'cv' | 'contact' | 'appearance'
): Promise<void> {
  await db.prepare('DELETE FROM site_config WHERE key = ?').bind(key).run();
}

export async function listAllPages(db: D1Database | undefined): Promise<PageRecord[]> {
  if (!db) return [];
  try {
    const res = await db
      .prepare('SELECT * FROM pages ORDER BY nav_order ASC, slug ASC LIMIT 250')
      .all<PageRecord>();
    return res.results || [];
  } catch {
    return [];
  }
}

export async function listOwnedPages(db: D1Database | undefined, userId: string): Promise<PageRecord[]> {
  if (!db) return [];
  try {
    const res = await db
      .prepare('SELECT * FROM pages WHERE owner_id = ? ORDER BY nav_order ASC, slug ASC')
      .bind(userId)
      .all<PageRecord>();
    return res.results || [];
  } catch {
    return [];
  }
}

export async function userOwnsAnyPage(db: D1Database | undefined, userId: string): Promise<boolean> {
  if (!db) return false;
  try {
    const row = await db
      .prepare('SELECT slug FROM pages WHERE owner_id = ? LIMIT 1')
      .bind(userId)
      .first<{ slug: string }>();
    return Boolean(row);
  } catch {
    return false;
  }
}

export async function getPageBySlug(db: D1Database | undefined, slug: string): Promise<PageRecord | null> {
  if (!db) return null;
  try {
    const row = await db.prepare('SELECT * FROM pages WHERE slug = ?').bind(slug).first<PageRecord>();
    return row || null;
  } catch {
    return null;
  }
}

export async function listChildPages(
  db: D1Database | undefined,
  parentSlug: string,
  includeDrafts = false
): Promise<PageRecord[]> {
  if (!db) return [];
  try {
    const sql = includeDrafts
      ? 'SELECT * FROM pages WHERE parent_slug = ? ORDER BY nav_order ASC, title ASC'
      : "SELECT * FROM pages WHERE parent_slug = ? AND status = 'published' ORDER BY nav_order ASC, title ASC";
    const res = await db.prepare(sql).bind(parentSlug).all<PageRecord>();
    return res.results || [];
  } catch {
    return [];
  }
}

export async function listNavTree(db: D1Database | undefined): Promise<NavPageNode[]> {
  if (!db) return [];
  try {
    const res = await db
      .prepare(
        "SELECT slug, parent_slug, title, nav_label, nav_order FROM pages WHERE status = 'published' AND show_in_nav = 1 ORDER BY nav_order ASC, title ASC"
      )
      .all<{ slug: string; parent_slug: string | null; title: string; nav_label: string | null; nav_order: number }>();
    const rows = res.results || [];
    const topMap = new Map<string, NavPageNode>();
    const orphans: NavPageNode[] = [];

    for (const r of rows) {
      if (!r.parent_slug) {
        topMap.set(r.slug, {
          slug: r.slug,
          label: r.nav_label || r.title,
          nav_order: r.nav_order,
          children: [],
        });
      }
    }

    for (const r of rows) {
      if (r.parent_slug) {
        const parent = topMap.get(r.parent_slug);
        if (parent) {
          parent.children.push({
            slug: r.slug,
            label: r.nav_label || r.title,
            nav_order: r.nav_order,
          });
        } else {
          orphans.push({
            slug: r.slug,
            label: r.nav_label || r.title,
            nav_order: r.nav_order,
            children: [],
          });
        }
      }
    }

    return [...topMap.values(), ...orphans].sort(
      (a, b) => a.nav_order - b.nav_order || a.label.localeCompare(b.label)
    );
  } catch {
    return [];
  }
}

export function canUserManagePageSlug(
  user: AuthUser,
  slug: string,
  ownedSlugs: Set<string>,
  existingOwnerId?: string | null
): boolean {
  if (user.role === 'admin') return true;
  if (existingOwnerId && existingOwnerId === user.id) return true;
  if (ownedSlugs.has(slug)) return true;
  for (const owned of ownedSlugs) {
    if (slug.startsWith(owned + '/')) return true;
  }
  return false;
}

export async function listMediaSummaries(
  db: D1Database | undefined,
  opts?: { uploaderId?: string; pageSlug?: string }
): Promise<MediaSummary[]> {
  if (!db) return [];
  try {
    if (opts?.uploaderId) {
      const res = await db
        .prepare(
          `SELECT id, filename, content_type, size_bytes, caption, page_slug, uploaded_by, uploaded_by_name, created_at
           FROM media WHERE uploaded_by = ? ORDER BY created_at DESC LIMIT 120`
        )
        .bind(opts.uploaderId)
        .all<MediaSummary>();
      return res.results || [];
    }
    if (opts?.pageSlug) {
      const res = await db
        .prepare(
          `SELECT id, filename, content_type, size_bytes, caption, page_slug, uploaded_by, uploaded_by_name, created_at
           FROM media WHERE page_slug = ? ORDER BY created_at DESC LIMIT 120`
        )
        .bind(opts.pageSlug)
        .all<MediaSummary>();
      return res.results || [];
    }
    const res = await db
      .prepare(
        `SELECT id, filename, content_type, size_bytes, caption, page_slug, uploaded_by, uploaded_by_name, created_at
         FROM media ORDER BY created_at DESC LIMIT 150`
      )
      .all<MediaSummary>();
    return res.results || [];
  } catch {
    return [];
  }
}

export async function getMediaById(db: D1Database | undefined, id: string): Promise<MediaRecord | null> {
  if (!db) return null;
  try {
    const row = await db.prepare('SELECT * FROM media WHERE id = ?').bind(id).first<MediaRecord>();
    return row || null;
  } catch {
    return null;
  }
}
