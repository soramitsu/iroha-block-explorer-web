/**
 * Model of the simplified block round the "How Iroha makes a block" page animates:
 * seven peers, one chain, no lanes and no failures. Everything here is deterministic,
 * so each frame of the animation is a pure function of the phase, its progress and
 * this state.
 */

/** Peers in the illustrated network. */
export const PEERS = 7;
/** Faulty peers the network tolerates: `n = 3f + 1`. */
export const FAULTS = (PEERS - 1) / 3;
/** Votes a certificate needs: `q = n − f`. */
export const QUORUM = PEERS - FAULTS;
/** The peer the wallet submits to (Peer 6 in the captions). */
export const ENTRY_PEER = 5;
/** Transactions a block takes from the leader's queue in this illustration. */
export const BLOCK_SLOTS = 4;
/** Blocks kept in the illustrated chain panel, newest first. */
export const CHAIN_LENGTH = 4;
/** Every this many blocks, the round shows an idle pause with empty queues. */
export const IDLE_EVERY = 3;
/** Account names in the illustrated world state. */
export const ACCOUNTS = ['Alice', 'Bob', 'Carol'] as const;
export type AccountName = (typeof ACCOUNTS)[number];

/** The animation's steps, in order within one block. */
export const ROUND_PHASES = [
  'sign',
  'gossip',
  'build',
  'propose',
  'execute',
  'prepare',
  'prepareCert',
  'commit',
  'commitCert',
  'final',
  'rotate',
] as const;
export type RoundPhase = (typeof ROUND_PHASES)[number] | 'idle';

/** The eight stages shown on the progress rail. */
export const ROUND_STAGES = ['sign', 'share', 'build', 'propose', 'execute', 'prepare', 'commit', 'apply'] as const;
export type RoundStage = (typeof ROUND_STAGES)[number];

const STAGE_OF_PHASE: Readonly<Record<RoundPhase, number | null>> = {
  idle: null,
  sign: 0,
  gossip: 1,
  build: 2,
  propose: 3,
  execute: 4,
  prepare: 5,
  prepareCert: 5,
  commit: 6,
  commitCert: 6,
  final: 7,
  rotate: null,
};

/** Rail stage a phase belongs to, or `null` between blocks. */
export function stageOf(phase: RoundPhase): number | null {
  return STAGE_OF_PHASE[phase];
}

/** Animation time of each phase before its caption's reading time, in milliseconds. */
export const PHASE_DURATION_MS: Readonly<Record<RoundPhase, number>> = {
  idle: 2200,
  sign: 1600,
  gossip: 1600,
  build: 1500,
  propose: 1600,
  execute: 1400,
  prepare: 2200,
  prepareCert: 1600,
  commit: 2200,
  commitCert: 1600,
  final: 1800,
  rotate: 1300,
};

function peerIndex(value: number): number {
  return ((value % PEERS) + PEERS) % PEERS;
}

/** The leader that builds the block at `height`; the role moves one peer per block. */
export function leaderOf(height: number): number {
  return peerIndex(height);
}

/** The `QUORUM` peers that vote on the block at `height`, starting with its leader. */
export function votingPeers(height: number): number[] {
  const leader = leaderOf(height);
  return Array.from({ length: QUORUM }, (_, offset) => peerIndex(leader + offset));
}

/** The peer that collects the votes on the block at `height`: the last voting peer. */
export function collectorOf(height: number): number {
  return peerIndex(leaderOf(height) + QUORUM - 1);
}

/** Whether `peer` stands by for the block at `height`: it votes only if a voter fails. */
export function isStandby(height: number, peer: number): boolean {
  return !votingPeers(height).includes(peerIndex(peer));
}

/** The phases of the next block; every `IDLE_EVERY` blocks it starts with an idle pause. */
export function cyclePhases(blocksMade: number): RoundPhase[] {
  const showIdle = blocksMade > 0 && blocksMade % IDLE_EVERY === 0;
  return showIdle ? ['idle', ...ROUND_PHASES] : [...ROUND_PHASES];
}

export interface Payment {
  from: AccountName
  to: AccountName
  amount: number
}

export interface ChainEntry {
  height: number
  transactions: number
}

export interface RoundState {
  /** Height of the block being made. */
  height: number
  /** Blocks finalized since the illustration started. */
  blocksMade: number
  /** Payments submitted so far, used to vary the next one. */
  submitted: number
  balances: Record<AccountName, number>
  /** Signed payments waiting in every peer's queue. */
  pending: Payment[]
  /** Final blocks, newest first. */
  chain: ChainEntry[]
}

export function initialRoundState(): RoundState {
  const height = 1204;
  return {
    height,
    blocksMade: 0,
    submitted: 0,
    balances: { Alice: 500, Bob: 500, Carol: 500 },
    pending: [],
    chain: Array.from({ length: CHAIN_LENGTH }, (_, index) => ({ height: height - 1 - index, transactions: 2 })),
  };
}

/** What `account` can still spend after its payments already waiting in the queues. */
export function spendable(state: RoundState, account: AccountName): number {
  const queued = state.pending.filter((payment) => payment.from === account).reduce((sum, payment) => sum + payment.amount, 0);
  return state.balances[account] - queued;
}

/**
 * The next payment the wallet signs. It is a fixed, varied sequence (the same on every
 * visit) that never spends more than the sender has after its queued payments, or null
 * when no account can still pay the smallest amount.
 */
export function nextPayment(state: RoundState): Payment | null {
  const seed = state.submitted;
  const from = ACCOUNTS[(seed * 2 + Math.floor(seed / 3)) % ACCOUNTS.length]!;
  const to = ACCOUNTS[(ACCOUNTS.indexOf(from) + 1 + (seed % 2)) % ACCOUNTS.length]!;
  const amount = 5 * (1 + ((seed * 7 + 3) % 10));
  if (spendable(state, from) >= amount) return { from, to, amount };
  // Fall back to the account with the most to spend, paying the smallest amount.
  const richest = [...ACCOUNTS].sort((a, b) => spendable(state, b) - spendable(state, a))[0]!;
  if (spendable(state, richest) < 5) return null;
  return { from: richest, to: ACCOUNTS[(ACCOUNTS.indexOf(richest) + 1) % ACCOUNTS.length]!, amount: 5 };
}

/** Queue a signed payment at every peer. */
export function submitPayment(state: RoundState, payment: Payment): RoundState {
  return { ...state, submitted: state.submitted + 1, pending: [...state.pending, payment] };
}

/** The transactions the leader takes into the block at the current height. */
export function blockTransactions(state: RoundState): Payment[] {
  return state.pending.slice(0, BLOCK_SLOTS);
}

/**
 * Finalize the block made of `transactions`: apply it to the world state, drop its
 * transactions from the queues, add it to the chain and move to the next height.
 */
export function applyBlock(state: RoundState, transactions: readonly Payment[]): RoundState {
  const balances = { ...state.balances };
  for (const payment of transactions) {
    balances[payment.from] -= payment.amount;
    balances[payment.to] += payment.amount;
  }
  return {
    ...state,
    height: state.height + 1,
    blocksMade: state.blocksMade + 1,
    balances,
    pending: state.pending.filter((payment) => !transactions.includes(payment)),
    chain: [{ height: state.height, transactions: transactions.length }, ...state.chain].slice(0, CHAIN_LENGTH),
  };
}

/** Accounts whose balance a block changes. */
export function changedAccounts(transactions: readonly Payment[]): Set<AccountName> {
  return new Set(transactions.flatMap((payment) => [payment.from, payment.to]));
}

/** Reading time for a caption, so longer (or translated) captions stay on screen longer. */
export function readingTimeMs(caption: string): number {
  return Math.max(2500, caption.length * 65);
}

/** Linear progress of a scheduled move within a phase, eased in and out. */
export function travel(progress: number, start: number, end: number): number {
  const t = Math.max(0, Math.min(1, (progress - start) / (end - start)));
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}
