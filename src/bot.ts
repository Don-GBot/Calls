import "./env";
import { Bot, InlineKeyboard, Context } from "grammy";
import { startRound, registerPick, resolveRoundById, RoundInfo } from "./game";
import { formatPrice } from "./prices";
import { getGroupLeaderboard, getGlobalLeaderboard, getUser, setAutoInterval, getRoundCounts, getRound, getActiveRound } from "./db";
import { getTrashTalk } from "./trash-talk";
import { getUserBadges, getNewBadges, formatBadges, formatBadgesList, type UserStats } from "./badges";

const BOT_TOKEN = process.env.CALLS_BOT_TOKEN;
if (!BOT_TOKEN) {
  console.error("CALLS_BOT_TOKEN env var required");
  process.exit(1);
}

const bot = new Bot(BOT_TOKEN);

// Track active rounds and their timers
const activeRounds = new Map<number, { roundId: number; timeout: ReturnType<typeof setTimeout>; messageId?: number }>();

// Auto-round intervals per group
const autoIntervals = new Map<number, ReturnType<typeof setInterval>>();

// --- COMMANDS ---

bot.command("call", async (ctx) => {
  if (!ctx.chat || ctx.chat.type === "private") {
    return ctx.reply("CALLS works in group chats! Add me to a group to play.");
  }
  const args = ctx.match?.trim();
  const duration = args ? parseInt(args) : 60;
  const validDurations = [30, 60, 120, 300, 600];
  const finalDuration = validDurations.includes(duration) ? duration : 60;
  await launchRound(ctx, finalDuration);
});

bot.command("leaderboard", async (ctx) => {
  if (!ctx.chat) return;
  const groupId = ctx.chat.id;
  const rows = getGroupLeaderboard.all(groupId) as any[];

  if (rows.length === 0) {
    return ctx.reply("No games played in this group yet! Type /call to start.");
  }

  let text = "🏆 *Group Leaderboard*\n\n";
  rows.forEach((r: any, i: number) => {
    const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`;
    const name = r.display_name || r.username || `User ${r.tg_id}`;
    const streakStr = r.streak >= 3 ? ` 🔥${r.streak}` : "";
    text += `${medal} *${escMd(name)}*: ${r.points} pts (${r.wins}W/${r.losses}L)${streakStr}\n`;
  });

  return ctx.reply(text, { parse_mode: "Markdown" });
});

bot.command("stats", async (ctx) => {
  if (!ctx.from) return;
  const user = getUser.get(ctx.from.id) as any;
  if (!user) return ctx.reply("You haven't played yet! Join a round with /call");

  const totalRounds = user.wins + user.losses;
  const winRate = totalRounds > 0
    ? ((user.wins / totalRounds) * 100).toFixed(1)
    : "0";
  const streakStr = user.streak >= 3 ? `🔥 ${user.streak} streak!` : "";

  const stats: UserStats = {
    wins: user.wins,
    losses: user.losses,
    streak: user.streak,
    best_streak: user.best_streak,
    points: user.points,
    total_points_earned: user.total_points_earned,
    rounds_played: totalRounds,
  };
  const badges = getUserBadges(stats);

  const text = [
    `📊 *${user.display_name || user.username || "Your"}'s Stats*`,
    ``,
    `💰 *${user.total_points_earned.toLocaleString()}* lifetime points`,
    `📍 *${user.points.toLocaleString()}* current points`,
    ``,
    `Rounds: *${totalRounds}*`,
    `Wins: *${user.wins}* | Losses: *${user.losses}*`,
    `Win Rate: *${winRate}%*`,
    `Current Streak: *${user.streak}* ${streakStr}`,
    `Best Streak: *${user.best_streak}*`,
    ``,
    `*Badges (${badges.length}):*`,
    formatBadgesList(badges),
  ].join("\n");

  return ctx.reply(text, { parse_mode: "Markdown" });
});

bot.command("auto", async (ctx) => {
  if (!ctx.chat || ctx.chat.type === "private") return;

  // Check if user is admin
  const member = await ctx.getChatMember(ctx.from!.id);
  if (!["creator", "administrator"].includes(member.status)) {
    return ctx.reply("Only admins can set auto mode.");
  }

  const args = ctx.match?.trim();
  const minutes = args ? parseInt(args) : 30;

  if (isNaN(minutes) || minutes < 5 || minutes > 1440) {
    return ctx.reply("Usage: /auto [minutes] (5-1440, default 30)");
  }

  const groupId = ctx.chat.id;

  // Clear existing interval
  if (autoIntervals.has(groupId)) {
    clearInterval(autoIntervals.get(groupId)!);
  }

  setAutoInterval.run(minutes, groupId);

  // Set new interval
  const interval = setInterval(() => {
    launchRound(ctx).catch(console.error);
  }, minutes * 60 * 1000);

  autoIntervals.set(groupId, interval);
  return ctx.reply(`⚡ Auto mode: new round every ${minutes} minutes.`);
});

bot.command("stop", async (ctx) => {
  if (!ctx.chat || ctx.chat.type === "private") return;

  const member = await ctx.getChatMember(ctx.from!.id);
  if (!["creator", "administrator"].includes(member.status)) {
    return ctx.reply("Only admins can stop auto mode.");
  }

  const groupId = ctx.chat.id;
  if (autoIntervals.has(groupId)) {
    clearInterval(autoIntervals.get(groupId)!);
    autoIntervals.delete(groupId);
    setAutoInterval.run(null, groupId);
    return ctx.reply("Auto mode stopped.");
  }
  return ctx.reply("Auto mode wasn't running.");
});

bot.command("start", async (ctx) => {
  if (ctx.chat?.type === "private") {
    return ctx.reply(
      "⚡ *CALLS* — Group Crypto Prediction Game\n\n" +
      "Add me to a group chat, then type /call to start a round\\!\n\n" +
      "A random coin appears, everyone picks UP or DOWN, " +
      "and the winning side earns points\\. Simple\\.\n\n" +
      "*Commands:*\n" +
      "/call — Start a round\n" +
      "/auto \\[min\\] — Auto rounds \\(e\\.g\\. /auto 30\\)\n" +
      "/stop — Stop auto rounds\n" +
      "/leaderboard — Group rankings\n" +
      "/stats — Your stats\n" +
      "/global — Global rankings",
      {
        parse_mode: "MarkdownV2",
        reply_markup: new InlineKeyboard()
          .url("Add to Group", `https://t.me/${bot.botInfo.username}?startgroup=true`)
      }
    );
  }
});

bot.command("global", async (ctx) => {
  const rows = getGlobalLeaderboard.all() as any[];
  if (rows.length === 0) return ctx.reply("No players yet!");

  let text = "🌍 *Global Leaderboard*\n\n";
  rows.forEach((r: any, i: number) => {
    const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`;
    const name = r.display_name || r.username || `User`;
    const streakStr = r.streak >= 3 ? ` 🔥${r.streak}` : "";
    const winRate = r.wins + r.losses > 0 ? ((r.wins / (r.wins + r.losses)) * 100).toFixed(0) : "0";
    text += `${medal} *${escMd(name)}* — ${r.points} pts (${winRate}% WR)${streakStr}\n`;
  });

  return ctx.reply(text, { parse_mode: "Markdown" });
});

bot.command("help", async (ctx) => {
  return ctx.reply(
    "⚡ *CALLS* — Commands\n\n" +
    "/call — Start a prediction round\n" +
    "/auto [min] — Auto rounds (e.g. /auto 30)\n" +
    "/stop — Stop auto rounds\n" +
    "/leaderboard — This group's rankings\n" +
    "/global — Global rankings\n" +
    "/stats — Your personal stats\n" +
    "/help — This message",
    { parse_mode: "Markdown" }
  );
});

// --- BOT ADDED TO GROUP ---

bot.on("my_chat_member", async (ctx) => {
  const update = ctx.myChatMember;
  if (
    update.new_chat_member.status === "member" ||
    update.new_chat_member.status === "administrator"
  ) {
    if (update.chat.type === "group" || update.chat.type === "supergroup") {
      await bot.api.sendMessage(
        update.chat.id,
        "⚡ *CALLS* is here\\!\n\n" +
        "Type /call to start a crypto prediction round\\.\n" +
        "Everyone picks UP or DOWN — winning side gets points\\.\n\n" +
        "Use /auto 30 to run rounds automatically every 30 min\\.",
        { parse_mode: "MarkdownV2" }
      );
    }
  }
});

// --- CALLBACK QUERIES (UP/DOWN picks) ---

bot.callbackQuery(/^pick:(up|down):(\d+)$/, async (ctx) => {
  const match = ctx.callbackQuery.data.match(/^pick:(up|down):(\d+)$/)!;
  const side = match[1] as "up" | "down";
  const roundId = parseInt(match[2]);
  const user = ctx.from;

  const displayName = [user.first_name, user.last_name].filter(Boolean).join(" ");
  const success = registerPick(roundId, user.id, user.username || "", displayName, side);

  if (success) {
    const emoji = side === "up" ? "📈" : "📉";
    await ctx.answerCallbackQuery({ text: `${emoji} You picked ${side.toUpperCase()}!` });

    // Update the message with live counts
    try {
      const counts = getRoundCounts.all(roundId) as any[];
      const upCount = counts.find((c: any) => c.side === "up")?.count || 0;
      const downCount = counts.find((c: any) => c.side === "down")?.count || 0;
      const round = getRound.get(roundId) as any;

      if (round && ctx.callbackQuery.message) {
        const keyboard = new InlineKeyboard()
          .text(`📈 UP (${upCount})`, `pick:up:${roundId}`)
          .text(`📉 DOWN (${downCount})`, `pick:down:${roundId}`);

        await ctx.editMessageText(
          `⚡ *CALLS* — Make your call\\!\n\n` +
          `🪙 *${escMdV2(round.coin)}*\n` +
          `💰 *$${escMdV2(formatPrice(round.open_price))}*\n\n` +
          `⏱ Round in progress\\.\\.\\.\n\n` +
          `📈 UP: ${upCount}  \\|  📉 DOWN: ${downCount}`,
          { parse_mode: "MarkdownV2", reply_markup: keyboard }
        );
      }
    } catch (e) {
      // Edit may fail if too many rapid updates, ignore
    }
  } else {
    await ctx.answerCallbackQuery({ text: "Already picked or round closed!", show_alert: false });
  }
});

// --- REMATCH ---

bot.callbackQuery(/^rematch:(\d+)$/, async (ctx) => {
  const match = ctx.callbackQuery.data.match(/^rematch:(\d+)$/)!;
  const duration = parseInt(match[1]);
  await ctx.answerCallbackQuery({ text: "Starting new round!" });
  await launchRound(ctx, duration);
});

// --- GAME FLOW ---

async function launchRound(ctx: Context, durationSec = 60) {
  const chat = ctx.chat!;
  const groupId = chat.id;
  const groupTitle = "title" in chat ? chat.title || "Group" : "Group";

  // Check for active round first
  const existing = getActiveRound.get(groupId) as any;
  if (existing) {
    return ctx.reply("A round is already active in this group! Wait for it to finish.");
  }

  // Coin reveal animation
  const teaser = await ctx.reply("🎰 *Picking a coin\\.\\.\\.*", { parse_mode: "MarkdownV2" });

  const round = await startRound(groupId, groupTitle, durationSec);
  if (!round) {
    await bot.api.deleteMessage(groupId, teaser.message_id).catch(() => {});
    return ctx.reply("Something went wrong starting the round. Try again!");
  }

  // Suspense
  await new Promise(r => setTimeout(r, 1500));
  try {
    await bot.api.editMessageText(groupId, teaser.message_id, `🎰 *${escMdV2(round.coin)}\\!*`, { parse_mode: "MarkdownV2" });
  } catch (e) {}
  await new Promise(r => setTimeout(r, 1000));

  const durationLabel = durationSec >= 60 ? `${durationSec / 60} min` : `${durationSec}s`;

  const keyboard = new InlineKeyboard()
    .text("📈 UP", `pick:up:${round.id}`)
    .text("📉 DOWN", `pick:down:${round.id}`);

  const msg = await ctx.reply(
    `⚡ *CALLS* — Make your call\\!\n\n` +
    `🪙 *${escMdV2(round.coin)}*\n` +
    `💰 *$${escMdV2(formatPrice(round.openPrice))}*\n\n` +
    `⏱ ${escMdV2(durationLabel)} — will it go UP or DOWN?\n\n` +
    `📈 UP: 0  \\|  📉 DOWN: 0`,
    {
      parse_mode: "MarkdownV2",
      reply_markup: keyboard,
    }
  );

  // Countdown warnings
  if (round.durationSec >= 30) {
    setTimeout(async () => {
      try {
        const counts = getRoundCounts.all(round.id) as any[];
        const upCount = counts.find((c: any) => c.side === "up")?.count || 0;
        const downCount = counts.find((c: any) => c.side === "down")?.count || 0;
        const total = upCount + downCount;

        const keyboard = new InlineKeyboard()
          .text(`📈 UP (${upCount})`, `pick:up:${round.id}`)
          .text(`📉 DOWN (${downCount})`, `pick:down:${round.id}`);

        await bot.api.editMessageText(
          groupId,
          msg.message_id,
          `⚡ *CALLS* — Make your call\\!\n\n` +
          `🪙 *${escMdV2(round.coin)}*\n` +
          `💰 *$${escMdV2(formatPrice(round.openPrice))}*\n\n` +
          `⏱ *30 seconds left\\!* ${total === 0 ? "No picks yet\\!" : `${total} player${total > 1 ? "s" : ""} in`}\n\n` +
          `📈 UP: ${upCount}  \\|  📉 DOWN: ${downCount}`,
          { parse_mode: "MarkdownV2", reply_markup: keyboard }
        );
      } catch (e) {}
    }, (round.durationSec - 30) * 1000);
  }

  if (round.durationSec >= 15) {
    setTimeout(async () => {
      try {
        const counts = getRoundCounts.all(round.id) as any[];
        const upCount = counts.find((c: any) => c.side === "up")?.count || 0;
        const downCount = counts.find((c: any) => c.side === "down")?.count || 0;
        const total = upCount + downCount;

        const keyboard = new InlineKeyboard()
          .text(`📈 UP (${upCount})`, `pick:up:${round.id}`)
          .text(`📉 DOWN (${downCount})`, `pick:down:${round.id}`);

        await bot.api.editMessageText(
          groupId,
          msg.message_id,
          `⚡ *CALLS* — Make your call\\!\n\n` +
          `🪙 *${escMdV2(round.coin)}*\n` +
          `💰 *$${escMdV2(formatPrice(round.openPrice))}*\n\n` +
          `🚨 *10 SECONDS\\!* Last chance\\!\n\n` +
          `📈 UP: ${upCount}  \\|  📉 DOWN: ${downCount}`,
          { parse_mode: "MarkdownV2", reply_markup: keyboard }
        );
      } catch (e) {}
    }, (round.durationSec - 10) * 1000);
  }

  // Set timer to resolve
  const timeout = setTimeout(async () => {
    try {
      const result = await resolveRoundById(round.id);
      activeRounds.delete(groupId);

      if (!result) return;

      // Nobody played
      if (result.winners.length === 0 && result.losers.length === 0) {
        try {
          await bot.api.editMessageText(
            groupId,
            msg.message_id,
            `⚡ *${escMdV2(result.coin)}* — No one played\\! Type /call to try again\\.`,
            { parse_mode: "MarkdownV2" }
          );
        } catch (e) {}
        return;
      }

      const arrow = result.priceChange >= 0 ? "📈" : "📉";
      const changePct = result.priceChangePct >= 0
        ? `+${result.priceChangePct.toFixed(3)}%`
        : `${result.priceChangePct.toFixed(3)}%`;

      const sideEmoji = result.winningSide === "up" ? "📈" : result.winningSide === "down" ? "📉" : "🤝";
      const total = result.upCount + result.downCount;

      let text = `⚡ *${result.coin}* — RESULTS\n\n`;
      text += `${arrow} $${formatPrice(result.openPrice)} → $${formatPrice(result.closePrice)} (${changePct})\n\n`;
      
      if (result.winningSide === "tie") {
        text += `🤝 *TIE* — Price unchanged! Everyone gets points.\n\n`;
      } else {
        text += `${sideEmoji} *${result.winningSide.toUpperCase()} wins!*\n\n`;
      }

      text += `📈 ${result.upCount}  vs  📉 ${result.downCount}  (${total} players)\n\n`;

      if (result.winners.length > 0) {
        for (const w of result.winners.slice(0, 8)) {
          const name = w.displayName || w.username || "Anon";
          const streakStr = w.streak >= 3 ? ` 🔥${w.streak}` : "";
          text += `  ✅ ${name} +${w.points}${streakStr}\n`;
        }
        if (result.winners.length > 8) {
          text += `  ...+${result.winners.length - 8} more winners\n`;
        }
      }

      if (result.losers.length > 0 && result.losers.length <= 5) {
        text += `\n`;
        for (const l of result.losers) {
          const name = l.displayName || l.username || "Anon";
          text += `  ❌ ${name}\n`;
        }
      } else if (result.losers.length > 5) {
        text += `\n  ❌ ${result.losers.length} wrong callers\n`;
      }
      
      // Tag top winner
      if (result.winners.length > 0) {
        const top = result.winners[0];
        if (top.username) {
          text += `\n👑 @${top.username} with the best call!`;
        }
      }

      // Trash talk
      text += `\n\n${getTrashTalk(result.coin, result.winningSide)}`;

      // Check for new badges
      const badgeAlerts: string[] = [];
      for (const w of result.winners) {
        const user = getUser.get(w.userId) as any;
        if (user) {
          const stats: UserStats = {
            wins: user.wins,
            losses: user.losses,
            streak: user.streak,
            best_streak: user.best_streak,
            points: user.points,
            total_points_earned: user.total_points_earned,
            rounds_played: user.wins + user.losses,
          };
          // Check what badges they had before this win
          const prevStats = { ...stats, wins: stats.wins - 1, rounds_played: stats.rounds_played - 1, streak: stats.streak - 1, best_streak: Math.max(stats.best_streak, stats.streak - 1) };
          const newBadges = getNewBadges(prevStats, stats);
          for (const badge of newBadges) {
            const name = w.displayName || w.username || "Someone";
            badgeAlerts.push(`${badge.emoji} *${name}* unlocked *${badge.name}*! — ${badge.description}`);
          }
        }
      }

      if (badgeAlerts.length > 0) {
        text += `\n\n${badgeAlerts.join("\n")}`;
      }

      const resultKeyboard = new InlineKeyboard()
        .text("🔄 Rematch!", `rematch:${round.duration_sec || 60}`)
        .row()
        .url("Add CALLS to your group", `https://t.me/${bot.botInfo.username}?startgroup=true`);

      await bot.api.sendMessage(groupId, text, {
        parse_mode: "Markdown",
        reply_markup: resultKeyboard,
      });

      // Edit original message to show it's closed
      try {
        await bot.api.editMessageText(
          groupId,
          msg.message_id,
          `⚡ *CALLS* — Round ended\\!\n\n` +
          `Coin: *${escMdV2(result.coin)}*\n` +
          `${arrow} $${escMdV2(formatPrice(result.openPrice))} → $${escMdV2(formatPrice(result.closePrice))} \\(${escMdV2(changePct)}\\)`,
          { parse_mode: "MarkdownV2" }
        );
      } catch (e) {
        // Message might be too old to edit, ignore
      }
    } catch (err) {
      console.error("Error resolving round:", err);
    }
  }, round.durationSec * 1000);

  activeRounds.set(groupId, { roundId: round.id, timeout, messageId: msg.message_id });
}

// --- HELPERS ---

function escMd(text: string): string {
  return text.replace(/[_*[\]()~`>#+\-=|{}.!]/g, "\\$&");
}

function escMdV2(text: string): string {
  return text.replace(/[_*[\]()~`>#+\-=|{}.!]/g, "\\$&");
}

// --- START ---

// Clean up stale rounds on startup (from crashes)
import db from "./db";
const stale = db.prepare("UPDATE rounds SET status = 'resolved', winning_side = 'tie' WHERE status IN ('open', 'closed')").run();
if (stale.changes > 0) {
  console.log(`Cleaned up ${stale.changes} stale round(s) from previous crash`);
}

bot.catch((err) => {
  console.error("Bot error:", err);
});

bot.start({
  onStart: (info) => {
    console.log(`⚡ CALLS bot started as @${info.username}`);
  },
});
