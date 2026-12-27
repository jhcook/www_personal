import type { APIRoute } from 'astro';
import { listNavTree } from '../../lib/cms';

export const prerender = false;

export const GET: APIRoute = async ({ locals }) => {
  const env = ((locals as { runtime?: { env?: { DB?: D1Database } } })?.runtime?.env || {}) as {
    DB?: D1Database;
  };
  const items = await listNavTree(env.DB);
  return new Response(JSON.stringify({ ok: true, items }), {
    status: 200,
    headers: {
      'content-type': 'application/json',
      'cache-control': 'no-store',
    },
  });
};
