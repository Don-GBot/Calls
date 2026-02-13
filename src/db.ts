import { Database } from "bun:sqlite";
import path from "path";

const DB_PATH = path.join(__dirname, "..", "data", "calls.db");
const db = new Database(DB_PATH, { create: true });

db.run("PRAGMA journal_mode = WAL");

db.run(`
  CREATE TABLE IF NOT EXISTS users (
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
  )
`);

db.run(`
  CREATE TABLE IF NOT EXISTS rounds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_id INTEGER NOT NULL,
    coin TEXT NOT NULL,
    open_price REAL NOT NULL,
    close_price REAL,
    duration_sec INTEGER DEFAULT 60,
    status TEXT DEFAULT 'open',
    winning_side TEXT,
    up_count INTEGER DEFAULT 0,
    down_count INTEGER DEFAULT 0,
    started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    resolved_at DATETIME
  )
`);

db.run(`
  CREATE TABLE IF NOT EXISTS picks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    round_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    side TEXT NOT NULL,
    picked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    points_earned INTEGER DEFAULT 0,
    FOREIGN KEY (round_id) REFERENCES rounds(id),
    UNIQUE(round_id, user_id)
  )
`);

db.run(`
  CREATE TABLE IF NOT EXISTS groups (
    group_id INTEGER PRIMARY KEY,
    title TEXT,
    auto_interval INTEGER,
    active INTEGER DEFAULT 1,
    rounds_played INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

// Prepared statements
export const insertUser = db.prepare(`
  INSERT OR IGNORE INTO users (tg_id, username, display_name)
  VALUES (?, ?, ?)
`);

export const getUser = db.prepare(`
  SELECT * FROM users WHERE tg_id = ?
`);

export const updateUserStats = db.prepare(`
  UPDATE users SET
    points = points + ?1,
    wins = wins + ?2,
    losses = losses + ?3,
    streak = ?4,
    best_streak = MAX(best_streak, ?5),
    total_points_earned = total_points_earned + ?6
  WHERE tg_id = ?7
`);

export const insertRound = db.prepare(`
  INSERT INTO rounds (group_id, coin, open_price, duration_sec)
  VALUES (?, ?, ?, ?)
`);

export const getRound = db.prepare(`
  SELECT * FROM rounds WHERE id = ?
`);

export const getActiveRound = db.prepare(`
  SELECT * FROM rounds WHERE group_id = ? AND status = 'open' LIMIT 1
`);

export const resolveRound = db.prepare(`
  UPDATE rounds SET
    close_price = ?,
    status = 'resolved',
    winning_side = ?,
    resolved_at = datetime('now')
  WHERE id = ?
`);

export const closeRound = db.prepare(`
  UPDATE rounds SET status = 'closed' WHERE id = ?
`);

export const insertPick = db.prepare(`
  INSERT OR IGNORE INTO picks (round_id, user_id, side)
  VALUES (?, ?, ?)
`);

export const getPicksForRound = db.prepare(`
  SELECT p.*, u.username, u.display_name, u.streak
  FROM picks p JOIN users u ON p.user_id = u.tg_id
  WHERE p.round_id = ?
`);

export const updatePickPoints = db.prepare(`
  UPDATE picks SET points_earned = ? WHERE round_id = ? AND user_id = ?
`);

export const getGroupLeaderboard = db.prepare(`
  SELECT u.tg_id, u.username, u.display_name, u.points, u.wins, u.losses, u.streak, u.best_streak
  FROM picks p JOIN users u ON p.user_id = u.tg_id
  JOIN rounds r ON p.round_id = r.id
  WHERE r.group_id = ?
  GROUP BY u.tg_id
  ORDER BY u.points DESC
  LIMIT 10
`);

export const getGlobalLeaderboard = db.prepare(`
  SELECT tg_id, username, display_name, points, wins, losses, streak, best_streak
  FROM users
  ORDER BY points DESC
  LIMIT 10
`);

export const getRoundCounts = db.prepare(`
  SELECT side, COUNT(*) as count FROM picks WHERE round_id = ? GROUP BY side
`);

export const upsertGroup = db.prepare(`
  INSERT INTO groups (group_id, title) VALUES (?, ?)
  ON CONFLICT(group_id) DO UPDATE SET title = excluded.title
`);

export const setAutoInterval = db.prepare(`
  UPDATE groups SET auto_interval = ? WHERE group_id = ?
`);

export const incrementGroupRounds = db.prepare(`
  UPDATE groups SET rounds_played = rounds_played + 1 WHERE group_id = ?
`);

export default db;
