/** Field Notes signups → Buttondown. The key lives only in the Worker secret BUTTONDOWN_API_KEY. */
export interface NewsletterEnv { BUTTONDOWN_API_KEY?: string }

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const recent = new Map<string, number[]>(); // per-isolate soft limit; Buttondown allows ~100 API calls a day
const WINDOW = 60 * 60 * 1000, PER_IP = 5;

const reply = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export async function newsletter(request: Request, env: NewsletterEnv): Promise<Response> {
  if (request.method !== 'POST') return reply(405, { ok: false, message: 'Use POST.' });
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) return reply(403, { ok: false, message: 'Cross-site request refused.' });
  if (!env.BUTTONDOWN_API_KEY) return reply(503, { ok: false, message: 'Signups open soon.' });

  let data: { email?: unknown; website?: unknown };
  try { data = await request.json(); } catch { return reply(400, { ok: false, message: 'Send an email address.' }); }
  if (typeof data.website === 'string' && data.website) return reply(200, { ok: true, message: 'Check your inbox to confirm.' }); // honeypot
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  if (!EMAIL.test(email) || email.length > 254) return reply(400, { ok: false, message: 'That email address doesn’t look right.' });

  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown', now = Date.now();
  const hits = (recent.get(ip) ?? []).filter(t => now - t < WINDOW);
  if (hits.length >= PER_IP) return reply(429, { ok: false, message: 'Too many tries. Try again later.' });
  hits.push(now); recent.set(ip, hits);

  const res = await fetch('https://api.buttondown.com/v1/subscribers', {
    method: 'POST',
    headers: { Authorization: `Token ${env.BUTTONDOWN_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email_address: email, referrer_url: request.headers.get('referer') ?? 'https://arnz.dev', utm_source: 'arnz.dev', ...(ip !== 'unknown' ? { ip_address: ip } : {}) }),
  }).catch(() => null);
  if (!res) return reply(502, { ok: false, message: 'Try again later.' });
  if (res.status === 201 || res.ok) return reply(200, { ok: true, message: 'Check your inbox to confirm.' });
  const text = await res.text().catch(() => '');
  if (res.status === 400 && /already|exists/i.test(text)) return reply(200, { ok: true, message: 'Check your inbox to confirm.' }); // don't leak membership
  return reply(res.status === 429 ? 429 : 503, { ok: false, message: 'Try again later.' });
}
