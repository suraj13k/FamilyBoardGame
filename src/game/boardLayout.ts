import { BoardCell, Card, Rank, Suit } from './types';

/**
 * Classic authentic 10x10 Sequence spiral board layout.
 * 4 FREE wild corners + 96 card spaces where every non-Jack card
 * (48 unique cards across 4 suits x 12 ranks) appears EXACTLY twice.
 */
export const BOARD_LAYOUT: readonly (readonly string[])[] = [
  ['FREE', '2S', '3S', '4S', '5S', '6S', '7S', '8S', '9S', 'FREE'],
  ['6C', '5C', '4C', '3C', '2C', 'AH', 'KH', 'QH', '10H', '10S'],
  ['7C', 'AS', '2D', '3D', '4D', '5D', '6D', '7D', '9H', 'QS'],
  ['8C', 'KS', '6C', '5C', '4C', '3C', '2C', '8D', '8H', 'KS'],
  ['9C', 'QS', '7C', '6H', '5H', '4H', 'AH', '9D', '7H', 'AS'],
  ['10C', '10S', '8C', '7H', '2H', '3H', 'KH', '10D', '6H', '2D'],
  ['QC', '9S', '9C', '8H', '9H', '10H', 'QH', 'QD', '5H', '3D'],
  ['KC', '8S', '10C', 'QC', 'KC', 'AC', 'AD', 'KD', '4H', '4D'],
  ['AC', '7S', '6S', '5S', '4S', '3S', '2S', '2H', '3H', '5D'],
  ['FREE', 'AD', 'KD', 'QD', '10D', '9D', '8D', '7D', '6D', 'FREE'],
];

export const SUIT_SYMBOLS: Record<Suit, string> = {
  S: '♠',
  H: '♥',
  D: '♦',
  C: '♣',
};

export const SUIT_NAMES: Record<Suit, string> = {
  S: 'Spades',
  H: 'Hearts',
  D: 'Diamonds',
  C: 'Clubs',
};

export const ALL_SUITS: Suit[] = ['S', 'H', 'D', 'C'];
export const ALL_RANKS: Rank[] = [
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
  'A',
];

export function isRedSuit(suit: Suit): boolean {
  return suit === 'H' || suit === 'D';
}

export function parseCardCode(code: string): { rank: Rank; suit: Suit } | null {
  if (code === 'FREE' || code.length < 2) return null;
  const suit = code[code.length - 1] as Suit;
  const rank = code.slice(0, -1) as Rank;
  return { rank, suit };
}

export function formatCardLabel(code: string): string {
  if (code === 'FREE') return 'FREE';
  const parsed = parseCardCode(code);
  if (!parsed) return code;
  return `${parsed.rank}${SUIT_SYMBOLS[parsed.suit]}`;
}

/**
 * Two-Eyed Jacks (J♣, J♦): Wild — place chip on any open space.
 */
export function isTwoEyedJack(cardCode: string): boolean {
  return cardCode === 'JC' || cardCode === 'JD';
}

/**
 * One-Eyed Jacks (J♠, J♥): Remove any unlocked opponent chip.
 */
export function isOneEyedJack(cardCode: string): boolean {
  return cardCode === 'JS' || cardCode === 'JH';
}

export function isJack(cardCode: string): boolean {
  return isTwoEyedJack(cardCode) || isOneEyedJack(cardCode);
}

export function createInitialBoard(): BoardCell[][] {
  return BOARD_LAYOUT.map((rowArr, row) =>
    rowArr.map((cardCode, col) => ({
      row,
      col,
      cardCode,
      isFreeCorner: cardCode === 'FREE',
      chipTeam: null,
      lockedByTeam: null,
    }))
  );
}

export function createDoubleDeck(): Card[] {
  const deck: Card[] = [];
  for (let deckNum = 1; deckNum <= 2; deckNum++) {
    for (const suit of ALL_SUITS) {
      for (const rank of ALL_RANKS) {
        const code = `${rank}${suit}`;
        deck.push({
          id: `${code}-${deckNum}`,
          code,
          rank,
          suit,
        });
      }
    }
  }
  return shuffleCards(deck);
}

export function shuffleCards<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
