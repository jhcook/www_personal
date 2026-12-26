/// <reference path="../.astro/types.d.ts" />
/// <reference types="@cloudflare/workers-types" />

type Runtime = import('@astrojs/cloudflare').Runtime<Env>;

interface Env {
  ASSETS: Fetcher;
  AI?: {
    run(
      model: string,
      input: {
        messages?: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
        prompt?: string;
        max_tokens?: number;
        temperature?: number;
      }
    ): Promise<{ response?: string }>;
  };
}

declare namespace App {
  interface Locals extends Runtime {}
}
