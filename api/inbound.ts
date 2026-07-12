import type { VercelRequest, VercelResponse } from '@vercel/node';
import { Resend } from 'resend';

// Resend webhook → forward inbound email to a personal destination.
// Uses Resend SDK v6's built-in standardwebhooks verifier.

const FORWARD_TO = 'yuval83@gmail.com';
const FORWARD_FROM = 'forwarder@wakemebot.app';

export const config = {
  api: { bodyParser: false },
};

const readRawBody = (req: VercelRequest): Promise<string> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });

const headerValue = (req: VercelRequest, names: string[]): string => {
  for (const name of names) {
    const v = req.headers[name];
    if (typeof v === 'string') return v;
    if (Array.isArray(v) && v.length) return v[0]!;
  }
  return '';
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' });
    return;
  }

  const apiKey = process.env.RESEND_API_KEY;
  const webhookSecret = process.env.RESEND_WEBHOOK_SECRET;
  if (!apiKey || !webhookSecret) {
    res.status(500).json({ error: 'missing RESEND_API_KEY or RESEND_WEBHOOK_SECRET' });
    return;
  }

  // Read raw body. Try req.body first (newer @vercel/node leaves it as a
  // Buffer when bodyParser is false); fall back to the stream.
  let rawBody = '';
  if (Buffer.isBuffer(req.body)) rawBody = req.body.toString('utf8');
  else if (typeof req.body === 'string') rawBody = req.body;
  else if (req.body && typeof req.body === 'object') rawBody = JSON.stringify(req.body);
  else rawBody = await readRawBody(req);

  // Resend now uses Standard Webhooks (webhook-id/-timestamp/-signature)
  // instead of the legacy svix-* names. Read both so we work with either.
  const wId = headerValue(req, ['webhook-id', 'svix-id']);
  const wTs = headerValue(req, ['webhook-timestamp', 'svix-timestamp']);
  const wSig = headerValue(req, ['webhook-signature', 'svix-signature']);

  console.log('[inbound] received', {
    bodyLen: rawBody.length,
    haveId: Boolean(wId),
    haveTs: Boolean(wTs),
    haveSig: Boolean(wSig),
    headerKeys: Object.keys(req.headers).filter((k) => k.includes('webhook') || k.includes('svix')),
  });

  const resend = new Resend(apiKey);

  let event: any;
  try {
    event = resend.webhooks.verify({
      payload: rawBody,
      headers: { id: wId, timestamp: wTs, signature: wSig },
      webhookSecret,
    });
  } catch (err) {
    console.error('[inbound] verify failed', err instanceof Error ? err.message : err);
    res.status(400).json({ error: 'invalid signature' });
    return;
  }

  if (event?.type !== 'email.received') {
    res.status(200).json({ ignored: event?.type ?? 'unknown' });
    return;
  }

  const emailId = event?.data?.email_id;
  if (!emailId) {
    res.status(400).json({ error: 'missing data.email_id' });
    return;
  }

  // Fetch the original email so we can preserve the sender + subject and
  // set replyTo. The plain `receiving.forward()` API doesn't expose replyTo,
  // so we re-emit via `emails.send()` instead.
  const got = await resend.emails.receiving.get(emailId);
  if (got.error || !got.data) {
    console.error('[inbound] receiving.get failed', got.error);
    res.status(500).json({ error: got.error?.message ?? 'receiving.get failed' });
    return;
  }
  const original = got.data;

  const headerStrip =
    `Forwarded from <strong>${escapeHtml(original.from)}</strong> ` +
    `to <strong>${escapeHtml(original.to.join(', '))}</strong>`;
  const html = original.html
    ? `<div style="font:13px/1.4 -apple-system,sans-serif;color:#666;padding:10px 0;border-bottom:1px solid #eee;margin-bottom:16px">${headerStrip}</div>${original.html}`
    : `<div style="font:13px/1.4 -apple-system,sans-serif;color:#666;padding:10px 0;border-bottom:1px solid #eee;margin-bottom:16px">${headerStrip}</div><pre style="font:14px/1.45 -apple-system,sans-serif;white-space:pre-wrap">${escapeHtml(original.text ?? '')}</pre>`;
  const text =
    `Forwarded from ${original.from} to ${original.to.join(', ')}\n\n` +
    (original.text ?? '');

  const sent = await resend.emails.send({
    from: FORWARD_FROM,
    to: FORWARD_TO,
    replyTo: original.from,
    subject: original.subject || '(no subject)',
    html,
    text,
  });

  if (sent.error) {
    console.error('[inbound] send failed', sent.error);
    res.status(500).json({ error: sent.error.message });
    return;
  }

  console.log('[inbound] forwarded', {
    originalId: emailId,
    sentId: sent.data?.id,
    from: original.from,
    to: original.to,
  });
  res.status(200).json({ forwarded: sent.data?.id ?? null });
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
