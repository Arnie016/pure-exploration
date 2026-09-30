# Skyline purchase testing checkpoint

The production app remains free with paid checkout closed. A named Android `licenseTest` build now uses the canonical Play package ID and sandbox mode. It requires an explicit, separate HTTPS origin; production-host, credential-bearing and malformed origins fail the build. Sandbox encrypted credentials and journals are scoped to the canonical origin. Standard release/debug builds remain closed.

`worker/skyline-sandbox.ts` is a billing-only entry for a separate deployment and dedicated D1 database. It is deliberately not mounted in the public portfolio Worker. Missing sandbox configuration or a production payment flag returns 503 before storage access. Unrelated pages and APIs return 404. It reuses the existing Google TEST-only receipt policy, idempotent delivery, restore, refund and deletion behavior.

## Deployment requirements

- Create a separate sandbox deployment and DB; apply billing migrations 0003–0006 and 0008–0010. Do not bind the production database or migrate production identities.
- Set `SKYLINE_BILLING_ENVIRONMENT=sandbox`; leave checkout closed while validating transport. Google credentials belong only in that deployment's secret storage, never in the APK.
- Use its returned real HTTPS origin with `-PskylineLicenseTestOrigin=<origin>`. The locally compiled `example.invalid` APK is a build fixture, not usable checkout or a release candidate.
- Verify the returned sandbox environment, native transport and anonymous rejection before opening test checkout with `SKYLINE_PAYMENTS_ENABLED=sandbox`.
- Confirm the device's Google account is a Play license tester and the payment sheet visibly shows a test instrument before purchase. A test track by itself does not guarantee free billing. Use a dedicated test device/profile and preserve local data; do not uninstall an existing app to resolve a signing mismatch without approval.
- Exercise success, pending completion/cancellation, declined checkout, nonconsumable restore, consumable delivery retry, cross-account recovery, and refund/revoke. Keep tokens and identities out of logs. Only then consider production checkout and human/device launch readiness.

## Evidence from this pass

- Ten build guard cases passed; default debug/release/instrumentation and placeholder-origin licenseTest builds passed.
- Six Android16 emulator environment/storage tests passed, including cross-origin credential isolation and malformed-origin rejection. No Google checkout was launched.
- Sixty-seven backend tests passed with actual local D1 enabled, including the three new sandbox-entry checks; typecheck passed.
- Current Google `monetization.onetimeproducts.list` returned HTTP200 and all four `standard` options ACTIVE. This supersedes the old `inappproducts` HTTP403 for catalogue access only. Purchase verification/settlement permission remains unproven.
- No new public sandbox endpoint, Play upload or launch approval from this checkpoint. Published internal artifact remains the preserved v14 build, not the rebuilt workspace output.

Sources: [Google license-test procedure](https://developer.android.com/google/play/billing/test), [current catalogue API](https://developers.google.com/android-publisher/api-ref/rest/v3/monetization.onetimeproducts/list).
