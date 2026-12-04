# Project memory

## Product intent & audience

- **SOSOK** — Russian-language private messenger, web app (mobile-first).
- Core features: email/password auth with unique username, user profiles, private 1:1 conversations, real-time messaging with read receipts.
- Audience: Russian-speaking mobile users.

## Brand personality & voice

- UI text fully in Russian (e.g., "Никнейм", "Имя пользователя", "Сохранить", "в сети").

## Visual design & UX direction

- Dark theme, messenger-style layout (chat list + chat screens), mobile-first.
- Header shows logged-in user's nickname (bold) with @username below — Telegram-inspired clean header; respects safe-area inset (notch/Dynamic Island spacing, without imitating the island itself); subtle blur on scroll. No hardcoded app name.
- Patterns in use: last message preview + timestamps in conversation list, unread badges, single/double check marks for read receipts, day separators in chat, optimistic message sending, auto-read marking, search by name/username to start new chats.
- Profile editing via own avatar (top-left of main screen); color-only avatars used as identity visuals (no image upload).
- Profile settings has two labeled fields with icons and hint lines; save button disabled until a change is made; live profile updates reflect instantly in header.
- Modern, clean, responsive aesthetic; changes must preserve existing layout, avatar, search, and chat navigation.

## Decisions, constraints & rationale

- Stack: Vite + React, Tailwind, lucide-react icons, `@/` path alias (per `.bolt/prompt`).
- Supabase for auth, data, and realtime; uses the user's existing project (no new project).
- DB tables `public.profiles` and `public.messages` created by assistant with RLS so only conversation participants can read messages; both in realtime publication.
- Profiles table already stores `display_name` (nickname) and `username` (unique handle) — header/nickname/username work required **no migration**; no data touched.
- Username validation before save: 3–24 chars, Latin letters/digits/underscores; uniqueness checked case-insensitively (e.g., "Alex" blocked if "alex" exists); nothing saved on invalid username.
- Profile auto-created on signup; username chosen at registration.
- Incremental edits preferred over rebuilds; never replace the Supabase connection; DB changes must be explained with SQL migration provided, not applied silently.

## Open questions & assumptions

- Avatar is color-only; image upload not implemented — verify if acceptable.
- Group chats, notifications, and message editing/deletion not in scope yet — possible future requests.
- Presence likely derived from activity; exact mechanism unverified in live use.