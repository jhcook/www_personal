import type { APIRoute } from 'astro';
import { verifyTurnstileToken, type TurnstileEnv } from '../../lib/turnstile';
import { requireAuth, type AuthEnv } from '../../lib/auth';

export const prerender = false;

type Channel = 'email' | 'whatsapp' | 'both';

interface ContactPayload {
  name?: unknown;
  email?: unknown;
  channel?: unknown;
  subject?: unknown;
  message?: unknown;
  website?: unknown; // Honeypot field
  turnstileToken?: unknown;
}

interface EnvSecrets extends TurnstileEnv, AuthEnv {
  RESEND_API_KEY?: string;
  CONTACT_TO_EMAIL?: string;
  CONTACT_FROM_EMAIL?: string;
  WHATSAPP_ACCESS_TOKEN?: string;
  WHATSAPP_PHONE_NUMBER_ID?: string;
  WHATSAPP_TO_NUMBER?: string;
  CONTACT_WEBHOOK_URL?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function jsonResponse(payload: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}

async function sendViaResend(
  env: EnvSecrets,
  data: { name: string; email: string; subject: string; message: string; channel: Channel; verifiedAccount: string }
): Promise<{ ok: boolean; error?: string }> {
  if (!env.RESEND_API_KEY || !env.CONTACT_TO_EMAIL) {
    return { ok: false, error: 'email_not_configured' };
  }

  const fromAddress = env.CONTACT_FROM_EMAIL || 'Website Contact <onboarding@resend.dev>';
  const emailSubject = data.subject
    ? `[Website Contact] ${data.subject}`
    : `[Website Contact] Message from ${data.name}`;

  const textBody = [
    `From: ${data.name} <${data.email}>`,
    `Verified Account: ${data.verifiedAccount}`,
    `Requested channel: ${data.channel}`,
    data.subject ? `Subject: ${data.subject}` : null,
    '',
    data.message,
  ]
    .filter((line) => line !== null)
    .join('\n');

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromAddress,
      to: [env.CONTACT_TO_EMAIL],
      reply_to: data.email,
      subject: emailSubject,
      text: textBody,
    }),
  });

  if (!res.ok) {
    return { ok: false, error: `resend_http_${res.status}` };
  }
  return { ok: true };
}

async function sendViaWhatsApp(
  env: EnvSecrets,
  data: { name: string; email: string; subject: string; message: string; verifiedAccount: string }
): Promise<{ ok: boolean; error?: string }> {
  if (!env.WHATSAPP_ACCESS_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID || !env.WHATSAPP_TO_NUMBER) {
    return { ok: false, error: 'whatsapp_not_configured' };
  }

  const textBody = [
    `Website Contact from ${data.name}`,
    `Reply-To: ${data.email}`,
    `Account: ${data.verifiedAccount}`,
    data.subject ? `Topic: ${data.subject}` : null,
    '',
    data.message,
  ]
    .filter((line) => line !== null)
    .join('\n')
    .slice(0, 3800);

  const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(env.WHATSAPP_PHONE_NUMBER_ID)}/messages`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: env.WHATSAPP_TO_NUMBER,
      type: 'text',
      text: {
        preview_url: false,
        body: textBody,
      },
    }),
  });

  if (!res.ok) {
    return { ok: false, error: `whatsapp_http_${res.status}` };
  }
  return { ok: true };
}

async function sendViaWebhook(
  env: EnvSecrets,
  data: { name: string; email: string; subject: string; message: string; channel: Channel; verifiedAccount: string }
): Promise<{ ok: boolean; error?: string }> {
  if (!env.CONTACT_WEBHOOK_URL) {
    return { ok: false, error: 'webhook_not_configured' };
  }

  const res = await fetch(env.CONTACT_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source: 'www_personal',
      timestamp: new Date().toISOString(),
      ...data,
    }),
  });

  if (!res.ok) {
    return { ok: false, error: `webhook_http_${res.status}` };
  }
  return { ok: true };
}

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const env = ((locals as { runtime?: { env?: EnvSecrets } })?.runtime?.env || {}) as EnvSecrets;
    const auth = await requireAuth(request, env);
    if (!auth.ok) return auth.response;

    const body = (await request.json().catch(() => null)) as ContactPayload | null;
    if (!body) {
      return jsonResponse({ ok: false, message: 'Invalid JSON request body.' }, 400);
    }

    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      return jsonResponse({ ok: true, message: 'Message received.' }, 200);
    }

    const name =
      typeof body.name === 'string' && body.name.trim()
        ? body.name.trim().slice(0, 100)
        : auth.user.name;
    const email =
      typeof body.email === 'string' && body.email.trim()
        ? body.email.trim().slice(0, 160)
        : auth.user.email || '';
    const subject = typeof body.subject === 'string' ? body.subject.trim().slice(0, 140) : '';
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 2500) : '';
    const rawChannel = typeof body.channel === 'string' ? body.channel.trim().toLowerCase() : 'email';
    const channel: Channel =
      rawChannel === 'whatsapp' || rawChannel === 'both' ? rawChannel : 'email';

    if (name.length < 2) {
      return jsonResponse({ ok: false, message: 'Please enter your name (at least 2 characters).' }, 400);
    }
    if (!EMAIL_RE.test(email)) {
      return jsonResponse({ ok: false, message: 'Please enter a valid email address so Justin can reply.' }, 400);
    }
    if (message.length < 10) {
      return jsonResponse({ ok: false, message: 'Please include a short message (at least 10 characters).' }, 400);
    }

    const humanCheck = await verifyTurnstileToken(request, env, body.turnstileToken);
    if (!humanCheck.ok) {
      return jsonResponse({ ok: false, message: humanCheck.error || 'Verification failed.' }, 403);
    }

    const verifiedAccount = `${auth.user.provider}:${auth.user.email || auth.user.name}`;
    const deliveredVia: string[] = [];
    const errors: string[] = [];

    if (channel === 'email' || channel === 'both') {
      const emailResult = await sendViaResend(env, { name, email, subject, message, channel, verifiedAccount });
      if (emailResult.ok) {
        deliveredVia.push('Email');
      } else if (emailResult.error) {
        errors.push(emailResult.error);
      }
    }

    if (channel === 'whatsapp' || channel === 'both') {
      const waResult = await sendViaWhatsApp(env, { name, email, subject, message, verifiedAccount });
      if (waResult.ok) {
        deliveredVia.push('WhatsApp');
      } else if (waResult.error) {
        errors.push(waResult.error);
      }
    }

    if (deliveredVia.length === 0 && env.CONTACT_WEBHOOK_URL) {
      const hookResult = await sendViaWebhook(env, { name, email, subject, message, channel, verifiedAccount });
      if (hookResult.ok) {
        deliveredVia.push(channel === 'whatsapp' ? 'WhatsApp Relay' : 'Relay');
      } else if (hookResult.error) {
        errors.push(hookResult.error);
      }
    }

    if (deliveredVia.length > 0) {
      return jsonResponse({
        ok: true,
        deliveredVia,
        message: `Thanks, your message is on its way via ${deliveredVia.join(' and ')}. I'll get back to you at ${email}.`,
      });
    }

    const allUnconfigured = errors.length > 0 && errors.every((e) => e.endsWith('_not_configured'));
    if (allUnconfigured) {
      return jsonResponse(
        {
          ok: false,
          unconfigured: true,
          message: 'Direct messaging is not connected yet. Feel free to reach out on LinkedIn in the meantime.',
        },
        503
      );
    }

    return jsonResponse(
      {
        ok: false,
        message: 'Could not send your message right now. Please try again shortly or reach out on LinkedIn.',
      },
      502
    );
  } catch {
    return jsonResponse(
      {
        ok: false,
        message: 'Unexpected error while sending your message. Please try again shortly.',
      },
      500
    );
  }
};
