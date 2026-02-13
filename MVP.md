# CALLS — Group Crypto Prediction Game (MVP Spec)

## Concept
Drop a prediction game into any Telegram group. A coin appears, everyone picks UP or DOWN, timer runs out, winning side earns points. Free to play, monetized through ads. Dead simple, social by default.

## Core Loop
1. Game triggers in group chat (manual `/call` or auto-timer)
2. Bot posts: coin name, current price, countdown timer, UP/DOWN buttons
3. Group members tap UP or DOWN
4. Timer expires, bot fetches closing price
5. Winning side gets points. Losers get nothing
6. Results + mini leaderboard posted in chat
7. Ad shown between rounds (interstitial in mini app)

## MVP Features (v1)

### Game Mechanics
- **Random coin** from top 50 Hyperliquid perps (liquid, real volume)
- **Round duration**: 60 seconds
- **Binary choice**: UP or DOWN — one tap
- **Points system**: Winners split a fixed point pool (e.g., 100 pts split among winners, weighted by how early you locked in — faster = more points)
- **Streak bonus**: 2x at 3 streak, 3x at 5, 5x at 10
- **No real money wagering** — pure points, zero friction, no gambling regs
- **Tie (price unchanged)**: Everyone gets base points

### Bot Commands
- `/call` — start a round manually (any member)
- `/auto [minutes]` — auto-drop rounds every N min (admin only, default 30)
- `/stop` — pause auto rounds (admin only)
- `/leaderboard` — show group rankings
- `/stats` — your personal stats
- `/addcalls` — share link to add bot to another group

### Mini App (WebApp)
- Launches from inline button on the game message
- Shows: coin + live price, animated countdown, UP/DOWN buttons
- Live player count per side (social proof — "23 people picked UP")
- Results screen with confetti/animation for winners
- **Ad placement**: interstitial after results (before next round)
- Global leaderboard + personal stats page

### Leaderboard
- Per-group leaderboard (who's the best caller in THIS group)
- Global leaderboard (across all groups)
- Win streak tracking + longest streak record
- Stats: win rate, total points, current streak, rank

### Viral Mechanics
- Every results message = content in chat. People see it, tap in
- "Add CALLS to your group" button on results card
- Share your streak/rank card to other chats
- No referral links needed — the game IS the growth loop

## Monetization

### Primary: In-App Ads
- **Interstitial ads** between rounds in mini app (Monetag or PropellerAds)
- **Banner ad** on leaderboard/stats pages
- Revenue scales linearly with rounds played

### Future (v2): Stars Purchases
- Streak shields (protect your streak once)
- Custom titles/badges
- Profile customization
- Extra daily plays (if we add a play limit)
- Cosmetics are one-way Stars purchases (no redistribution needed)

### Future (v2+): TON Integration
- Optional TON wager mode for degen groups
- Premium features via TON Connect

## Tech Stack

### Backend
- **Runtime**: Node.js (Bun) on existing VPS
- **Bot framework**: grammY (TypeScript, fast, well-documented)
- **Database**: SQLite via better-sqlite3
- **Price feed**: Hyperliquid API — `POST https://api.hyperliquid.xyz/info` with `{"type":"allMids"}` — no auth, no rate limits

### Frontend (Mini App)
- Vanilla HTML/CSS/JS — one screen, fast load
- TG WebApp SDK for user identity + theme matching
- Hosted as static files behind nginx

### Ads
- Monetag SDK or PropellerAds for in-app ads (both support TG mini apps natively)
- Fallback: simple ad slots served from own backend

### Hosting
- Same VPS (plenty of headroom for this)
- nginx reverse proxy for mini app
- PM2 for bot process management

## Data Model (SQLite)

```sql
CREATE TABLE users (
  tg_id INTEGER PRIMARY KEY,
  username TEXT,
  display_name TEXT,
  points INTEGER DEFAULT 0,
  wins INTEGER DEFAULT 0,
  losses INTEGER DEFAULT 0,
  streak INTEGER DEFAULT 0,
  best_streak INTEGER DEFAULT 0,
  total_points_earned INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE rounds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id INTEGER NOT NULL,
  coin TEXT NOT NULL,
  open_price REAL NOT NULL,
  close_price REAL,
  duration_sec INTEGER DEFAULT 60,
  status TEXT DEFAULT 'open',  -- open | closed | resolved
  winning_side TEXT,           -- up | down | tie
  up_count INTEGER DEFAULT 0,
  down_count INTEGER DEFAULT 0,
  started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  resolved_at DATETIME
);

CREATE TABLE picks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  round_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  side TEXT NOT NULL,           -- up | down
  picked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  points_earned INTEGER DEFAULT 0,
  FOREIGN KEY (round_id) REFERENCES rounds(id),
  UNIQUE(round_id, user_id)
);

CREATE TABLE groups (
  group_id INTEGER PRIMARY KEY,
  title TEXT,
  auto_interval INTEGER,       -- minutes, null = manual only
  active INTEGER DEFAULT 1,
  rounds_played INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

## Build Plan (5 days)

### Day 1: Bot + Game Engine
- [ ] grammY bot scaffold, register with BotFather
- [ ] `/call` command → random coin → fetch price from HL → post game card
- [ ] Pick collection (UP/DOWN inline buttons on message)
- [ ] Timer + resolution logic (fetch close price, determine winner)
- [ ] Results message with winner list

### Day 2: Database + Points
- [ ] SQLite schema + data access layer
- [ ] Points calculation (split pool, streak bonuses)
- [ ] User stats tracking (wins, losses, streaks)
- [ ] `/leaderboard` and `/stats` commands
- [ ] Per-group leaderboard in results message

### Day 3: Mini App UI
- [ ] WebApp HTML/CSS/JS — coin display, timer, buttons
- [ ] Live player count per side
- [ ] Results screen with animations
- [ ] TG WebApp SDK integration (user auth, theme)
- [ ] nginx config for serving mini app

### Day 4: Auto Mode + Ads
- [ ] `/auto` command for recurring rounds
- [ ] Auto-round scheduler (setInterval per group)
- [ ] Ad SDK integration (Monetag/PropellerAds)
- [ ] Interstitial between rounds in mini app

### Day 5: Polish + Deploy
- [ ] "Add to your group" share button
- [ ] Edge cases (empty rounds, single player, bot removed from group)
- [ ] Error handling + logging
- [ ] PM2 deploy + test in real group
- [ ] BotFather description, profile pic, about text

## TON Grant Situation

### Old Questbook Program: CLOSED
The $50K ad credit grant via Questbook is **completed/closed** as of May 2025.

### New Program: "Champion Grants" (May 2025+)
TON Foundation shifted to a new model focused on high-impact teams:
- **Five verticals**: GameFi, Payments, TG In-App Economy, Simplified DeFi, AI
- CALLS fits **GameFi** + **TG In-App Economy** + **AI** (if we add AI commentary later)
- Support includes: dev grants, audits, user incentives, **traffic support via TG**
- Apply via **TON Builders Portal**: https://builders.ton.org

### Other Growth Levers
- **Telegram Apps Center listing**: Apply at builders.ton.org for visibility in TG's app directory
- **Featured placement**: Apply for banner/featured spots in Apps Center
- **Verification**: Fast-track bot verification for credibility
- All free to apply, just need a working product

### Realistic Assessment
- Champion Grants target teams with **existing momentum** — need to show traction first
- Strategy: build MVP → get organic users → apply with real numbers
- The Apps Center listing is probably more immediately valuable than a grant
- Organic viral growth (game spreading through groups) may outpace any paid acquisition anyway

## Growth Strategy (No Grant Needed)
1. Dog food in Don's groups + friends' groups
2. Post on CT via @GsDailyAlpha and @ClawdG9699
3. Apply for Telegram Apps Center listing (free)
4. "Add CALLS to your group" viral loop does the rest
5. Once 10K+ users, apply for Champion Grant with real metrics
6. Crypto trading groups are the perfect initial audience — they LIVE for price predictions

## Open Questions
- Bot name: @CallsGameBot? @CallsBot? Need to check availability
- Min players per round: 2? Or allow solo play for empty groups?
- Coin selection: top 50 by OI, or let it include some mid-caps for variety?
- Point-to-anything conversion later? Or purely vanity/status?
- Ad provider: Monetag vs PropellerAds — need to compare TG mini app support + CPMs
