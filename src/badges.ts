export interface Badge {
  id: string;
  name: string;
  emoji: string;
  description: string;
  check: (stats: UserStats) => boolean;
}

export interface UserStats {
  wins: number;
  losses: number;
  streak: number;
  best_streak: number;
  points: number;
  total_points_earned: number;
  rounds_played: number; // wins + losses
}

const BADGES: Badge[] = [
  // Milestones
  { id: "first_blood", name: "First Blood", emoji: "🩸", description: "Win your first round", check: s => s.wins >= 1 },
  { id: "veteran", name: "Veteran", emoji: "🎖", description: "Play 50 rounds", check: s => s.rounds_played >= 50 },
  { id: "grinder", name: "Grinder", emoji: "⚙️", description: "Play 200 rounds", check: s => s.rounds_played >= 200 },
  { id: "no_life", name: "No Life", emoji: "💀", description: "Play 1000 rounds", check: s => s.rounds_played >= 1000 },

  // Streaks
  { id: "hot_hand", name: "Hot Hand", emoji: "🔥", description: "3-win streak", check: s => s.best_streak >= 3 },
  { id: "on_fire", name: "On Fire", emoji: "🔥🔥", description: "5-win streak", check: s => s.best_streak >= 5 },
  { id: "oracle", name: "Oracle", emoji: "🔮", description: "10-win streak", check: s => s.best_streak >= 10 },
  { id: "prophet", name: "Prophet", emoji: "👁", description: "20-win streak", check: s => s.best_streak >= 20 },

  // Points
  { id: "stacker", name: "Stacker", emoji: "💰", description: "Earn 1,000 points", check: s => s.total_points_earned >= 1000 },
  { id: "whale", name: "Whale", emoji: "🐋", description: "Earn 10,000 points", check: s => s.total_points_earned >= 10000 },
  { id: "legend", name: "Legend", emoji: "👑", description: "Earn 100,000 points", check: s => s.total_points_earned >= 100000 },

  // Win rate
  { id: "sharp", name: "Sharp", emoji: "🎯", description: "60%+ win rate (min 20 rounds)", check: s => s.rounds_played >= 20 && (s.wins / s.rounds_played) >= 0.6 },
  { id: "goat", name: "GOAT", emoji: "🐐", description: "70%+ win rate (min 50 rounds)", check: s => s.rounds_played >= 50 && (s.wins / s.rounds_played) >= 0.7 },

  // Losses
  { id: "diamond_hands", name: "Diamond Hands", emoji: "💎", description: "Lose 50 rounds and keep playing", check: s => s.losses >= 50 },
  { id: "masochist", name: "Masochist", emoji: "🫠", description: "Lose 200 rounds and keep playing", check: s => s.losses >= 200 },
];

export function getUserBadges(stats: UserStats): Badge[] {
  return BADGES.filter(b => b.check(stats));
}

export function getNewBadges(oldStats: UserStats, newStats: UserStats): Badge[] {
  const oldBadges = new Set(getUserBadges(oldStats).map(b => b.id));
  return getUserBadges(newStats).filter(b => !oldBadges.has(b.id));
}

export function formatBadges(badges: Badge[]): string {
  if (badges.length === 0) return "No badges yet — keep playing!";
  return badges.map(b => `${b.emoji} ${b.name}`).join("  ");
}

export function formatBadgesList(badges: Badge[]): string {
  if (badges.length === 0) return "No badges yet — keep playing!";
  return badges.map(b => `${b.emoji} *${b.name}* — ${b.description}`).join("\n");
}
