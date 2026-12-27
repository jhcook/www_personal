/// <reference path="../.astro/types.d.ts" />
/// <reference types="@cloudflare/workers-types" />

type Runtime = import('@astrojs/cloudflare').Runtime<Env>;

interface Env {
  ASSETS: Fetcher;
  DB?: D1Database;
  COMMENTS_KV?: KVNamespace;
  AI?: {
    run(
      model: string,
      input: {
        messages?: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
        prompt?: string;
        max_tokens?: number;
        temperature?: number;
        steps?: number;
      }
    ): Promise<{ response?: string; image?: string }>;
  };
  OMLX_URL?: string;
  OMLX_MODEL?: string;
  OMLX_API_KEY?: string;
  LOCAL_LLM_URL?: string;
  LOCAL_LLM_MODEL?: string;
  LOCAL_LLM_API_KEY?: string;
  LOCAL_IMAGE_URL?: string;
  LOCAL_IMAGE_MODEL?: string;
  LOCAL_IMAGE_API_KEY?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  SESSION_SECRET?: string;
  ADMIN_EMAILS?: string;
  ADMIN_USER_IDS?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  MICROSOFT_CLIENT_ID?: string;
  MICROSOFT_CLIENT_SECRET?: string;
  APPLE_CLIENT_ID?: string;
  APPLE_TEAM_ID?: string;
  APPLE_KEY_ID?: string;
  APPLE_PRIVATE_KEY?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  RESEND_API_KEY?: string;
  CONTACT_TO_EMAIL?: string;
  CONTACT_FROM_EMAIL?: string;
  WHATSAPP_ACCESS_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_TO_NUMBER?: string;
  CONTACT_WEBHOOK_URL?: string;
}

declare namespace App {
  interface Locals extends Runtime {}
}
