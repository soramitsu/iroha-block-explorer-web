/**
 * Geometry of the block-round illustration in two arrangements: a wide one for desktop
 * and a portrait one whose text stays readable at phone width.
 */
import { BLOCK_SLOTS, CHAIN_LENGTH, PEERS } from './block-round';

export type Point = readonly [number, number];

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface BlockRoundLayout {
  /** SVG viewBox: min-x, min-y, width, height. */
  viewBox: readonly [number, number, number, number]
  center: Point
  radius: number
  peer: { width: number, height: number }
  slot: { width: number, height: number, gap: number }
  badgeLift: number
  card: { width: number, height: number }
  wallet: Box & { phone: Box }
  /** Arrow from the wallet to the peer it submits to. */
  walletArrow: readonly [Point, Point]
  world: Box
  chain: { x: number, width: number, height: number, titleY: number, centers: readonly number[] }
  /** Arrow from the newest final block to the world state, with its label position. */
  applyArrow: readonly [Point, Point]
  applyLabel: Point
}

export const WIDE_LAYOUT: BlockRoundLayout = {
  viewBox: [0, 84, 1100, 536],
  center: [560, 372],
  radius: 185,
  peer: { width: 92, height: 54 },
  slot: { width: 14, height: 10, gap: 18 },
  badgeLift: 44,
  card: { width: 208, height: 76 },
  wallet: { x: 24, y: 350, width: 244, height: 124, phone: { x: 38, y: 372, width: 36, height: 70 } },
  walletArrow: [[268, 412], [324, 412]],
  world: { x: 830, y: 90, width: 230, height: 200 },
  chain: { x: 830, width: 230, height: 46, titleY: 350, centers: [384, 446, 508, 570] },
  applyArrow: [[945, 330], [945, 296]],
  applyLabel: [958, 318],
};

export const COMPACT_LAYOUT: BlockRoundLayout = {
  viewBox: [0, 30, 480, 790],
  center: [240, 250],
  radius: 160,
  peer: { width: 92, height: 50 },
  slot: { width: 12, height: 9, gap: 16 },
  badgeLift: 40,
  card: { width: 180, height: 66 },
  wallet: { x: 16, y: 470, width: 448, height: 74, phone: { x: 30, y: 480, width: 30, height: 54 } },
  walletArrow: [[84, 470], [84, 318]],
  world: { x: 16, y: 562, width: 216, height: 196 },
  chain: { x: 248, width: 216, height: 44, titleY: 584, centers: [618, 670, 722, 774] },
  applyArrow: [[248, 618], [234, 618]],
  applyLabel: [241, 604],
};

/** Widest container, in CSS pixels, that still uses the portrait arrangement. */
export const COMPACT_MAX_WIDTH = 640;

export function layoutFor(containerWidth: number): BlockRoundLayout {
  return containerWidth > 0 && containerWidth <= COMPACT_MAX_WIDTH ? COMPACT_LAYOUT : WIDE_LAYOUT;
}

/** Angle of a (possibly fractional) ring slot, with peer 0 at the top. */
function slotAngle(slot: number): number {
  return ((-90 + (slot * 360) / PEERS) * Math.PI) / 180;
}

/** Centre of a peer on the ring; fractional slots lie between peers. */
export function peerCenter(layout: BlockRoundLayout, slot: number): Point {
  const angle = slotAngle(slot);
  return [layout.center[0] + layout.radius * Math.cos(angle), layout.center[1] + layout.radius * Math.sin(angle)];
}

/** Centre of one queue slot inside a peer's box. */
export function queueSlotCenter(layout: BlockRoundLayout, peer: number, index: number): Point {
  const [x, y] = peerCenter(layout, peer);
  const first = x - ((BLOCK_SLOTS - 1) * layout.slot.gap) / 2;
  return [first + index * layout.slot.gap, y + layout.peer.height * 0.24];
}

/** Where a role badge sits above a (possibly fractional) ring slot. */
export function badgeCenter(layout: BlockRoundLayout, slot: number): Point {
  const [x, y] = peerCenter(layout, slot);
  return [x, y - layout.badgeLift];
}

/** Centre of the wallet's phone, where a payment starts. */
export function phoneCenter(layout: BlockRoundLayout): Point {
  const { phone } = layout.wallet;
  return [phone.x + phone.width / 2, phone.y + phone.height / 2];
}

/** Centre of the chain panel's entry `index` (0 = newest). */
export function chainEntryCenter(layout: BlockRoundLayout, index: number): Point {
  return [layout.chain.x + layout.chain.width / 2, layout.chain.centers[Math.min(index, CHAIN_LENGTH - 1)]!];
}

/**
 * X of a label set `inset` in from one edge of a box. `start` and `end` follow the reading
 * direction, like SVG `text-anchor`, so right-to-left labels begin at the box's right edge.
 */
export function inlineX(box: { x: number, width: number }, inset: number, edge: 'start' | 'end', rtl: boolean): number {
  const fromLeft = (edge === 'start') !== rtl;
  return fromLeft ? box.x + inset : box.x + box.width - inset;
}

/** Mirror `x` across a vertical axis for right-to-left text, so a label stays beside its arrow. */
export function mirrorX(x: number, axis: number, rtl: boolean): number {
  return rtl ? 2 * axis - x : x;
}

export function lerp(from: Point, to: Point, t: number): Point {
  return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
}
