import { describe, expect, it } from 'vitest';
import { BLOCK_SLOTS, CHAIN_LENGTH, PEERS } from './block-round';
import {
  COMPACT_LAYOUT,
  COMPACT_MAX_WIDTH,
  WIDE_LAYOUT,
  badgeCenter,
  chainEntryCenter,
  inlineX,
  layoutFor,
  lerp,
  mirrorX,
  peerCenter,
  phoneCenter,
  queueSlotCenter,
  type BlockRoundLayout,
  type Box,
} from './block-round-layout';

function inside(layout: BlockRoundLayout, x: number, y: number) {
  const [minX, minY, width, height] = layout.viewBox;
  return x >= minX && y >= minY && x <= minX + width && y <= minY + height;
}

function boxInside(layout: BlockRoundLayout, box: Box) {
  return inside(layout, box.x, box.y) && inside(layout, box.x + box.width, box.y + box.height);
}

function overlaps(a: Box, b: Box) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

describe('block round layout', () => {
  it('uses the portrait arrangement up to phone and small-tablet widths only', () => {
    expect(layoutFor(390)).toBe(COMPACT_LAYOUT);
    expect(layoutFor(COMPACT_MAX_WIDTH)).toBe(COMPACT_LAYOUT);
    expect(layoutFor(COMPACT_MAX_WIDTH + 1)).toBe(WIDE_LAYOUT);
    // Before the first measurement, render the wide arrangement.
    expect(layoutFor(0)).toBe(WIDE_LAYOUT);
  });

  it('places the first peer at the top of the ring and spaces the rest evenly', () => {
    for (const layout of [WIDE_LAYOUT, COMPACT_LAYOUT]) {
      const [x, y] = peerCenter(layout, 0);
      expect(x).toBeCloseTo(layout.center[0]);
      expect(y).toBeCloseTo(layout.center[1] - layout.radius);
      const distances = Array.from({ length: PEERS }, (_, peer) => {
        const [a, b] = [peerCenter(layout, peer), peerCenter(layout, (peer + 1) % PEERS)];
        return Math.hypot(a[0] - b[0], a[1] - b[1]);
      });
      for (const distance of distances) expect(distance).toBeCloseTo(distances[0]!);
      // Neighbouring peer boxes never touch.
      expect(distances[0]!).toBeGreaterThan(layout.peer.width);
    }
  });

  it('keeps every drawn element inside the view box without overlapping panels', () => {
    for (const layout of [WIDE_LAYOUT, COMPACT_LAYOUT]) {
      for (let peer = 0; peer < PEERS; peer += 1) {
        const [x, y] = peerCenter(layout, peer);
        expect(inside(layout, x - layout.peer.width / 2, y - layout.peer.height / 2)).toBe(true);
        expect(inside(layout, x + layout.peer.width / 2, y + layout.peer.height / 2)).toBe(true);
        const [, badgeY] = badgeCenter(layout, peer);
        expect(inside(layout, x, badgeY - 12)).toBe(true);
        const first = queueSlotCenter(layout, peer, 0);
        const last = queueSlotCenter(layout, peer, BLOCK_SLOTS - 1);
        expect(first[0] - layout.slot.width / 2).toBeGreaterThan(x - layout.peer.width / 2);
        expect(last[0] + layout.slot.width / 2).toBeLessThan(x + layout.peer.width / 2);
      }
      expect(boxInside(layout, layout.wallet)).toBe(true);
      expect(boxInside(layout, layout.world)).toBe(true);
      expect(overlaps(layout.wallet, layout.world)).toBe(false);
      for (let index = 0; index < CHAIN_LENGTH; index += 1) {
        const [x, y] = chainEntryCenter(layout, index);
        const entry = { x: x - layout.chain.width / 2, y: y - layout.chain.height / 2, width: layout.chain.width, height: layout.chain.height };
        expect(boxInside(layout, entry)).toBe(true);
        expect(overlaps(entry, layout.world)).toBe(false);
        expect(overlaps(entry, layout.wallet)).toBe(false);
      }
      const [phoneX, phoneY] = phoneCenter(layout);
      expect(phoneX).toBeGreaterThan(layout.wallet.x);
      expect(phoneY).toBeLessThan(layout.wallet.y + layout.wallet.height);
    }
  });

  it('keeps the centre card clear of every peer box', () => {
    for (const layout of [WIDE_LAYOUT, COMPACT_LAYOUT]) {
      const card = {
        x: layout.center[0] - layout.card.width / 2,
        y: layout.center[1] - layout.card.height / 2,
        width: layout.card.width,
        height: layout.card.height,
      };
      for (let peer = 0; peer < PEERS; peer += 1) {
        const [x, y] = peerCenter(layout, peer);
        const box = { x: x - layout.peer.width / 2, y: y - layout.peer.height / 2, width: layout.peer.width, height: layout.peer.height };
        // Leave at least a 16-unit gap so translated card text never touches a peer.
        expect(overlaps({ x: card.x - 16, y: card.y - 16, width: card.width + 32, height: card.height + 32 }, box)).toBe(false);
      }
    }
  });

  it('keeps the apply arrow clear of the chain heading, where translated hints can be long', () => {
    for (const layout of [WIDE_LAYOUT, COMPACT_LAYOUT]) {
      const [[x1, y1], [x2, y2]] = layout.applyArrow;
      const arrow = { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
      // The 17-unit heading and its 12-unit hint share one line ending at titleY.
      const heading = { x: layout.chain.x, y: layout.chain.titleY - 17, width: layout.chain.width, height: 21 };
      expect(overlaps(arrow, heading)).toBe(false);
    }
    // The wide layout labels the shaft: the 12-unit label sits beside it, within its span.
    const [[, top], [, bottom]] = [...WIDE_LAYOUT.applyArrow].sort((a, b) => a[1] - b[1]);
    const [labelX, baseline] = WIDE_LAYOUT.applyLabel;
    expect(baseline - 12).toBeGreaterThanOrEqual(top);
    expect(baseline).toBeLessThanOrEqual(bottom);
    expect(Math.abs(labelX - WIDE_LAYOUT.applyArrow[0][0])).toBeLessThanOrEqual(16);
  });

  it('points the wallet arrow at the peer it submits to', () => {
    for (const layout of [WIDE_LAYOUT, COMPACT_LAYOUT]) {
      const [, end] = layout.walletArrow;
      const [x, y] = peerCenter(layout, 5);
      expect(Math.hypot(end[0] - x, end[1] - y)).toBeLessThan(layout.peer.width);
    }
  });

  it('insets labels from the reading-start or reading-end edge in both directions', () => {
    const box = { x: 100, width: 200 };
    expect(inlineX(box, 20, 'start', false)).toBe(120);
    expect(inlineX(box, 20, 'end', false)).toBe(280);
    expect(inlineX(box, 20, 'start', true)).toBe(280);
    expect(inlineX(box, 20, 'end', true)).toBe(120);
  });

  it('mirrors a label across its arrow only for right-to-left text', () => {
    const [labelX] = WIDE_LAYOUT.applyLabel;
    const [[arrowX]] = WIDE_LAYOUT.applyArrow;
    expect(mirrorX(labelX, arrowX, false)).toBe(labelX);
    expect(mirrorX(labelX, arrowX, true)).toBe(arrowX - (labelX - arrowX));
    expect(mirrorX(arrowX, arrowX, true)).toBe(arrowX);
  });

  it('clamps chain entries to the panel and interpolates straight lines', () => {
    expect(chainEntryCenter(WIDE_LAYOUT, 9)).toEqual(chainEntryCenter(WIDE_LAYOUT, CHAIN_LENGTH - 1));
    expect(lerp([0, 0], [10, 20], 0.5)).toEqual([5, 10]);
    expect(lerp([4, 4], [8, 0], 0)).toEqual([4, 4]);
  });
});
