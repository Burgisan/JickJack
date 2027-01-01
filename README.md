# JickJack

A clean, competitive two-player 21 duel. Draw or hold, read your opponent, and don't go over.

## Deploy on Render

Create a new Web Service from this repository. Render can use the root `render.yaml` blueprint.

Required environment variables:
- `DATABASE_URL`: PostgreSQL connection string (Neon works).
- `SESSION_SECRET`: a long random secret. Render can generate this automatically from the blueprint.

Build: `npm install`  
Start: `npm start`  
Health check: `/health`

The app is served at the domain root. WebSocket endpoint: `/ws`.

## Gameplay

- Two players alternate turns and choose Draw or Hold.
- Aces count as 1 or 11; face cards count as 10.
- Going over 21 loses immediately; exactly 21 wins immediately.
- When both players hold, the closest total to 21 wins; equal totals are a draw.
- A six-deck shuffled shoe is owned and dealt by the server.
- Match entry is 50 play-chips per player. The winner receives the 100-chip pot; a draw returns both stakes.
- Quick matchmaking and private five-character room codes.
- Animated in-game emoji reactions with a server-side cooldown.

## Accounts, chips and ranking

Accounts, password hashes, sessions, balances, match stats, and rankings use PostgreSQL tables prefixed `duel_`. Passwords are bcrypt-hashed, and session tokens are stored as HMAC hashes.

## Rewarded ads

The reward button is present, but rewards are disabled until a real rewarded-ad provider and server-side completion verification are configured. Client-side "completed" messages are not trusted.

## Operational notes

- Active rooms and matchmaking queues currently live in server memory. A service restart clears active matches; accounts and balances persist.
- This is a play-chip game. It has no cash-out or real-money wagering.
