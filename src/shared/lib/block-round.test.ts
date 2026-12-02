import { describe, expect, it } from 'vitest';
import {
  ACCOUNTS,
  BLOCK_SLOTS,
  CHAIN_LENGTH,
  FAULTS,
  PEERS,
  QUORUM,
  ROUND_PHASES,
  applyBlock,
  blockTransactions,
  changedAccounts,
  collectorOf,
  cyclePhases,
  initialRoundState,
  isStandby,
  leaderOf,
  nextPayment,
  readingTimeMs,
  spendable,
  stageOf,
  submitPayment,
  travel,
  votingPeers,
  type Payment,
  type RoundState,
} from './block-round';

/** The next payment, which every state in these tests can afford. */
function planned(state: RoundState): Payment {
  const payment = nextPayment(state);
  if (!payment) throw new Error(`no account can pay at height ${state.height}`);
  return payment;
}

function total(state: RoundState): number {
  return ACCOUNTS.reduce((sum, account) => sum + state.balances[account], 0);
}

describe('block round roles', () => {
  it('uses q = n − f votes with n = 3f + 1', () => {
    expect(PEERS).toBe(7);
    expect(FAULTS).toBe(2);
    expect(QUORUM).toBe(5);
    expect(PEERS).toBe(3 * FAULTS + 1);
  });

  it('moves the leader one peer per block and wraps around the ring', () => {
    expect(leaderOf(1204)).toBe(1204 % 7);
    expect(leaderOf(1205)).toBe((leaderOf(1204) + 1) % 7);
    expect(leaderOf(7)).toBe(0);
    expect(leaderOf(-1)).toBe(6);
  });

  it('lets the leader and the next four peers vote, with the last of them collecting', () => {
    expect(votingPeers(1204)).toEqual([0, 1, 2, 3, 4]);
    expect(collectorOf(1204)).toBe(4);
    expect(votingPeers(1209)).toEqual([5, 6, 0, 1, 2]);
    expect(collectorOf(1209)).toBe(2);
    for (let height = 1; height < 30; height += 1) {
      const voters = votingPeers(height);
      expect(new Set(voters).size).toBe(QUORUM);
      expect(voters[0]).toBe(leaderOf(height));
      expect(voters).toContain(collectorOf(height));
      const standby = Array.from({ length: PEERS }, (_, peer) => peer).filter((peer) => isStandby(height, peer));
      expect(standby).toHaveLength(PEERS - QUORUM);
      expect(standby.some((peer) => voters.includes(peer))).toBe(false);
    }
  });
});

describe('block round phases', () => {
  it('pauses idle every third block, never before the first', () => {
    expect(cyclePhases(0)).toEqual([...ROUND_PHASES]);
    expect(cyclePhases(1)[0]).toBe('sign');
    expect(cyclePhases(3)[0]).toBe('idle');
    expect(cyclePhases(3).slice(1)).toEqual([...ROUND_PHASES]);
    expect(cyclePhases(6)[0]).toBe('idle');
  });

  it('maps each phase onto the eight-stage rail', () => {
    expect(stageOf('sign')).toBe(0);
    expect(stageOf('gossip')).toBe(1);
    expect(stageOf('prepare')).toBe(stageOf('prepareCert'));
    expect(stageOf('commit')).toBe(stageOf('commitCert'));
    expect(stageOf('final')).toBe(7);
    expect(stageOf('idle')).toBeNull();
    expect(stageOf('rotate')).toBeNull();
  });

  it('keeps every caption on screen for at least 2.5 s and longer for long text', () => {
    expect(readingTimeMs('short')).toBe(2500);
    expect(readingTimeMs('x'.repeat(100))).toBe(6500);
  });

  it('eases a scheduled move from its start to its end and holds outside them', () => {
    expect(travel(0, 0.2, 0.6)).toBe(0);
    expect(travel(0.2, 0.2, 0.6)).toBe(0);
    expect(travel(0.4, 0.2, 0.6)).toBeCloseTo(0.5);
    expect(travel(0.6, 0.2, 0.6)).toBe(1);
    expect(travel(1, 0.2, 0.6)).toBe(1);
  });
});

describe('block round payments and blocks', () => {
  it('starts with a four-block chain below the first height', () => {
    const state = initialRoundState();
    expect(state.chain.map((entry) => entry.height)).toEqual([1203, 1202, 1201, 1200]);
    expect(state.pending).toEqual([]);
  });

  it('produces the same varied payments on every visit, in multiples of 5 between 5 and 50', () => {
    let a = initialRoundState();
    let b = initialRoundState();
    const pairs = new Set<string>();
    for (let index = 0; index < 12; index += 1) {
      const payment = planned(a);
      expect(nextPayment(b)).toEqual(payment);
      expect(payment.from).not.toBe(payment.to);
      expect(payment.amount % 5).toBe(0);
      expect(payment.amount).toBeGreaterThanOrEqual(5);
      expect(payment.amount).toBeLessThanOrEqual(50);
      pairs.add(`${payment.from}>${payment.to}`);
      a = submitPayment(a, payment);
      b = submitPayment(b, payment);
    }
    expect(pairs.size).toBeGreaterThan(2);
  });

  it('pays from the account with the most to spend when the planned sender is short', () => {
    let state = initialRoundState();
    state = { ...state, balances: { Alice: 10, Bob: 0, Carol: 0 } };
    for (let index = 0; index < 2; index += 1) {
      const payment = planned(state);
      expect(payment).toMatchObject({ from: 'Alice', amount: 5 });
      expect(spendable(state, payment.from)).toBeGreaterThanOrEqual(payment.amount);
      state = submitPayment(state, payment);
    }
    expect(spendable(state, 'Alice')).toBe(0);
    // Nobody can pay the smallest amount any more, so there is no payment to sign.
    expect(nextPayment(state)).toBeNull();
  });

  it('never overdraws an account over a long run of blocks', () => {
    let state = initialRoundState();
    for (let block = 0; block < 300; block += 1) {
      const payment = planned(state);
      expect(spendable(state, payment.from)).toBeGreaterThanOrEqual(payment.amount);
      state = submitPayment(state, payment);
      if (block % 2 === 1) state = applyBlock(state, blockTransactions(state));
      for (const account of ACCOUNTS) expect(state.balances[account]).toBeGreaterThanOrEqual(0);
    }
    expect(total(state)).toBe(1500);
  });

  it('applies a block, clears its transactions from the queues and keeps the money supply', () => {
    let state = initialRoundState();
    for (let index = 0; index < BLOCK_SLOTS + 1; index += 1) state = submitPayment(state, planned(state));
    const block = blockTransactions(state);
    expect(block).toHaveLength(BLOCK_SLOTS);
    const after = applyBlock(state, block);
    expect(after.height).toBe(state.height + 1);
    expect(after.blocksMade).toBe(1);
    expect(after.pending).toEqual(state.pending.slice(BLOCK_SLOTS));
    expect(after.chain[0]).toEqual({ height: state.height, transactions: BLOCK_SLOTS });
    expect(after.chain).toHaveLength(CHAIN_LENGTH);
    expect(total(after)).toBe(total(state));
    for (const account of changedAccounts(block)) {
      const delta = block.reduce(
        (sum, payment) => sum + (payment.to === account ? payment.amount : 0) - (payment.from === account ? payment.amount : 0),
        0
      );
      expect(after.balances[account]).toBe(state.balances[account] + delta);
    }
  });

  it('names only the accounts a block touches as changed', () => {
    expect(changedAccounts([{ from: 'Alice', to: 'Bob', amount: 5 }])).toEqual(new Set(['Alice', 'Bob']));
    expect(changedAccounts([])).toEqual(new Set());
  });
});
