# Access control

## Objects

- **User** — `role` (`user`/`admin`), `status` (`active`/`suspended`), granted `scopes`, `ai_credits`.
- **API key** — belongs to a user; has its own `scopes` (subset of the user's at creation), optional `expires_at`, can be revoked. Secret shown once; stored as SHA-256.
- **Access request** — `scope` request (`ai:invoke`) or `credits` request (amount + reason). Admin approves/denies with an optional note.
- **Provider key** — model API key for `anthropic`, `openai` (optional base URL for compatible APIs) or `gemini`; owner is a user (BYOK) or `hub`.

## Rules

- Effective scopes of a request = key scopes ∩ user scopes; suspended users and revoked/expired keys are rejected.
- Users can only mint/edit keys with scopes they hold. Admins can override any key's scopes and any user's scopes/credits.
- API keys can't call account or admin endpoints (session cookie required) — a leaked key can't mint new keys.
- Approving a **credits** request adds credits and grants `ai:invoke`. Approving a **scope** request grants the scope.
- Keys never gain scopes automatically after approval: edit a key's scopes or create a new key.
- First sign-up becomes admin when no admin exists (`FIRST_USER_IS_ADMIN=true`), or seed one with `ADMIN_EMAIL`/`ADMIN_PASSWORD`.

## AI credential resolution

1. User's own key for the requested provider (or the first configured of anthropic → openai → gemini). No credits.
2. Hub key for that provider, if the user has ≥ 1 credit (1 credit per request, refunded on provider error).
3. Otherwise `402` (`no_model_key` / `no_credits`).

## Web security notes

- Session cookie is `HttpOnly`, `SameSite=Lax`, `Secure` when `PUBLIC_URL` is https.
- Mutating `/api` calls with a session must send JSON bodies (blocks cross-site form posts).
- `CORS_ORIGINS=*` allows any origin **without** credentials (API-key use); list origins explicitly to allow cookie auth cross-origin.
