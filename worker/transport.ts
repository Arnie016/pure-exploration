/** Keep public HTTP requests away from the app and its credential handlers. */
export function enforceHttps(request: Request): Response | null {
  const url = new URL(request.url);
  if (url.protocol !== 'http:') return null;

  // Wrangler's local preview uses HTTP on loopback.
  if (['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return null;

  if (request.method === 'GET' || request.method === 'HEAD') {
    url.protocol = 'https:';
    return new Response(null, {
      status: 308,
      headers: { Location: url.toString(), 'Cache-Control': 'no-store' },
    });
  }

  // An HTTP write must not reach a handler or be automatically replayed.
  return new Response('HTTPS required', {
    status: 403,
    headers: { 'Cache-Control': 'no-store' },
  });
}
