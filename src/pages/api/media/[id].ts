import type { APIRoute } from 'astro';
import { getMediaById } from '../../../lib/cms';

export const prerender = false;

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export const GET: APIRoute = async ({ params, locals }) => {
  const id = (params.id || '').trim();
  if (!id) return new Response('Not found', { status: 404 });

  const env = ((locals as { runtime?: { env?: { DB?: D1Database } } })?.runtime?.env || {}) as {
    DB?: D1Database;
  };
  const record = await getMediaById(env.DB, id);
  if (!record) return new Response('Not found', { status: 404 });

  const bytes = base64ToBytes(record.data_base64);
  return new Response(bytes, {
    status: 200,
    headers: {
      'content-type': record.content_type,
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
    },
  });
};
