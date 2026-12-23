import { CompletedSequence, LeaderboardEntry, PlayerSeat, TeamId } from '../game/types';

const LEADERBOARD_KEY = 'fbg_family_leaderboard_v1';
const PREFS_KEY = 'fbg_player_prefs_v1';

export interface PlayerPrefs {
  nickname: string;
  boldCardText: boolean;
}

export function loadPlayerPrefs(): PlayerPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { nickname: '', boldCardText: false };
    const parsed = JSON.parse(raw) as Partial<PlayerPrefs>;
    return {
      nickname: typeof parsed.nickname === 'string' ? parsed.nickname : '',
      boldCardText: Boolean(parsed.boldCardText),
    };
  } catch {
    return { nickname: '', boldCardText: false };
  }
}

export function savePlayerPrefs(prefs: Partial<PlayerPrefs>): void {
  try {
    const current = loadPlayerPrefs();
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...current, ...prefs }));
  } catch {
    // ignore storage limits
  }
}

export function loadLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(LEADERBOARD_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sortLeaderboard(parsed);
  } catch {
    return [];
  }
}

function sortLeaderboard(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  return [...entries].sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    const rateA = a.gamesPlayed > 0 ? a.wins / a.gamesPlayed : 0;
    const rateB = b.gamesPlayed > 0 ? b.wins / b.gamesPlayed : 0;
    if (rateB !== rateA) return rateB - rateA;
    return b.sequencesCompleted - a.sequencesCompleted;
  });
}

export function recordGameToLeaderboard(
  seats: PlayerSeat[],
  winnerTeamId: TeamId,
  sequences: CompletedSequence[]
): LeaderboardEntry[] {
  const existing = loadLeaderboard();
  const byName = new Map<string, LeaderboardEntry>();
  for (const entry of existing) {
    byName.set(entry.nickname.toLowerCase(), { ...entry });
  }

  const now = Date.now();
  const teamSeqCounts = new Map<TeamId, number>();
  for (const seq of sequences) {
    teamSeqCounts.set(seq.teamId, (teamSeqCounts.get(seq.teamId) ?? 0) + 1);
  }

  for (const seat of seats) {
    if (!seat.playerId || !seat.nickname.trim()) continue;
    // Track human players on the family leaderboard (skip bots so family stats stay pure)
    if (seat.isBot) continue;

    const cleanName = seat.nickname.trim();
    const key = cleanName.toLowerCase();
    const prev = byName.get(key) ?? {
      nickname: cleanName,
      wins: 0,
      gamesPlayed: 0,
      sequencesCompleted: 0,
      lastPlayedAt: now,
    };

    const won = seat.teamId === winnerTeamId;
    byName.set(key, {
      ...prev,
      nickname: cleanName,
      wins: prev.wins + (won ? 1 : 0),
      gamesPlayed: prev.gamesPlayed + 1,
      sequencesCompleted:
        prev.sequencesCompleted + (teamSeqCounts.get(seat.teamId) ?? 0),
      lastPlayedAt: now,
    });
  }

  const updated = sortLeaderboard(Array.from(byName.values()));
  try {
    localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage failure
  }
  return updated;
}

export function clearLeaderboard(): void {
  try {
    localStorage.removeItem(LEADERBOARD_KEY);
  } catch {
    // ignore
  }
}
