import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RuntimeConfig } from '@/shared/runtime-config';

const runtimeConfig = vi.hoisted(() => ({ value: {} as Partial<RuntimeConfig> }));
vi.mock('@/shared/runtime-config', () => ({ getRuntimeConfig: () => runtimeConfig.value }));

const { getBlockFeedPageLimit } = await import('./block-feed-page-limit');

describe('getBlockFeedPageLimit', () => {
  beforeEach(() => {
    runtimeConfig.value = {};
  });

  it('defaults to the 100-row page every Torii serves', () => {
    expect(getBlockFeedPageLimit()).toBe(100);
  });

  it('returns 1,000 only where the config says Torii serves the 1,000-row block feed', () => {
    runtimeConfig.value = { blockFeedPageLimit: 1000 };
    expect(getBlockFeedPageLimit()).toBe(1000);
    runtimeConfig.value = { blockFeedPageLimit: 100 };
    expect(getBlockFeedPageLimit()).toBe(100);
  });

  it('reads the config on every call, so a page follows the loaded deployment config', () => {
    expect(getBlockFeedPageLimit()).toBe(100);
    runtimeConfig.value = { blockFeedPageLimit: 1000 };
    expect(getBlockFeedPageLimit()).toBe(1000);
  });
});
