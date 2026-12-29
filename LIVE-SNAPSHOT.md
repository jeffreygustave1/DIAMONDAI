# Live snapshot of DIAMOND AI (diamondchat.pages.dev) — 2026-12-28

This branch is a read-only snapshot of the code that was actually serving https://diamondchat.pages.dev on Dec 28, 2026 (captured about 11:45 PM CT). It was made so the live code is saved in GitHub. Nothing in Cloudflare was changed, and `main` was not touched.

## Where the live code came from

- **Cloudflare Pages project:** `diamondchat` (diamondchat.pages.dev).
- **Production deployment:** `40c04c85-8861-4a06-bd65-3acb3d80ccc6` (https://40c04c85.diamondchat.pages.dev), created 2026-12-28 9:04 PM CT. Its files match what diamondchat.pages.dev serves (checked by SHA-256 of `/` and `/diamond-base-live.js`).
- **How it was deployed:** trigger type `ad_hoc`, and the build stages (`clone_repo`, `build`) never ran. That means it was a direct upload (for example `wrangler pages deploy`), not a Git build. The project is linked to GitHub `jeffreygustave1/DIAMOND` (the former name of this repo, `DIAMONDAI`; same repo id 1504418142), production branch `main`, but automatic production deployments are turned off.
- **Commit recorded on the deployment:** `689ad58970b3e33c7aa408c64789b8e2686e6858`, "Reconcile reviewed R4 Stripe adapter dormant on current Chat". That commit is **not in this GitHub repo** on any branch, tag or PR ref. So the live site was uploaded from a local copy that was never pushed.
- **Engine version** reported by `/api/version`: `2026.12.28.33` (routing `direct-binding`, shared assistant `diamondsite-assistant`). `main` has engine `2026.12.25.2`.
- **Shared assistant Worker:** `diamondsite-assistant`, deployment `714a37d5-031f-4522-8ba8-7c033c9c0bd0`, version `d107f6ed-0317-4408-9618-bb499e432f2b`, deployed 2026-12-28 6:28 PM CT ("Dormant model capacity reserve; traffic unchanged"). The previous deployment `a9b76631-2951-4130-b719-224b1e404c66` was "Core .33: compact complete Python followup guidance...". Its modules were downloaded with the Workers script content API.

## What is on this branch

Files are placed where this repo keeps them: static files at the root and in `assets/`, and the shared core in `workers/diamond-core/`. Only files that are new or different compared with `main` are committed. Files that are the same as `main` are left as they are on `main`.

- Static text files from the live site: 31 new, 21 changed.
- `workers/diamond-core/`: all 7 modules of the deployed `diamondsite-assistant` Worker. `worker.js` and `context.js` changed, and `calculator.js`, `capability-policy.js`, `code-review.js`, `model-reserve-client.mjs` and `preference-policy.mjs` are new.
- `workers/live-related/`: deployed modules of Workers that the Pages project or the assistant binds to: `diamond-embed-ingress` (bindings EMBED_INGRESS, EXTENSION_MEMBER_INGRESS and DIAMOND_MODEL_RESERVE), `diamond-native-code-broker` (NATIVE_CODE_BROKER) and `diamond-feedback-retention`. None of these are in `main`.

### New static files (not in main)

- `assets/royes/avatar-actions.mjs` (9917 bytes, sha256 528126dd9bd7ac47)
- `diamond-animation-effects.js` (2004 bytes, sha256 6b56f6ac0617bde7)
- `diamond-base-live.css` (1342 bytes, sha256 5a00653a50acf690)
- `diamond-base-live.js` (14828 bytes, sha256 36ff62ed75692aef)
- `diamond-celebration.css` (2269 bytes, sha256 a7c9261f219b34a9)
- `diamond-celebration.js` (1610 bytes, sha256 d085df9eaaf2c165)
- `diamond-clock-context.js` (3668 bytes, sha256 4a17fa3768f00f05)
- `diamond-conversation-management.css` (4678 bytes, sha256 7e2452900cf716ef)
- `diamond-conversation-management.js` (13086 bytes, sha256 a922ba7a2a19f3cb)
- `diamond-fleet-assistants-v1-253f828ea5c2a2d16143.js` (5106 bytes, sha256 253f828ea5c2a2d1)
- `diamond-live-inline.css` (21211 bytes, sha256 761f3923fee5c5f5)
- `diamond-live-inline.js` (13065 bytes, sha256 a0a207479465a657)
- `diamond-member-support.js` (9607 bytes, sha256 6708178530eb3edf)
- `diamond-memory-settings.js` (5318 bytes, sha256 828ad67ee10eacae)
- `diamond-mobile-sidebar.css` (16764 bytes, sha256 20dc413eef633e6c)
- `diamond-native-code-panel.js` (10501 bytes, sha256 cedd7e707f5bb734)
- `diamond-native-code-workspace.js` (1459 bytes, sha256 7dbc344a6824d8ae)
- `diamond-neural-voice.js` (12197 bytes, sha256 88db821f3e01d4fb)
- `diamond-premium-liquid-glass.css` (17066 bytes, sha256 389a6c2334172e40)
- `diamond-presentation.js` (12558 bytes, sha256 3074f3b1266621ac)
- `diamond-response-preference-settings.js` (5697 bytes, sha256 1190f62ae9cee2c5)
- `diamond-roblox-studio.js` (49358 bytes, sha256 8624e691077444a8)
- `diamond-settings.css` (5895 bytes, sha256 5367e4f7aee42181)
- `diamond-settings.js` (3672 bytes, sha256 e30f41eb8c0b2da7)
- `diamond-studio-chat-handoff.js` (24072 bytes, sha256 2cd9d6a9ec40c645)
- `diamond-studio-game-context.js` (5966 bytes, sha256 05b12a61ecf23824)
- `diamond-studio-settings.css` (6037 bytes, sha256 784c0cfb5a8633f2)
- `diamond-vector.js` (5434 bytes, sha256 ee39c88776948bc1)
- `diamond-visual-viewport-v2.css` (466 bytes, sha256 eaefa45ca1e20f87)
- `diamond-visual-viewport-v2.js` (7595 bytes, sha256 7ec056171c4ba694)
- `diamond-voice-speed.js` (3626 bytes, sha256 581589700a304439)

### Changed static files (differ from main)

- `assets/royes/approved-puppet.mjs` (37938 bytes, sha256 ce737b6811991ced)
- `assets/royes/approved-workspace.mjs` (15412 bytes, sha256 135a53fec17a7a98)
- `diamond-browser-intents.js` (6113 bytes, sha256 1c007d7b787f68b8)
- `diamond-composer.css` (9475 bytes, sha256 669b0e752ac5a5d2)
- `diamond-composer.js` (22506 bytes, sha256 310a19779dc15457)
- `diamond-device-voice.js` (1187 bytes, sha256 8c6610ef83a4b8b7)
- `diamond-gif-fit.css` (18390 bytes, sha256 80a7783815207d68)
- `diamond-message-actions.js` (12182 bytes, sha256 cf0227bf99aa3490)
- `diamond-message-renderer.js` (51121 bytes, sha256 f959ef3d65415f96)
- `diamond-premium-workspace.css` (20555 bytes, sha256 a5936fb4d24a17a7)
- `diamond-royce-call.css` (4161 bytes, sha256 31c4257ffcd4f374)
- `diamond-royce-call.js` (57244 bytes, sha256 a64e0515fa3b9978)
- `diamond-royce-character.js` (12058 bytes, sha256 aaf2399277527b80)
- `diamond-support-owner.js` (17084 bytes, sha256 fbbed5fbcd05c9ca)
- `diamond-support-widget.js` (23808 bytes, sha256 4f9ba6f2b2fb1231)
- `diamond-voice-composer.js` (11464 bytes, sha256 f964a3f170f91477)
- `diamond-wake-listener.js` (31970 bytes, sha256 f00d1cad18d4be41)
- `diamond-watchdog-manifest.json` (1213 bytes, sha256 39d33d96b2ecde51)
- `diamond-watchdog.js` (32680 bytes, sha256 ed4cdf11f9013e29)
- `index.html` (162520 bytes, sha256 dddf3d049007c1d4)
- `site.webmanifest` (913 bytes, sha256 e6da017c4c4851d6)

### Worker modules

- `workers/live-related/diamond-feedback-retention/retention-worker.mjs` (1790 bytes, sha256 2a860018a83b5f2c)
- `workers/live-related/diamond-native-code-broker/broker-worker.js` (61543 bytes, sha256 1726850a020e611d)
- `workers/live-related/diamond-embed-ingress/model-budget-policy.mjs` (3033 bytes, sha256 a6cbb09d55242b4c)
- `workers/live-related/diamond-embed-ingress/worker.mjs` (13193 bytes, sha256 adcd7c125d5d720d)
- `workers/diamond-core/calculator.js` (14080 bytes, sha256 1b44ab7cc60fa81c)
- `workers/diamond-core/capability-policy.js` (25812 bytes, sha256 a59828781e0f7537)
- `workers/diamond-core/code-review.js` (8381 bytes, sha256 668d2b58c99fc60b)
- `workers/diamond-core/context.js` (53839 bytes, sha256 aed2957a9796d65d)
- `workers/diamond-core/model-reserve-client.mjs` (3317 bytes, sha256 83c55ee6911cb597)
- `workers/diamond-core/preference-policy.mjs` (9422 bytes, sha256 eb0b170b423f1091)
- `workers/diamond-core/worker.js` (146891 bytes, sha256 6eb669d30db52e95)

## What could NOT be retrieved

- **Pages Functions source (`functions/`).** The Cloudflare API has no endpoint that downloads a Pages deployment's Functions source or bundle. The live `/api/*` endpoints only show that the Functions run. So the server-side Functions code that is live, including `/api/neural-voice`, `/api/call-turn`, `/api/call-ready`, `/api/call-greeting`, `/api/base-call-*`, `/api/studio/*`, `/api/conversation-management`, `/api/conversation-continue`, `/api/response-feedback`, `/api/response-preferences`, `/api/member-support`, `/api/native-code/*`, `/api/watchdog-health`, `/api/extension-member-consent`, `/api/embedded-assistant` and the MEMBER_REQUIRED gating, is **not** in this snapshot. The `functions/` folder on this branch is still the older `main` version. The live Functions source is probably only in the local copy that was uploaded (commit 689ad589, not on GitHub).
- **`_headers`, `_redirects`, `_routes.json`.** These are not served publicly, so the live versions could not be fetched. The `_headers` on this branch is the `main` version.
- **Binary assets** were skipped (text files only). Live binaries:

  - `apple-touch-icon.png` (19444 bytes, sha256 bcf1ec66897bcec5, NOT in main)
  - `assets/editorial/haitian-flag-day.png` (264307 bytes, sha256 7d08ee4e66386c8b, NOT in main)
  - `diamond-install-192-v1.png` (20440 bytes, sha256 77356155595c4d85, NOT in main)
  - `diamond-install-512-v1.png` (84333 bytes, sha256 1f9086c7e2141237, NOT in main)
  - `diamond-install-maskable-512-v1.png` (59500 bytes, sha256 506f40c2508a8766, NOT in main)
  - `diamond-logo.png` (160809 bytes, sha256 b4fc0a3eaa6edad3, identical to main)
  - `diamond-lounge-home-icon.png` (5750 bytes, sha256 dfdfa645e0de3c92, identical to main)
  - `diamond-watchdog.gif` (155947 bytes, sha256 eaa2e5b4fca3ebc9, identical to main)
  - `diamondchat-original.gif` (1445426 bytes, sha256 50eebb8e429e6ea0, identical to main)
  - `diamondchat-tab.gif` (700035 bytes, sha256 dfacc4328e96922a, identical to main)
- Static files were found by crawling the live site (index.html plus every file it and its scripts/styles reference). A static file that nothing references would not have been found.

## Live configuration (names only, no values)

**Pages `diamondchat`, production:**
- Compatibility date `2026-12-20`, no compatibility flags.
- Bindings: AI (`AI`), D1 `DB` and `SUPPORT_DB`, KV `ROYES_MODEL_KV`, services `ASSISTANT` -> diamondsite-assistant, `EMBED_INGRESS` -> diamond-embed-ingress (EmbedIngressEntrypoint), `EXTENSION_MEMBER_INGRESS` -> diamond-embed-ingress (ExtensionMemberIngressEntrypoint), `NATIVE_CODE_BROKER` -> diamond-native-code-broker (CodeBrokerEntrypoint).
- Environment variables: CHAT_AUTH_SINGLE_READ_ENABLED, CHAT_SITE_EMBED_COST_VERIFIED, CHAT_SITE_EMBED_ENABLED, CHAT_SITE_EMBED_GRANT_KEY (secret), CHAT_SITE_EMBED_HTTPS_RELAY, CHAT_SITE_EMBED_PUBLIC_JWK (secret), CHAT_SITE_EMBED_RELAY_KEY (secret), CHAT_SITE_EMBED_RENEWAL_ENABLED, CHAT_SITE_EMBED_RENEWAL_SCHEMA_READY, CONVERSATION_MANAGEMENT_ENABLED, CONVERSATION_MANAGEMENT_SCHEMA_READY, DIAMOND_EMBED_ACCOUNT_ENABLED, DIAMOND_EMBED_ACCOUNT_KEY (secret), DIAMOND_PRIVATE_CODE_BROKER_ROUTE_READY, DIAMOND_RESPONSE_FEEDBACK_V1, DIAMOND_STUDIO_PRIVATE_KEY_PKCS8_BASE64 (secret), EMBED_MAINTENANCE_ENABLED, EMBED_MAINTENANCE_KEY (secret), GOOGLE_CLIENT_ID (secret), GOOGLE_CLIENT_SECRET (secret), SUPPORT_WIDGET_ENABLED, VOICE_AGENT_TOKEN (secret), VOICE_D1_COST_VERIFIED, VOICE_D1_ENABLED, VOICE_RECEIPT_KEY (secret).
- Preview: `ASSISTANT` -> diamondsite-assistant-dev, D1 `DB`, AI; env SUPPORT_WIDGET_ENABLED.

**Worker `diamondsite-assistant`:** compatibility date `2026-12-20`. Bindings: `AI` (ai), `DIAMOND_MODEL_RESERVE` (service diamond-embed-ingress, ModelReserveEntrypoint), `DIAMOND_MODEL_RESERVE_ENABLED`, `DIAMOND_MODEL_RESERVE_SOURCE`, `LOUNGE_VOICE_CODES_V2` (plain text).

**Worker `diamond-embed-ingress`:** compatibility date `2026-12-20`. Bindings: COUNTERS (Durable Object EmbedIngressCounter), CHAT_EMBED_MAINTENANCE_KEY (secret), SITE_EMBED_MAINTENANCE_KEY (secret), DIAMOND_EMBED_INGRESS_READY, DIAMOND_EMBED_MAINTENANCE_READY, DIAMOND_EXTENSION_MEMBER_INGRESS_READY, DIAMOND_EXTENSION_MEMBER_MAINTENANCE_READY, DIAMOND_MODEL_RESERVE_COVERAGE_VERIFIED, DIAMOND_MODEL_RESERVE_READY.

**Worker `diamond-native-code-broker`:** compatibility date `2026-12-20`, flag `fetch_redirect_error`. Bindings: ASSISTANT (service diamondsite-assistant), CANONICAL_CODE_ISSUER (service diamond-bot-api), CODE_BROKER (Durable Object NativeCodeBroker), DB (D1), DIAMOND_PRIVATE_CODE_BRIDGE_READY, DIAMOND_PRIVATE_CODE_BRIDGE_STAGE, and secrets CODE_AGENT_ED25519_PUBLIC_JWK, CODE_APPROVAL_ED25519_PUBLIC_JWK, CODE_BROKER_ED25519_PRIVATE_JWK, CODE_CONTROL_ES256_PRIVATE_JWK, CODE_GRANT_ED25519_PRIVATE_JWK, CODE_HOSTED_APPROVAL_ED25519_PUBLIC_JWK, CODE_HOSTED_BROKER_ED25519_PRIVATE_JWK, CODE_HOSTED_BROKER_ED25519_PUBLIC_JWK, CODE_HOSTED_ISSUER_REQUEST_ED25519_PUBLIC_JWK, CODE_ISSUER_REQUEST_ED25519_PUBLIC_JWK.

**Worker `diamond-feedback-retention`:** compatibility date `2026-12-20`. Binding: FEEDBACK_DB (D1).

No secret values were read or committed.
