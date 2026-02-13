# CALLS ⚡

Crypto prediction game for Telegram groups. A coin drops, everyone picks UP or DOWN, price resolves live. Winning side gets points.

**[@playcallsbot](https://t.me/playcallsbot)** — add to any group to play.

## How It Works

1. Someone types `/call` in a group
2. Bot picks a random coin from Hyperliquid's top 50
3. Everyone taps 🟢 UP or 🔴 DOWN (30 second window)
4. Bot checks the real price after the timeframe
5. Winning side gets points, streaks multiply

## Features
- 🎲 Random coin from top 50 by liquidity (Hyperliquid)
- ⏱️ Variable timeframes (30s, 1m, 2m, 5m, 10m)
- 🔥 Streak multipliers (2x at 3, 3x at 5, 5x at 10, 10x at 20)
- 🏆 Group + global leaderboards
- 🏅 15 unlockable badges (First Blood → GOAT)
- 💬 Random trash talk on every result
- 🔁 Instant rematch button
- 🤖 Auto mode — run N rounds back-to-back
- 📊 Personal stats with lifetime record and win rate

## Commands

- `/call` — start a round (default 60s)
- `/call 300` — start with custom timeframe in seconds
- `/auto 5` — auto-run 5 rounds
- `/stop` — stop auto mode
- `/leaderboard` — group rankings
- `/global` — global rankings
- `/stats` — your stats + badges
- `/help` — show commands

## Setup

```bash
git clone https://github.com/Don-GBot/Calls.git
cd Calls
cp .env.example .env
# Edit .env with your bot token from @BotFather
bun install
bun start
```

For production, use PM2:
```bash
pm2 start "bun run src/bot.ts" --name calls-bot
```

## Stack
- [Bun](https://bun.sh) runtime
- [grammY](https://grammy.dev) bot framework
- bun:sqlite for storage
- [Hyperliquid](https://hyperliquid.xyz) public API for live prices

## License
MIT
