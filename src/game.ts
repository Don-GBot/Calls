import {
  insertUser, getUser, updateUserStats,
  insertRound, getRound, getActiveRound, resolveRound, closeRound,
  insertPick, getPicksForRound, updatePickPoints,
  upsertGroup, incrementGroupRounds, getRoundCounts
} from "./db";
import { getRandomCoin, getPrice, formatPrice } from "./prices";

const POINTS_PER_ROUND = 100;
const STREAK_MULTIPLIERS: Record<number, number> = {
  3: 2,
  5: 3,
  10: 5,
  20: 10,
};

export interface RoundInfo {
  id: number;
  groupId: number;
  coin: string;
  openPrice: number;
  durationSec: number;
}

export interface RoundResult {
  roundId: number;
  coin: string;
  openPrice: number;
  closePrice: number;
  winningSide: "up" | "down" | "tie";
  priceChange: number;
  priceChangePct: number;
  winners: Array<{ userId: number; username: string; displayName: string; points: number; streak: number }>;
  losers: Array<{ userId: number; username: string; displayName: string }>;
  upCount: number;
  downCount: number;
}

function getStreakMultiplier(streak: number): number {
  let mult = 1;
  for (const [threshold, m] of Object.entries(STREAK_MULTIPLIERS)) {
    if (streak >= parseInt(threshold)) mult = m;
  }
  return mult;
}

export async function startRound(groupId: number, groupTitle: string, durationSec = 60): Promise<RoundInfo | null> {
  // Check for existing active round in this group
  const existing = getActiveRound.get(groupId) as any;
  if (existing) return null;

  // Register group
  upsertGroup.run(groupId, groupTitle);

  const coin = getRandomCoin();
  const openPrice = await getPrice(coin);

  const result = insertRound.run(groupId, coin, openPrice, durationSec);
  const roundId = Number(result.lastInsertRowid);

  return {
    id: roundId,
    groupId,
    coin,
    openPrice,
    durationSec,
  };
}

export function registerPick(roundId: number, userId: number, username: string, displayName: string, side: "up" | "down"): boolean {
  // Ensure user exists
  insertUser.run(userId, username, displayName);

  // Check round is still open
  const round = getRound.get(roundId) as any;
  if (!round || round.status !== "open") return false;

  // Insert pick (UNIQUE constraint prevents duplicates)
  const result = insertPick.run(roundId, userId, side);
  return result.changes > 0;
}

export async function resolveRoundById(roundId: number): Promise<RoundResult | null> {
  const round = getRound.get(roundId) as any;
  if (!round || round.status === "resolved") return null;

  // Close to prevent new picks
  closeRound.run(roundId);

  // Fetch closing price
  const closePrice = await getPrice(round.coin);
  const priceChange = closePrice - round.open_price;
  const priceChangePct = (priceChange / round.open_price) * 100;

  let winningSide: "up" | "down" | "tie";
  if (priceChange > 0) winningSide = "up";
  else if (priceChange < 0) winningSide = "down";
  else winningSide = "tie";

  // Resolve in DB
  resolveRound.run(closePrice, winningSide, roundId);
  incrementGroupRounds.run(round.group_id);

  // Get all picks
  const picks = getPicksForRound.all(roundId) as any[];

  const winners: RoundResult["winners"] = [];
  const losers: RoundResult["losers"] = [];

  // Count per side
  const counts = getRoundCounts.all(roundId) as any[];
  const upCount = counts.find((c: any) => c.side === "up")?.count || 0;
  const downCount = counts.find((c: any) => c.side === "down")?.count || 0;

  if (winningSide === "tie") {
    // Everyone gets base points on tie
    for (const pick of picks) {
      const basePoints = 10;
      updatePickPoints.run(basePoints, roundId, pick.user_id);
      const user = getUser.get(pick.user_id) as any;
      updateUserStats.run(basePoints, 0, 0, user.streak, user.best_streak, basePoints, pick.user_id);
    }
  } else {
    const winnerPicks = picks.filter(p => p.side === winningSide);
    const loserPicks = picks.filter(p => p.side !== winningSide);

    // Split points among winners
    const pointsEach = winnerPicks.length > 0 ? Math.floor(POINTS_PER_ROUND / winnerPicks.length) : 0;

    for (const pick of winnerPicks) {
      const user = getUser.get(pick.user_id) as any;
      const newStreak = (user.streak || 0) + 1;
      const mult = getStreakMultiplier(newStreak);
      const finalPoints = pointsEach * mult;

      updatePickPoints.run(finalPoints, roundId, pick.user_id);
      updateUserStats.run(finalPoints, 1, 0, newStreak, Math.max(newStreak, user.best_streak || 0), finalPoints, pick.user_id);

      winners.push({
        userId: pick.user_id,
        username: pick.username,
        displayName: pick.display_name,
        points: finalPoints,
        streak: newStreak,
      });
    }

    for (const pick of loserPicks) {
      const user = getUser.get(pick.user_id) as any;
      updateUserStats.run(0, 0, 1, 0, user.best_streak || 0, 0, pick.user_id);

      losers.push({
        userId: pick.user_id,
        username: pick.username,
        displayName: pick.display_name,
      });
    }
  }

  return {
    roundId,
    coin: round.coin,
    openPrice: round.open_price,
    closePrice,
    winningSide,
    priceChange,
    priceChangePct,
    winners,
    losers,
    upCount,
    downCount,
  };
}
