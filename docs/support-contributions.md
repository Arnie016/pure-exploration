# Pure Exploration one-time support

Prepared 2026-10-05. LOCAL IMPLEMENTATION; CHECKOUT NOT ACTIVATED; NOT DEPLOYED.

The owner chose voluntary one-time contributions with the amount chosen by each visitor. This replaces the membership preview in the shared Support dialog. Current worlds and the mini prompt pack remain free. No membership, course access, or paid entitlement is promised.

## Implementation

- `SupportContribution` presents a personal invitation, a lightweight animated portal illustration, purpose copy, checkout availability, retry, and an easy exit.
- `/api/support` serves public checkout configuration with `Cache-Control: no-store`. Only GET is accepted.
- Set `PURE_EXPLORATION_SUPPORT_LINK` to the verified hosted `https://buy.stripe.com/...` link and `PURE_EXPLORATION_SUPPORT_CURRENCY` to the matching `usd` or `sgd` value. Missing or malformed configuration keeps the button unavailable.
- Currency is still an owner choice. USD fallback in a closed response is not an approved selling currency.
- Configuration does not verify that a Stripe link remains active. Retrieve and inspect the actual link before activation; clear the environment link when disabling sales.
- No payment credentials or amounts are accepted by this application. No query parameter grants a paid status. Stripe's hosted confirmation is the proposed completion surface.

## Concrete Stripe setup for review

Use the previously owner-approved connected DoodilyDo account. A fresh read returned zero Payment Links. No Stripe writes have been made for this task.

1. Product: **Pure Exploration — one-time support**.
2. Price: chosen currency, `custom_unit_amount.enabled=true`, no recurring interval, no preset, no application-imposed minimum or maximum; Stripe processor limits still apply.
3. One line item, fixed quantity 1; no add-ons, promotion codes, subscriptions, or future-use card collection requested.
4. Checkout explanation: **A voluntary one-time tip for Pure Exploration's free worlds. Your amount is your choice. No subscription or paid access is included.**
5. Hosted confirmation: **Thank you for supporting Pure Exploration. Your contribution helps Arnav keep building and improving these worlds. You can return to the universe whenever you like.**
6. Verify the merchant branding/contact details shown in hosted checkout. Do not change account-wide branding for other products. Do not invent refund or tax claims; retain provider/account settings unless explicitly approved.
7. Confirm currency and live activation/public deployment, create and retrieve the price/link, inspect actual hosted checkout, then configure and deploy. A successful payment is a separate human test, not established by link creation.

The Stripe planner accepted the Payment Links route. Relevant operations inspected: PostPrices (custom_unit_amount and product_data), PostPaymentLinks (line_items, custom_text, after_completion).

## Evidence

- `npm run typecheck`: PASS.
- `node --test tests/support.test.mjs`: 3/3 PASS (configuration, allowed URL/currency, method/cache behavior, no paid query shortcut).
- Local `/api/support`: unavailable with no link, as expected.
- Browser: 390x844 button and free exit visible; 320x568 no horizontal overflow in the dialog, vertical scrolling available.
- Retry retains focus; Escape closes and restores Support button focus; Shift-Tab/Tab wraps inside the dialog.
- Screenshot: `../proof/support-contribution/phone.png` relative to the parent outputs directory (actual file is `outputs/proof/support-contribution/phone.png`).
- Human comprehension/visual acceptance: NOT_TESTED.
- Physical phone, live hosted checkout, successful payment, and public deployment: NOT_TESTED / NOT_PERFORMED.

## Primary references

- https://docs.stripe.com/payment-links/create
- https://docs.stripe.com/payments/checkout/pay-what-you-want
- https://support.stripe.com/questions/requirements-for-accepting-tips-or-donations?locale=en-GB

## Compact revision · 2026-10-05

Owner feedback: keep the introduction, remove roughly 60% of the text, avoid a large form or new 3D design. Replaced the repeated purpose/signature/payment explanations with a short invitation and one-time amount label. Removed the nested checkout card. Creator resources, including the separately sold course link, now sit inside one collapsed disclosure. The existing SVG uses a slow orbit and floating light, with reduced-motion CSS disabling animation. No new external assets or payment changes.

Observed default dialog copy: 49 words after the disclosure label adjustment. At 390x844 the dialog is approximately 546px tall, with no internal scrolling or horizontal overflow. Disclosure opens and preserves the prompt tools. Typecheck passed. Screenshot: outputs/proof/support-contribution/phone-compact.png. Human acceptance of this revision: NOT_TESTED. Local only; payment activation remains pending.

## Single-button invitation and map opening · 2026-10-05

Owner requested no amount/cadence/setup text on the initial support view. The introduction now leads directly to **Support**, with a warm hover/focus glow. When no link is available, clicking Support reveals an honest availability message; it does not pretend a payment started. No provider settings changed.

Map opening now follows actual ancestry: root 0–450ms, trunks 450–1050ms, branch labels 1050–1400ms, twigs 1400ms onward for 550ms, then their corresponding world leaves. Siblings stagger by 35ms. All 20 worlds complete within 3.3 seconds. Explicit pause completes the reveal; reduced-motion preference disables the sequence and ambient motion. The existing map structure and artwork are retained.

Verification: typecheck and 3 support configuration tests pass. Browser first opening exposed only the root, then all 20 leaves; computed delays confirm parent-before-child order. Selected-world preview and Fit all worlds work. Emulated reduced motion returned no active animation names for paths, worlds, or gears; emulation reset afterward. Human motion/taste acceptance remains NOT_TESTED. Local only. Screenshots: outputs/proof/support-contribution/support-single-button.png and map-unfold-complete.png.

## Redirect repair and live checkpoint · 2026-10-09

The live `/api/support` URL returned **404 HTML** on a read-only curl check. The same origin's `/api/pulse` returned **401 JSON**, establishing that the deployed API is reachable while this support route is absent. Local `worker/index.ts` already registers `/api/support`; a current local build is not proof that this route has been deployed.

Payment activation remains blocked independently: the Stripe connector returned `UNAUTHORIZED` (reconnection required), and the existing Keychain `STRIPE_SECRET_KEY` returned HTTP 401 / `api_key_expired` on a read-only account request. No payment link, account setting, secret or webhook was created/changed in this check. No working support link was verified.

Local interaction repair:
- A visitor tapping **Support** while checkout configuration is loading now continues to the allowlisted Stripe URL when it becomes available, without needing another tap.
- Tapping after a closed/unavailable result rechecks the server, so a newly configured link can work without reloading the whole universe.
- Checkout uses the current tab, avoiding an extra popup/tab dependency on phones. Back returns to the app.
- Closing the dialog cancels the pending request and suppresses late navigation. Errors never announce payment success or grant access.

Validation: seven focused configuration/interaction tests passed; TypeScript typecheck passed. The interaction tests execute the component with a small hook/fetch harness, not a browser render. Human comprehension, physical phone navigation, and successful Stripe payment: **NOT_TESTED**. These changes are local; deployment not performed.

Support remains a voluntary one-time contribution with the visitor choosing the amount. It is not the future paid-world unlock mechanism. Before selling locked worlds, the separate membership implementation needs a recoverable authenticated identity, a defined paid-world catalogue, server-held entitlements, verified/idempotent Stripe lifecycle webhooks, protected asset delivery, and billing/access recovery. Existing public game files cannot be protected by a client-side lock alone. A support payment or `?paid=true` URL must never bypass these requirements.
