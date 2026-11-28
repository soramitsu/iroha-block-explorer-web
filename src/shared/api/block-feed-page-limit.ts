import { EXPLORER_PAGE_LIMIT } from '@/shared/api/consts';
import { getRuntimeConfig, type BlockFeedPageLimit } from '@/shared/runtime-config';

/**
 * Rows per block-feed page the configured Torii serves: 1,000 only where the
 * runtime config says its Torii has the 1,000-row block feed, otherwise 100.
 */
export function getBlockFeedPageLimit(): BlockFeedPageLimit {
  return getRuntimeConfig().blockFeedPageLimit ?? EXPLORER_PAGE_LIMIT;
}
