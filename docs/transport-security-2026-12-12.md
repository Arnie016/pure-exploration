# Transport security rollout — 12 Dec 2026

The Worker now checks the request scheme before dispatching any application route. Nonlocal HTTP `GET`/`HEAD` requests receive a 308 HTTPS redirect. Other HTTP methods receive 403 so a write is not replayed automatically. Local loopback HTTP remains available for Wrangler preview. The guard does not undo information already sent on an initial cleartext request.

## Production receipt

- Worker: `pure-exploration`, custom domains `arnz.dev` and `www.arnz.dev`.
- Previous deployed version: `564bc292-b579-4080-8b71-e3ba53916834`.
- New version: `42d3bf08-60f9-4141-9004-d3111bc9c2ab`, deployed at 100% after a version-URL smoke check.
- The new version retained the existing D1 database binding, public support variables, and compatibility date. No D1 migration was applied.
- Cloudflare zone settings were changed separately in the dashboard: **Always Use HTTPS on**, minimum visitor **TLS 1.2**, **TLS 1.3 on**, and origin mode **Full (strict)**. The zone had only two Worker DNS records at the time of review.

## Checks

- Focused transport tests: 3 passed; TypeScript typecheck, Workers build, and `git diff --check` passed.
- Before rollout, the version URL matched production on visible text at `/`, `/garden`, and `/worlds`, and on status/body for read-only support and pulse API checks.
- After rollout and edge change, HTTP apex, `www`, and a static CSS asset returned 301 to HTTPS; HTTPS apex and support API returned 200.
- TLS 1.0 and 1.1 handshakes failed; TLS 1.2 and 1.3 handshakes succeeded with certificate verification on `arnz.dev`.

The scoped security review covered `worker/` source and passive HTTP responses. It did not inspect every application dependency or prove every runtime certificate decision. The public CSS asset bypassed the Worker redirect until Cloudflare's edge-wide redirect was enabled, which is why both controls are kept.
