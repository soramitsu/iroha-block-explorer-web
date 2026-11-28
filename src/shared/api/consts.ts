export const SUCCESSFUL_FETCHING = 'ok';
export type SuccessfulFetching = typeof SUCCESSFUL_FETCHING;
export const NOT_FOUND = 'not-found';
export type NotFound = typeof NOT_FOUND;
export const UNKNOWN_ERROR = 'unknown-error';
export type UnknownError = typeof UNKNOWN_ERROR;

export const NOT_FOUND_ERROR_STATUS = 404;

/** Largest page every Torii Explorer feed serves, and the block feed's default. */
export const EXPLORER_PAGE_LIMIT = 100;
/**
 * Largest block-feed page of a Torii with the 1,000-row block feed; every other feed
 * stays at `EXPLORER_PAGE_LIMIT`. Older Torii builds refuse it with `invalid_limit`,
 * so the Explorer sends it only for the dashboards' projected block summaries, and
 * only where the runtime config's `blockFeedPageLimit` says the forced Torii serves it.
 */
export const BLOCK_FEED_PAGE_LIMIT = 1_000;
