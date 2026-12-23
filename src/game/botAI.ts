import { isOneEyedJack, isTwoEyedJack } from './boardLayout';
import { getValidTargetCells, isCardDead } from './engine';
import { AuthoritativeRoomState, BoardCell, TeamId } from './types';

export type BotDecision =
  | { action: 'REPLACE_DEAD'; cardId: string }
  | { action: 'PLAY'; cardId: string; row: number; col: number }
  | { action: 'PICK_CARD' }
  | { action: 'END_TURN' }
  | { action: 'PASS_NO_MOVES' };

const DIRECTIONS: Array<[number, number]> = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

/**
 * Evaluates how strong placing `teamId` at (row, col) is for building sequences
 * or blocking opponents.
 */
function scorePlacementCell(
  board: BoardCell[][],
  row: number,
  col: number,
  teamId: TeamId
): number {
  let score = 0;

  // Center board spaces have higher strategic intersection potential
  const distFromCenter = Math.abs(row - 4.5) + Math.abs(col - 4.5);
  score += Math.max(0, 12 - distFromCenter * 1.4);

  // Bonus for being adjacent to a FREE wild corner
  if (
    (row <= 1 && col <= 1) ||
    (row <= 1 && col >= 8) ||
    (row >= 8 && col <= 1) ||
    (row >= 8 && col >= 8)
  ) {
    score += 18;
  }

  // Evaluate every 5-cell window containing (row, col)
  for (const [dr, dc] of DIRECTIONS) {
    for (let offset = -4; offset <= 0; offset++) {
      const startR = row + dr * offset;
      const startC = col + dc * offset;
      const endR = startR + dr * 4;
      const endC = startC + dc * 4;
      if (
        startR < 0 ||
        startR >= 10 ||
        startC < 0 ||
        startC >= 10 ||
        endR < 0 ||
        endR >= 10 ||
        endC < 0 ||
        endC >= 10
      ) {
        continue;
      }

      let ownCount = 0;
      let ownLockedCount = 0;
      let freeCorners = 0;
      const oppCounts = new Map<TeamId, number>();

      for (let step = 0; step < 5; step++) {
        const cr = startR + dr * step;
        const cc = startC + dc * step;
        const cell = board[cr][cc];
        if (cell.isFreeCorner) {
          freeCorners++;
        } else if (cr === row && cc === col) {
          // Hypothetical placement
        } else if (cell.chipTeam === teamId) {
          ownCount++;
          if (cell.lockedByTeam === teamId) ownLockedCount++;
        } else if (cell.chipTeam !== null) {
          oppCounts.set(cell.chipTeam, (oppCounts.get(cell.chipTeam) ?? 0) + 1);
        }
      }

      // Offensive potential (no opponent chips in this 5-cell window and <=1 already locked)
      if (oppCounts.size === 0 && ownLockedCount <= 1) {
        const totalAfter = ownCount + freeCorners + 1;
        if (totalAfter === 5) score += 12000; // Completes a sequence!
        else if (totalAfter === 4) score += 900;
        else if (totalAfter === 3) score += 220;
        else if (totalAfter === 2) score += 45;
        else score += 8;
      }

      // Defensive blocking potential (opponent has strong line with no own chips)
      if (ownCount === 0 && oppCounts.size === 1) {
        const [, oppChips] = Array.from(oppCounts.entries())[0];
        const oppTotal = oppChips + freeCorners;
        if (oppTotal === 4) score += 4200; // Must block opponent winning next turn!
        else if (oppTotal === 3) score += 480;
        else if (oppTotal === 2) score += 70;
      }
    }
  }

  return score;
}

/**
 * Evaluates how valuable removing an opponent chip at (row, col) is with a One-Eyed Jack.
 */
function scoreRemovalCell(
  board: BoardCell[][],
  row: number,
  col: number,
  myTeamId: TeamId
): number {
  const targetTeam = board[row][col].chipTeam;
  if (targetTeam === null || targetTeam === myTeamId) return -9999;

  let score = 0;
  for (const [dr, dc] of DIRECTIONS) {
    for (let offset = -4; offset <= 0; offset++) {
      const startR = row + dr * offset;
      const startC = col + dc * offset;
      const endR = startR + dr * 4;
      const endC = startC + dc * 4;
      if (
        startR < 0 ||
        startR >= 10 ||
        startC < 0 ||
        startC >= 10 ||
        endR < 0 ||
        endR >= 10 ||
        endC < 0 ||
        endC >= 10
      ) {
        continue;
      }

      let oppCount = 0;
      let otherBlockers = 0;
      let freeCorners = 0;

      for (let step = 0; step < 5; step++) {
        const cr = startR + dr * step;
        const cc = startC + dc * step;
        const cell = board[cr][cc];
        if (cell.isFreeCorner) freeCorners++;
        else if (cell.chipTeam === targetTeam) oppCount++;
        else if (cell.chipTeam !== null) otherBlockers++;
      }

      if (otherBlockers === 0) {
        const threat = oppCount + freeCorners;
        if (threat >= 4) score += 3800; // Breaks imminent 5-in-a-row!
        else if (threat === 3) score += 520;
        else if (threat === 2) score += 60;
      }
    }
  }
  return score;
}

export function chooseBotDecision(state: AuthoritativeRoomState): BotDecision {
  const currentSeat = state.seats[state.currentTurnSeatIndex];
  if (!currentSeat?.playerId) return { action: 'PASS_NO_MOVES' };

  // Handle Manual Draw sub-phase cleanly
  if (state.turnSubPhase === 'AWAITING_DRAW') {
    if (!state.hasDrawnThisTurn) {
      return { action: 'PICK_CARD' };
    }
    return { action: 'END_TURN' };
  }

  const hand = state.hands[currentSeat.playerId] ?? [];

  // In Manual Dead Card mode, replace a dead card first if available
  if (
    state.settings.deadCardMode === 'manual' &&
    !state.hasReplacedDeadCardThisTurn
  ) {
    const dead = hand.find((c) => isCardDead(c.code, state.board));
    if (dead) {
      return { action: 'REPLACE_DEAD', cardId: dead.id };
    }
  }

  let bestMove: { cardId: string; row: number; col: number; score: number } | null =
    null;

  for (const card of hand) {
    const targets = getValidTargetCells(card.code, currentSeat.teamId, state.board);
    if (targets.length === 0) continue;

    const twoEyed = isTwoEyedJack(card.code);
    const oneEyed = isOneEyedJack(card.code);

    for (const pt of targets) {
      let score = 0;
      if (oneEyed) {
        score = scoreRemovalCell(state.board, pt.row, pt.col, currentSeat.teamId);
        // Conserve One-Eyed Jacks unless disrupting a genuine threat (3+ in a row)
        score -= 340;
      } else {
        score = scorePlacementCell(state.board, pt.row, pt.col, currentSeat.teamId);
        if (twoEyed) {
          // Conserve wild Two-Eyed Jacks for finishing or critical blocking
          score -= 520;
        }
      }

      // Slight random jitter to keep bot play lively and organic
      score += Math.random() * 14;

      if (!bestMove || score > bestMove.score) {
        bestMove = { cardId: card.id, row: pt.row, col: pt.col, score };
      }
    }
  }

  if (bestMove) {
    return {
      action: 'PLAY',
      cardId: bestMove.cardId,
      row: bestMove.row,
      col: bestMove.col,
    };
  }

  return { action: 'PASS_NO_MOVES' };
}
