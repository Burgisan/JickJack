# JickJack rewarded ads — implementation notes

## Current state

- Rewarded ads are not enabled. The Watch Ad button is intentionally disabled until Google Ad Manager access, an ad unit, and consent configuration are ready.
- The supplied AdSense publisher ID is not a rewarded-ad unit ID. Do not load the AdSense script as a substitute for Google Ad Manager GPT.
- The server's existing `reward` WebSocket handler still refuses to credit chips. Never grant chips from a browser event alone.
- A reward ledger table has been created in the JickJack Neon database: `duel_ad_reward_ledger`. It supports pending/credited/rejected/expired records and a unique provider transaction ID to prevent duplicate credits.

## Planned integration

1. In Google Ad Manager, create a rewarded web ad unit and obtain the network code and ad unit path.
2. Configure Google Publisher Tag (GPT) rewarded out-of-page inventory. Handle `rewardedSlotReady`, `rewardedSlotGranted`, and `rewardedSlotClosed`; call `makeRewardedVisible()` only after the user opts in; destroy the slot on close.
3. Create a short-lived pending reward session for the authenticated user before requesting an ad.
4. Configure Ad Manager rewarded-web server-side verification (SSV) to call a JickJack HTTPS endpoint.
5. Verify the callback according to Google's documented callback signature/validation contract before crediting anything. Make callback processing idempotent using the provider transaction ID and a database transaction.
6. Only after SSV is validated should the server credit 300 chips, mark the ledger row credited, and send an updated profile.
7. Add a certified CMP and ensure consent signals are passed to Google before ad requests for EEA/UK/Swiss users.
8. Test no-fill, close-before-completion, display-ad minimum view time, duplicate callbacks, expired sessions, and daily caps before enabling production inventory.

## Important implementation constraints

- The Google GPT browser event is useful for UX but is not sufficient proof to credit chips.
- Google documents rewarded web SSV GET callbacks, but the exact callback verification details need to be implemented against the actual Ad Manager SSV configuration and test callbacks. Do not assume AdMob mobile SSV parameter/signature rules apply to Ad Manager web.
- Do not use the AdSense publisher script as the rewarded ad implementation.
- Keep the 300-chip reward and five-per-24-hour cap on the server, never in client-controlled values.
- Keep the existing AdSense publisher ID private to configuration and use only where Google requires it; it is not a secret credential.
