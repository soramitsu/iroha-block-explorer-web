import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { nextTick } from 'vue';
import { ensureLocaleLoaded, i18n } from '@/shared/lib/localization';
import { WIDE_LAYOUT } from '@/shared/lib/block-round-layout';
import BlockRound from './BlockRound.vue';

const mounted: VueWrapper[] = [];

function mountRound() {
  const wrapper = mount(BlockRound, { props: { autoplay: false }, global: { plugins: [i18n] } });
  mounted.push(wrapper);
  return wrapper;
}

async function next(wrapper: VueWrapper, times = 1) {
  for (let step = 0; step < times; step += 1) {
    await wrapper.get('[data-test="block-round-next"]').trigger('click');
  }
  await nextTick();
}

const caption = (wrapper: VueWrapper) => wrapper.get('[data-test="block-round-caption"]').text();

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

afterEach(() => {
  while (mounted.length) mounted.pop()!.unmount();
  vi.unstubAllGlobals();
  // Drop the own-property stub so jsdom's own visibilityState applies again.
  Reflect.deleteProperty(document, 'visibilityState');
  i18n.global.locale.value = 'en';
});

const xOf = (wrapper: VueWrapper, selector: string) => Number(wrapper.get(selector).attributes('x'));

describe('BlockRound', () => {
  it('draws seven peers, the eight-step rail and starts with a signed payment', () => {
    const wrapper = mountRound();
    expect(wrapper.findAll('[data-test="block-round-peer"]')).toHaveLength(7);
    expect(wrapper.findAll('.block-round__stage')).toHaveLength(8);
    expect(wrapper.get('.block-round__stage[aria-current="step"]').text()).toContain('Sign');
    expect(caption(wrapper)).toBe('Alice asks to pay Bob $20. The wallet signs the request and sends it to Peer 6.');
    expect(wrapper.get('[data-test="block-round-wallet-tx"]').text()).toBe('Alice → Bob $20');
    expect(wrapper.get('[data-test="block-round-svg"]').attributes('aria-labelledby')).toBe(
      wrapper.get('[data-test="block-round-caption"]').attributes('id')
    );
    expect(wrapper.get('[data-test="block-round-caption"]').attributes('aria-live')).toBe('polite');
    expect(wrapper.get('[data-test="block-round-svg"]').attributes('aria-describedby')).toBe(
      wrapper.get('[data-test="block-round-summary"]').attributes('id')
    );
    expect(wrapper.get('[data-test="block-round-summary"]').text()).toBe('World state after block #1,203: Alice $500, Bob $500, and Carol $500.');
  });

  it('names the leader and collector of the block and dashes the two standby peers', async () => {
    const wrapper = mountRound();
    await next(wrapper, 2);
    expect(caption(wrapper)).toContain('Peer 1 leads this round.');
    expect(wrapper.get('[data-test="block-round-badge-leader"]').text()).toBe('LEADER');
    const standby = wrapper.findAll('[data-test="block-round-peer"]').filter((peer) => peer.attributes('data-standby') !== undefined);
    expect(standby.map((peer) => peer.text().slice(0, 6))).toEqual(['Peer 6', 'Peer 7']);
    await next(wrapper, 1);
    expect(caption(wrapper)).toBe('The leader sends the other validators a signed proposal. The block data travels in pieces they can check and put together.');
    await next(wrapper, 2);
    expect(caption(wrapper)).toBe('5 validators vote Prepare for the block and the result they calculated. Peer 5 collects the votes, including its own.');
    expect(wrapper.get('.block-round__stage[aria-current="step"]').text()).toContain('Prepare');
  });

  it('finalizes the block: the chain grows, balances move and the roles rotate', async () => {
    const wrapper = mountRound();
    await next(wrapper, 6);
    expect(caption(wrapper)).toBe('Peer 5 combines 5 matching votes into a Prepare certificate and sends it to the other 6 validators.');
    await next(wrapper, 2);
    expect(caption(wrapper)).toBe('5 matching Commit votes make the final certificate. Block #1,204 and its result are final. Peer 5 shares the certificate.');
    await next(wrapper, 2);
    expect(caption(wrapper)).toBe('For the next block in this example, the leader and the collector each move one place around the ring.');
    const chain = wrapper.findAll('[data-test="block-round-chain-entry"]');
    expect(chain[0]!.text()).toContain('#1,204');
    expect(chain[0]!.text()).toContain('1 tx');
    expect(wrapper.get('[data-test="block-round-balance-Alice"]').text()).toBe('$480');
    expect(wrapper.get('[data-test="block-round-balance-Bob"]').text()).toBe('$520');
    expect(wrapper.get('[data-test="block-round-balance-Carol"]').text()).toBe('$500');
    expect(wrapper.text()).toContain('after block #1,204');
    expect(wrapper.get('[data-test="block-round-summary"]').text()).toBe('World state after block #1,204: Alice $480, Bob $520, and Carol $500.');
    expect(wrapper.get('[data-test="block-round-card"]').text()).toBe('next block');
    // The next block starts with the next payment and a new leader.
    await next(wrapper, 3);
    expect(caption(wrapper)).toContain('Peer 2 leads this round.');
  });

  it('shows an idle pause after every third block', async () => {
    const wrapper = mountRound();
    await next(wrapper, 11 * 3);
    expect(caption(wrapper)).toBe('There is no work ready, so no block is made. The chain stays at the same height.');
    expect(wrapper.get('[data-test="block-round-wallet-tx"]').text()).toBe('—');
    expect(wrapper.find('.block-round__stage[aria-current="step"]').exists()).toBe(false);
  });

  it('pauses, plays and doubles the speed from its own buttons', async () => {
    const wrapper = mountRound();
    const pause = wrapper.get('[data-test="block-round-pause"]');
    // The name says what the button does next; no pressed state contradicts it.
    expect(pause.text()).toBe('Play');
    expect(pause.attributes('data-state')).toBe('paused');
    expect(pause.attributes('aria-pressed')).toBeUndefined();
    await pause.trigger('click');
    expect(pause.text()).toBe('Pause');
    expect(pause.attributes('data-state')).toBe('playing');
    const speed = wrapper.get('[data-test="block-round-speed"]');
    expect(speed.text()).toBe('Speed 1×');
    await speed.trigger('click');
    expect(speed.text()).toBe('Speed 2×');
  });

  it('shows each step finished at once when the reader prefers reduced motion', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion: reduce'),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }));
    const wrapper = mountRound();
    await next(wrapper, 5);
    expect(wrapper.get('[data-test="block-round-badge-collector"]').text()).toBe('COLLECTOR 5/5');
    expect(wrapper.findAll('.block-round__flyer')).toHaveLength(0);
    // Nothing moves: the reading-time bar is not drawn either.
    expect(wrapper.find('[data-test="block-round-timer"]').exists()).toBe(false);
  });

  it('shows each manually stepped phase finished, so the diagram agrees with its caption', async () => {
    const wrapper = mountRound();
    expect(wrapper.find('[data-test="block-round-timer"]').exists()).toBe(true);
    await next(wrapper, 5);
    expect(caption(wrapper)).toContain('5 validators vote Prepare');
    expect(wrapper.get('[data-test="block-round-badge-collector"]').text()).toBe('COLLECTOR 5/5');
    expect(wrapper.findAll('.block-round__flyer')).toHaveLength(0);
    await next(wrapper, 4);
    expect(caption(wrapper)).toBe('The block joins the chain. Each peer updates its balances and removes the block’s payments from its queue.');
    expect(wrapper.get('[data-test="block-round-balance-Alice"]').text()).toBe('$480');
    expect(wrapper.get('[data-test="block-round-balance-Bob"]').text()).toBe('$520');
  });

  it('does not count time spent in a hidden tab towards the current step', async () => {
    setVisibility('visible');
    const callbacks: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => callbacks.push(callback));
    vi.stubGlobal('cancelAnimationFrame', () => {
      callbacks.length = 0;
    });
    let now = 1000;
    const frame = async (ms: number) => {
      now += ms;
      for (const callback of callbacks.splice(0)) callback(now);
      await nextTick();
    };
    const play = () => {
      const wrapper = mount(BlockRound, { global: { plugins: [i18n] } });
      mounted.push(wrapper);
      return wrapper;
    };

    // Find the first 100 ms frame that ends the opening step.
    const probe = play();
    const opening = caption(probe);
    let frames = 0;
    while (caption(probe) === opening) {
      await frame(100);
      frames += 1;
      expect(frames).toBeLessThan(500);
    }
    probe.unmount();
    mounted.pop();
    callbacks.length = 0;

    // Stop one frame short of that boundary, hide the tab for a long time, then return.
    const wrapper = play();
    for (let index = 0; index < frames - 1; index += 1) await frame(100);
    expect(caption(wrapper)).toBe(opening);
    setVisibility('hidden');
    await nextTick();
    await frame(60_000);
    setVisibility('visible');
    await nextTick();
    await frame(60_000);
    expect(caption(wrapper)).toBe(opening);
    await frame(16);
    expect(caption(wrapper)).toBe(opening);
    // Playback resumed: the step ends after the time it still had left.
    await frame(100);
    expect(caption(wrapper)).not.toBe(opening);
  });

  it('starts panel labels from the right edge for right-to-left locales', async () => {
    const { world } = WIDE_LAYOUT;
    const balance = '[data-test="block-round-balance-Alice"]';
    const english = mountRound();
    expect(xOf(english, balance)).toBe(world.x + world.width - 20);
    await ensureLocaleLoaded('ar');
    i18n.global.locale.value = 'ar';
    const arabic = mountRound();
    // text-anchor="end" now means the left edge, so the amount moves to the panel's left side.
    expect(xOf(arabic, balance)).toBe(world.x + 20);
    expect(arabic.get('[data-test="block-round-caption"]').text()).not.toContain('Alice asks to pay');
  });
});
