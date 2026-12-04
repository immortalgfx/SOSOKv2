# SOSOK Messenger + SOSOK Studio

This ZIP is an updated Bolt-ready prototype based on the SOSOK source project supplied in this conversation.

## Included now

### SOSOK Messenger
- Telegram-only entry screen: the email/password form has been removed and the button opens `@Sosok_Auth_Bot`.
- IMPORTANT: this ZIP update changes the entry screen only. Telegram code verification, secure account creation/session issuance, and linking the Telegram identity to a SOSOK profile are not yet wired into the app. Do not treat the Telegram redirect alone as authentication.
- User profiles and username search.
- One-to-one text chats backed by `profiles` and `messages`.
- Realtime message updates, read receipts, online presence indicators.
- Profile editing: display name, username, bio, avatar color.
- Russian-first interface; RU/EN language setting groundwork.

### SOSOK Studio preview
- Admin-only navigation entry controlled by `VITE_STUDIO_ADMIN_EMAIL`.
- Overview, account-management mockup, reports placeholder.
- Collectible editor mockup: names, rarity, RUB price, drop chances, active state.
- Test-roll counter, Messenger preview, local publish state.
- Verification badge mockup (white verification / red admin badge).

IMPORTANT: Studio controls are currently a front-end preview. They do not yet change real users, issue badges, publish collectibles to other accounts, or read real statistics/reports. The Studio email check is only a UI gate, not server-side authorization. Before real admin use, add server-side admin roles and protected Edge Functions, then verify RLS.

## Setup in Bolt
1. Import this ZIP as a new project in Bolt.
2. Wait for Bolt to install dependencies and start the preview.
3. In the root `.env`, set `VITE_STUDIO_ADMIN_EMAIL` to the exact email address used by the owner account.
4. Restart the preview after changing `.env`.

The `.env` contains the Supabase project URL and Publishable Key provided in this conversation. Never put a Supabase `service_role` key in this file.

## Supabase
Existing SQL migrations are included under `supabase/migrations/`:
- `20261203081341_create_profiles_and_messages.sql`
- `20261203083214_add_security_layer.sql`

The matching migrations must be applied to the same Supabase project configured in `.env`. This ZIP does not prove that the live database is configured correctly.

## Still requiring implementation before production
These requested features are not fully implemented by this prototype:
- Group chats, calls, media/file sharing, and video chat wallpapers.
- Persistent per-chat drafts, configurable quick reactions, and jump-to-latest button.
- Full four themes: Black Burn, Purple Black, Snow White, Midnight Blue, with app-wide styling.
- Independent saved profile backgrounds and chat wallpapers, including gallery/video backgrounds.
- Full collectible inventory, 3D/rotatable character viewer, user-to-user transfers, purchases, server-side random drops.
- Real reports queue, moderation, analytics, feature flags, and Studio-to-Messenger publishing.
- Secure server-side admin authorization, two-factor/new-device approval flow, audit logs.

Do not treat mockup buttons or local demo counters as production backend features.

## Local development
Requires Node.js 20.19+ or 22.12+:
```bash
npm install
npm run dev
npm run typecheck
npm run lint
npm run build
```
