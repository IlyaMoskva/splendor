/**
 * Core types for Splendor.
 *
 * Design principles:
 *  - The state is plain serializable data (no class instances, no Maps/Sets).
 *    This makes it trivially network-transferable and easy to snapshot for the bot.
 *  - All mutations happen via the reducer; structures here are conceptually immutable.
 *  - Hidden information (other players' reserved cards) is handled at the view layer,
 *    not by stripping fields here.
 */

// --- Gems -----------------------------------------------------------------

/** The five gem colors used to pay for cards. */
export type GemColor = 'diamond' | 'sapphire' | 'emerald' | 'ruby' | 'onyx';

/** Gold is a wildcard chip; it cannot be a card's bonus color. */
export type ChipColor = GemColor | 'gold';

export const GEM_COLORS: readonly GemColor[] = [
  'diamond',
  'sapphire',
  'emerald',
  'ruby',
  'onyx',
] as const;

export const CHIP_COLORS: readonly ChipColor[] = [...GEM_COLORS, 'gold'] as const;

/**
 * A bag of chips/gems keyed by color. Missing keys mean zero.
 * Used both for piles on the table and for player holdings.
 */
export type ChipBag = Partial<Record<ChipColor, number>>;

/** Same shape but restricted to gem colors (used for card costs and bonuses). */
export type GemBag = Partial<Record<GemColor, number>>;

// --- Cards & Nobles -------------------------------------------------------

/** Card tier: 1 (cheap, 0–1 points), 2 (mid), 3 (expensive, high points). */
export type Tier = 1 | 2 | 3;

export interface Card {
  /** Stable unique id, e.g. "t1-d-0" — used for network sync and React keys. */
  readonly id: string;
  readonly tier: Tier;
  /** The bonus color this card provides as a permanent discount. */
  readonly bonus: GemColor;
  /** Prestige points awarded when bought (0–5). */
  readonly points: number;
  /** Cost in gems; gold may substitute any color at purchase time. */
  readonly cost: GemBag;
}

export interface Noble {
  readonly id: string;
  /** Bonus-color requirements (e.g. { diamond: 4, sapphire: 4 }). */
  readonly requirement: GemBag;
  /** Always 3 in the base game, but kept as a field for variants. */
  readonly points: number;
}

// --- Players --------------------------------------------------------------

export interface Player {
  readonly id: string;
  readonly name: string;
  /** Chips currently held (includes gold). */
  readonly chips: ChipBag;
  /** Cards bought and placed face-up — these give bonuses and points. */
  readonly bought: Card[];
  /** Face-down reserved cards (max 3). Hidden from opponents in the view layer. */
  readonly reserved: Card[];
  /** Nobles acquired (3 points each). */
  readonly nobles: Noble[];
}

// --- Game state -----------------------------------------------------------

export interface GameState {
  readonly players: Player[];
  /** Index into `players` whose turn it is. */
  readonly currentPlayer: number;
  /** Chip supply on the table (includes gold). */
  readonly chips: ChipBag;
  /** Face-up rows of 4 cards per tier; null means slot is empty (deck exhausted). */
  readonly rows: { readonly 1: (Card | null)[]; readonly 2: (Card | null)[]; readonly 3: (Card | null)[] };
  /** Face-down decks per tier; drawn from the top (end of array). */
  readonly decks: { readonly 1: Card[]; readonly 2: Card[]; readonly 3: Card[] };
  /** Nobles available to be earned. */
  readonly nobles: Noble[];
  /** Set once a player reaches 15 points; the round still finishes. */
  readonly lastRoundTriggeredBy: string | null;
  /** True after the last-round trigger and we've come back around to that player. */
  readonly gameOver: boolean;
  /** Player id of the winner once gameOver is true (ties resolved by fewest cards). */
  readonly winner: string | null;
  /** Monotonic move counter — useful for replay, debugging, and network ordering. */
  readonly turnNumber: number;
}

// --- Actions --------------------------------------------------------------

/**
 * A turn consists of exactly one of these actions, plus implicit follow-ups
 * (returning chips over the 10-chip limit, taking a visiting noble).
 * Follow-ups are bundled into the action where the player has a choice.
 */
export type Action =
  | TakeThreeAction
  | TakeTwoAction
  | TakeFewerAction
  | ReserveAction
  | BuyAction
  | PassAction;

/** Take 3 chips of 3 different non-gold colors. */
export interface TakeThreeAction {
  readonly kind: 'TAKE_3';
  readonly colors: [GemColor, GemColor, GemColor];
  /** Chips to return if holdings would exceed 10 after the take. */
  readonly returns?: ChipBag;
}

/** Take 2 chips of the same color (requires ≥4 in supply before taking). */
export interface TakeTwoAction {
  readonly kind: 'TAKE_2';
  readonly color: GemColor;
  readonly returns?: ChipBag;
}

/**
 * Take 1 or 2 chips of distinct colors. Only legal when the supply has
 * fewer than 3 non-empty gem colors, so the player can't take a full TAKE_3.
 * The official rule allows the player to take as many as remain available
 * up to 2 in this case.
 */
export interface TakeFewerAction {
  readonly kind: 'TAKE_FEWER';
  readonly colors: GemColor[]; // 1 or 2 distinct colors
  readonly returns?: ChipBag;
}

/**
 * Reserve a card (max 3 reserved). Either from the visible row or blind from
 * the top of a deck. Player also receives 1 gold if available.
 */
export interface ReserveAction {
  readonly kind: 'RESERVE';
  readonly source:
    | { readonly from: 'row'; readonly tier: Tier; readonly index: number }
    | { readonly from: 'deck'; readonly tier: Tier };
  readonly returns?: ChipBag;
}

/** Buy a card from the row or from your own reserve. */
export interface BuyAction {
  readonly kind: 'BUY';
  readonly source:
    | { readonly from: 'row'; readonly tier: Tier; readonly index: number }
    | { readonly from: 'reserve'; readonly cardId: string };
  /** How many gold chips to spend (player chooses, since gold is wild). */
  readonly goldSpent?: number;
  /**
   * If buying this card qualifies for multiple nobles, the player picks one.
   * Index into the current `state.nobles` array.
   */
  readonly nobleChoice?: number;
}

/**
 * Pass action. Legal only as a last resort: the player has no chips to take
 * (supply empty), no card they can buy, and no reserve slot available. In
 * practice this happens roughly once in ten thousand games.
 */
export interface PassAction {
  readonly kind: 'PASS';
}
