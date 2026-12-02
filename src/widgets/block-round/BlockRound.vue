<template>
  <div
    ref="root"
    class="block-round"
  >
    <ol
      class="block-round__rail"
      :aria-label="t('blockRound.stagesLabel')"
    >
      <li
        v-for="(stage, stageIndex) in ROUND_STAGES"
        :key="stage"
        class="block-round__stage"
        :data-state="stageState(stageIndex)"
        :aria-current="stageIndex === activeStage ? 'step' : undefined"
      >
        <span class="block-round__stage-number">{{ formatNumber(stageIndex + 1) }}</span>
        {{ t(`blockRound.stages.${stage}`) }}
      </li>
    </ol>

    <svg
      class="block-round__svg"
      :viewBox="layout.viewBox.join(' ')"
      role="img"
      :aria-labelledby="captionId"
      :aria-describedby="summaryId"
      data-test="block-round-svg"
    >
      <defs>
        <marker
          :id="arrowId"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="7"
          markerHeight="7"
          orient="auto-start-reverse"
        >
          <path
            class="block-round__arrowhead"
            d="M0 0 L10 5 L0 10 z"
          />
        </marker>
      </defs>

      <g class="block-round__arrows">
        <line
          v-for="(arrow, arrowIndex) in [layout.walletArrow, layout.applyArrow]"
          :key="arrowIndex"
          :x1="arrow[0][0]"
          :y1="arrow[0][1]"
          :x2="arrow[1][0]"
          :y2="arrow[1][1]"
          :marker-end="`url(#${arrowId})`"
        />
      </g>
      <text
        v-if="layout === WIDE_LAYOUT"
        class="block-round__muted"
        :x="applyLabelX"
        :y="layout.applyLabel[1]"
        font-size="12"
      >{{ t('blockRound.labels.apply') }}</text>

      <g class="block-round__wallet">
        <rect
          class="block-round__panel"
          :x="layout.wallet.x"
          :y="layout.wallet.y"
          :width="layout.wallet.width"
          :height="layout.wallet.height"
          rx="12"
        />
        <rect
          class="block-round__phone"
          :data-active="phase === 'sign' || null"
          :x="layout.wallet.phone.x"
          :y="layout.wallet.phone.y"
          :width="layout.wallet.phone.width"
          :height="layout.wallet.phone.height"
          rx="8"
        />
        <rect
          class="block-round__phone-button"
          :x="layout.wallet.phone.x + layout.wallet.phone.width / 2 - 6"
          :y="layout.wallet.phone.y + layout.wallet.phone.height - 12"
          width="12"
          height="4"
          rx="2"
        />
        <text
          :x="walletTextX"
          :y="layout.wallet.y + 28"
          font-size="17"
          font-weight="700"
        >{{ t('blockRound.labels.wallet') }}</text>
        <text
          class="block-round__mono"
          :x="walletTextX"
          :y="layout.wallet.y + 52"
          font-size="13"
          data-test="block-round-wallet-tx"
        >{{ walletText }}</text>
        <text
          class="block-round__muted"
          :x="walletTextX"
          :y="layout.wallet.y + (compact ? 68 : 80)"
          font-size="12"
        >{{ compact ? `${t('blockRound.labels.walletHintKey')} ${t('blockRound.labels.walletHintPhone')}` : t('blockRound.labels.walletHintKey') }}</text>
        <text
          v-if="!compact"
          class="block-round__muted"
          :x="walletTextX"
          :y="layout.wallet.y + 96"
          font-size="12"
        >{{ t('blockRound.labels.walletHintPhone') }}</text>
      </g>

      <circle
        class="block-round__ring"
        :cx="layout.center[0]"
        :cy="layout.center[1]"
        :r="layout.radius"
      />

      <g
        class="block-round__card"
        :opacity="phase === 'final' && progress > 0 ? 0 : 1"
      >
        <rect
          :class="['block-round__card-box', { 'block-round__card-box--built': cardBuilt }]"
          :x="layout.center[0] - layout.card.width / 2"
          :y="layout.center[1] - layout.card.height / 2"
          :width="layout.card.width"
          :height="layout.card.height"
          rx="12"
        />
        <text
          class="block-round__mono"
          :x="layout.center[0]"
          :y="layout.center[1] - 6"
          text-anchor="middle"
          font-size="17"
          font-weight="700"
        >{{ t('blockRound.labels.block', { height: formatNumber(state.height) }) }}</text>
        <text
          class="block-round__muted"
          :x="layout.center[0]"
          :y="layout.center[1] + 18"
          text-anchor="middle"
          font-size="12"
          data-test="block-round-card"
        >{{ cardText }}</text>
      </g>

      <g
        v-for="peer in peers"
        :key="peer.index"
        class="block-round__peer"
        :data-tone="peer.tone"
        :data-standby="peer.standby || null"
        data-test="block-round-peer"
      >
        <rect
          class="block-round__peer-box"
          :x="peer.x - layout.peer.width / 2"
          :y="peer.y - layout.peer.height / 2"
          :width="layout.peer.width"
          :height="layout.peer.height"
          rx="10"
        />
        <text
          class="block-round__peer-name"
          :x="peer.x"
          :y="peer.y - 6"
          text-anchor="middle"
          font-size="14"
          font-weight="600"
        >{{ t('blockRound.labels.peer', { number: formatNumber(peer.index + 1) }) }}</text>
        <rect
          v-for="slotIndex in BLOCK_SLOTS"
          :key="slotIndex"
          class="block-round__slot"
          :data-filled="slotIndex <= peer.queued || null"
          :x="peer.slots[slotIndex - 1]![0] - layout.slot.width / 2"
          :y="peer.slots[slotIndex - 1]![1] - layout.slot.height / 2"
          :width="layout.slot.width"
          :height="layout.slot.height"
          rx="2"
        />
        <text
          class="block-round__check"
          :x="peer.x + layout.peer.width / 2 + 8"
          :y="peer.y - layout.peer.height / 2 + 11"
          text-anchor="middle"
          font-size="15"
          font-weight="700"
          :opacity="peer.check"
        >✓</text>
      </g>

      <g
        v-for="badge in badges"
        :key="badge.role"
        :class="['block-round__badge', `block-round__badge--${badge.role}`]"
        :transform="`translate(${badge.x} ${badge.y})`"
        :data-test="`block-round-badge-${badge.role}`"
      >
        <rect
          class="block-round__badge-glow"
          :x="-badge.width / 2 - 4"
          y="-15"
          :width="badge.width + 8"
          height="30"
          rx="8"
          :opacity="badge.glow"
        />
        <rect
          class="block-round__badge-box"
          :x="-badge.width / 2"
          y="-11"
          :width="badge.width"
          height="22"
          rx="5"
        />
        <text
          y="4"
          text-anchor="middle"
          font-size="11"
          font-weight="700"
        >{{ badge.label }}</text>
      </g>

      <g class="block-round__world">
        <rect
          class="block-round__panel"
          :x="layout.world.x"
          :y="layout.world.y"
          :width="layout.world.width"
          :height="layout.world.height"
          rx="12"
        />
        <text
          :x="inlineX(layout.world, 20, 'start', rtl)"
          :y="layout.world.y + 30"
          font-size="17"
          font-weight="700"
        >{{ t('blockRound.labels.world') }}</text>
        <text
          class="block-round__muted"
          :x="inlineX(layout.world, 20, 'start', rtl)"
          :y="layout.world.y + 50"
          font-size="12"
        >{{ t('blockRound.labels.worldHint') }}</text>
        <g
          v-for="(account, row) in ACCOUNTS"
          :key="account"
        >
          <rect
            class="block-round__flash"
            :x="layout.world.x + 12"
            :y="layout.world.y + 66 + row * 32"
            :width="layout.world.width - 24"
            height="28"
            rx="6"
            :opacity="flash.has(account) ? flashOpacity : 0"
          />
          <text
            :x="inlineX(layout.world, 22, 'start', rtl)"
            :y="layout.world.y + 86 + row * 32"
            font-size="15"
          >{{ account }}</text>
          <text
            class="block-round__mono"
            :x="inlineX(layout.world, 20, 'end', rtl)"
            :y="layout.world.y + 86 + row * 32"
            text-anchor="end"
            font-size="15"
            :data-test="`block-round-balance-${account}`"
          >{{ formatAmount(shownState.balances[account]) }}</text>
        </g>
        <text
          class="block-round__mono block-round__muted"
          :x="inlineX(layout.world, 20, 'start', rtl)"
          :y="layout.world.y + layout.world.height - 14"
          font-size="12"
        >{{ t('blockRound.labels.worldAfter', { height: formatNumber(shownState.height - 1) }) }}</text>
      </g>

      <text
        :x="inlineX(chainBox, 0, 'start', rtl)"
        :y="layout.chain.titleY"
        font-size="17"
        font-weight="700"
      >{{ t('blockRound.labels.chain') }}</text>
      <text
        class="block-round__muted"
        :x="inlineX(chainBox, 0, 'end', rtl)"
        :y="layout.chain.titleY"
        text-anchor="end"
        font-size="12"
      >{{ t('blockRound.labels.chainHint') }}</text>
      <g class="block-round__chain">
        <g
          v-for="entry in chainEntries"
          :key="entry.height"
          :opacity="entry.opacity"
          data-test="block-round-chain-entry"
        >
          <line
            v-if="entry.link"
            class="block-round__chain-link"
            :x1="entry.x"
            :x2="entry.x"
            :y1="entry.y - layout.chain.height / 2 - 16"
            :y2="entry.y - layout.chain.height / 2"
          />
          <rect
            class="block-round__chain-box"
            :x="layout.chain.x"
            :y="entry.y - layout.chain.height / 2"
            :width="layout.chain.width"
            :height="layout.chain.height"
            rx="9"
          />
          <text
            class="block-round__mono"
            :x="inlineX(chainBox, 18, 'start', rtl)"
            :y="entry.y + 5"
            font-size="14"
          >#{{ formatNumber(entry.height) }}</text>
          <text
            class="block-round__mono block-round__muted"
            :x="inlineX(chainBox, 18, 'end', rtl)"
            :y="entry.y + 5"
            text-anchor="end"
            font-size="13"
          >{{ t('blockRound.labels.chainTransactions', { count: formatNumber(entry.transactions) }) }}</text>
        </g>
        <g v-if="incoming">
          <rect
            class="block-round__chain-box"
            :x="incoming.x - incoming.width / 2"
            :y="incoming.y - incoming.height / 2"
            :width="incoming.width"
            :height="incoming.height"
            rx="10"
          />
          <text
            class="block-round__mono"
            :x="incoming.x"
            :y="incoming.y + 5"
            text-anchor="middle"
            font-size="14"
          >#{{ formatNumber(state.height) }}</text>
        </g>
      </g>

      <g class="block-round__flyers">
        <template
          v-for="flight in flights"
          :key="flight.key"
        >
          <circle
            v-if="flight.kind === 'vote'"
            :class="`block-round__flyer block-round__flyer--${flight.tone}`"
            :cx="flight.x"
            :cy="flight.y"
            r="7"
          />
          <rect
            v-else
            :class="`block-round__flyer block-round__flyer--${flight.tone}`"
            :x="flight.x - FLYER_SIZE[flight.kind][0] / 2"
            :y="flight.y - FLYER_SIZE[flight.kind][1] / 2"
            :width="FLYER_SIZE[flight.kind][0]"
            :height="FLYER_SIZE[flight.kind][1]"
            :rx="flight.kind === 'cert' ? 0 : 2"
            :transform="flight.kind === 'cert' ? `rotate(45 ${flight.x} ${flight.y})` : undefined"
          />
        </template>
      </g>
    </svg>

    <div class="block-round__bar">
      <p
        :id="captionId"
        class="block-round__caption"
        aria-live="polite"
        data-test="block-round-caption"
      >
        {{ caption }}
      </p>
      <div class="block-round__controls">
        <button
          type="button"
          class="block-round__button"
          :data-state="paused ? 'paused' : 'playing'"
          data-test="block-round-pause"
          @click="paused = !paused"
        >
          {{ paused ? t('blockRound.controls.play') : t('blockRound.controls.pause') }}
        </button>
        <button
          type="button"
          class="block-round__button"
          data-test="block-round-next"
          @click="step"
        >
          {{ t('blockRound.controls.next') }}
        </button>
        <button
          type="button"
          class="block-round__button"
          data-test="block-round-speed"
          @click="speed = speed === 1 ? 2 : 1"
        >
          {{ t('blockRound.controls.speed', { factor: formatNumber(speed) }) }}
        </button>
      </div>
    </div>
    <div
      v-if="reducedMotion !== 'reduce'"
      class="block-round__track"
      aria-hidden="true"
      data-test="block-round-timer"
    >
      <div
        class="block-round__timer"
        :style="{ width: `${timerPercent}%` }"
      />
    </div>

    <p
      :id="summaryId"
      class="block-round__summary"
      data-test="block-round-summary"
    >
      {{ summary }}
    </p>

    <ul class="block-round__legend">
      <li>
        <b class="block-round__chip block-round__chip--leader">{{ t('blockRound.labels.leader') }}</b>
        {{ t('blockRound.legend.leader') }}
      </li>
      <li>
        <b class="block-round__chip block-round__chip--collector">{{ t('blockRound.labels.collector') }}</b>
        {{ t('blockRound.legend.collector') }}
      </li>
      <li>
        <i
          class="block-round__key block-round__key--ticket"
          aria-hidden="true"
        />
        {{ t('blockRound.legend.transaction') }}
      </li>
      <li>
        <i
          class="block-round__key block-round__key--prepare"
          aria-hidden="true"
        />
        {{ t('blockRound.legend.prepare') }}
      </li>
      <li>
        <i
          class="block-round__key block-round__key--commit"
          aria-hidden="true"
        />
        {{ t('blockRound.legend.commit') }}
      </li>
      <li>
        <i
          class="block-round__key block-round__key--cert"
          aria-hidden="true"
        />
        {{ t('blockRound.legend.certificate') }}
      </li>
      <li>
        <i
          class="block-round__key block-round__key--standby"
          aria-hidden="true"
        />
        {{ t('blockRound.legend.standby') }}
      </li>
    </ul>
    <p class="block-round__note">
      {{ t('blockRound.note') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useDocumentVisibility, useElementSize, usePreferredReducedMotion, useRafFn } from '@vueuse/core';
import { formatList, intlLocale } from '@/shared/lib/intl-locale';
import { isRtlLocale } from '@/shared/ui/composables/useApplicationLanguage';
import {
  ACCOUNTS,
  BLOCK_SLOTS,
  ENTRY_PEER,
  PEERS,
  PHASE_DURATION_MS,
  QUORUM,
  ROUND_STAGES,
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
  stageOf,
  submitPayment,
  travel,
  votingPeers,
  type AccountName,
  type Payment,
  type RoundPhase,
  type RoundState,
} from '@/shared/lib/block-round';
import {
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
  type Point,
} from '@/shared/lib/block-round-layout';

const props = withDefaults(defineProps<{
  /** Start playing at once; tests and reduced-motion readers can step instead. */
  autoplay?: boolean
}>(), { autoplay: true });

/** The original demo's pace: every animation runs 1.6× its nominal duration. */
const SLOWDOWN = 1.6;
const FLYER_SIZE = { ticket: [14, 10], block: [22, 16], cert: [13, 13], vote: [14, 14] } as const;

type FlyerKind = 'ticket' | 'block' | 'vote' | 'cert';
type FlyerTone = 'ticket' | 'block' | 'prepare' | 'commit' | 'cert';
type PeerTone = 'idle' | 'received' | 'prepare' | 'commit';

interface Flight {
  key: string
  kind: FlyerKind
  tone: FlyerTone
  x: number
  y: number
}

const { t, locale } = useI18n();
const root = ref<HTMLElement | null>(null);
const { width } = useElementSize(root);
const layout = computed(() => layoutFor(width.value));
const compact = computed(() => layout.value !== WIDE_LAYOUT);
// The diagram keeps one geometry; only labels change sides so right-to-left text stays in its panel.
const rtl = computed(() => isRtlLocale(locale.value));
const reducedMotion = usePreferredReducedMotion();
const visibility = useDocumentVisibility();
const arrowId = `block-round-arrow-${useId()}`;
const captionId = `block-round-caption-${useId()}`;
const summaryId = `block-round-summary-${useId()}`;

const state = shallowRef<RoundState>(initialRoundState());
const plan = shallowRef<RoundPhase[]>(cyclePhases(0));
const phaseIndex = ref(0);
const elapsed = ref(0);
const payment = shallowRef<Payment | null>(null);
const block = shallowRef<Payment[]>([]);
const paused = ref(!props.autoplay);
const speed = ref<1 | 2>(1);

const phase = computed(() => plan.value[phaseIndex.value]!);
const animationMs = computed(() => PHASE_DURATION_MS[phase.value] * SLOWDOWN);
/** How far the current step's animation has run; reduced motion shows its end at once. */
const progress = computed(() => (reducedMotion.value === 'reduce' ? 1 : Math.min(1, elapsed.value / animationMs.value)));

function enter(next: RoundPhase) {
  if (next === 'idle') payment.value = null;
  if (next === 'sign') {
    payment.value = nextPayment(state.value);
    // Nobody can pay: there is no work, so the chain idles instead of making an empty block.
    if (!payment.value) {
      plan.value = ['idle'];
      phaseIndex.value = 0;
    }
  }
  if (next === 'build') block.value = blockTransactions(state.value);
}

function leave(current: RoundPhase) {
  if (current === 'sign' && payment.value) state.value = submitPayment(state.value, payment.value);
  if (current === 'final') {
    state.value = applyBlock(state.value, block.value);
    block.value = [];
  }
}

/** Finish the current step and start the next one. */
function advance() {
  leave(phase.value);
  if (phaseIndex.value + 1 >= plan.value.length) {
    plan.value = cyclePhases(state.value.blocksMade);
    phaseIndex.value = 0;
  } else {
    phaseIndex.value += 1;
  }
  elapsed.value = 0;
  enter(phase.value);
}

/**
 * The Next button. While paused, the new step is shown finished, so the diagram matches a
 * caption that already describes its outcome (all votes counted, balances updated).
 */
function step() {
  advance();
  if (paused.value && reducedMotion.value !== 'reduce') elapsed.value = animationMs.value;
}

enter(phase.value);

// Roles follow the block being made; while they rotate, the previous block's roles stay drawn.
const roleHeight = computed(() => (phase.value === 'rotate' ? state.value.height - 1 : state.value.height));
const leader = computed(() => leaderOf(roleHeight.value));
const collector = computed(() => collectorOf(roleHeight.value));
const voters = computed(() => votingPeers(roleHeight.value));
const others = (source: number) => Array.from({ length: PEERS }, (_, peer) => peer).filter((peer) => peer !== source);

/** Finalized balances and queues appear partway through the last step. */
const applied = computed(() => phase.value === 'final' && progress.value >= 0.6);
const shownState = computed(() => (applied.value ? applyBlock(state.value, block.value) : state.value));

const fanOut = (order: number) => [0.05 + order * 0.03, 0.65 + order * 0.03] as const;
const gossipWindow = (order: number) => [0.05 + order * 0.03, 0.7 + order * 0.03] as const;
const buildWindow = (order: number) => [0.08 + order * 0.08, 0.6 + order * 0.08] as const;
const voteWindow = (order: number) => [0.12 + order * 0.1, 0.55 + order * 0.1] as const;
const arrived = (window: readonly [number, number]) => progress.value >= window[1];

function voteArrived(peer: number): boolean {
  if (peer === collector.value) return progress.value >= 0.05;
  const order = voters.value.filter((voter) => voter !== collector.value).indexOf(peer);
  return order >= 0 && arrived(voteWindow(order));
}

function queued(peer: number): number {
  const pending = shownState.value.pending.length;
  if (phase.value === 'sign' && peer === ENTRY_PEER && progress.value >= 0.9) return pending + 1;
  if (phase.value === 'gossip' && peer !== ENTRY_PEER) {
    const order = others(ENTRY_PEER).indexOf(peer);
    if (!arrived(gossipWindow(order))) return pending - 1;
  }
  return pending;
}

function toneOf(peer: number): PeerTone {
  const voting = voters.value.includes(peer);
  switch (phase.value) {
    case 'propose': {
      const order = others(leader.value).indexOf(peer);
      return peer === leader.value || arrived(fanOut(order)) ? 'received' : 'idle';
    }
    case 'execute':
      return 'received';
    case 'prepare':
      return voting && voteArrived(peer) ? 'prepare' : 'received';
    case 'prepareCert':
      return voting ? 'prepare' : 'received';
    case 'commit':
      return voting ? (voteArrived(peer) ? 'commit' : 'prepare') : 'received';
    case 'commitCert':
    case 'final':
      return voting ? 'commit' : 'received';
    default:
      return 'idle';
  }
}

function checkOpacity(peer: number): number {
  if (phase.value === 'execute') return Math.max(0, Math.min(1, (progress.value - peer * 0.06) * 3));
  return ['prepare', 'prepareCert', 'commit', 'commitCert', 'final'].includes(phase.value) ? 1 : 0;
}

const peers = computed(() =>
  Array.from({ length: PEERS }, (_, index) => {
    const [x, y] = peerCenter(layout.value, index);
    return {
      index,
      x,
      y,
      slots: Array.from({ length: BLOCK_SLOTS }, (__, slot) => queueSlotCenter(layout.value, index, slot)),
      queued: queued(index),
      tone: toneOf(index),
      standby: isStandby(roleHeight.value, index),
      check: checkOpacity(index),
    };
  })
);

const voteTally = computed(() => voters.value.filter((peer) => voteArrived(peer)).length);
/** A halo behind a busy role's badge pulses; the label itself stays fully opaque. */
const glow = (active: boolean) => (active ? Math.abs(Math.cos(progress.value * Math.PI * 3)) : 0);

const badges = computed(() => {
  const leaderSlot = phase.value === 'rotate' ? state.value.height - 1 + travel(progress.value, 0, 1) : leaderOf(state.value.height);
  const tallying = phase.value === 'prepare' || phase.value === 'commit';
  const collectorLabel = tallying
    ? t('blockRound.labels.collectorTally', { count: formatNumber(voteTally.value), quorum: formatNumber(QUORUM) })
    : t('blockRound.labels.collector');
  const [leaderX, leaderY] = badgeCenter(layout.value, leaderSlot);
  const [collectorX, collectorY] = badgeCenter(layout.value, leaderSlot + QUORUM - 1);
  return [
    {
      role: 'leader',
      label: t('blockRound.labels.leader'),
      width: 96,
      x: leaderX,
      y: leaderY,
      glow: glow(phase.value === 'build' || phase.value === 'propose'),
    },
    {
      role: 'collector',
      label: collectorLabel,
      width: tallying ? 124 : 96,
      x: collectorX,
      y: collectorY,
      glow: glow(tallying),
    },
  ];
});

const flash = computed(() => (applied.value ? changedAccounts(block.value) : new Set<AccountName>()));
const flashOpacity = computed(() => 1 - Math.max(0, Math.min(1, (progress.value - 0.6) / 0.4)));

const cardBuilt = computed(() => ['build', 'propose', 'execute', 'prepare', 'prepareCert', 'commit', 'commitCert', 'final'].includes(phase.value));
const cardText = computed(() => {
  if (!cardBuilt.value) return t('blockRound.labels.nextBlock');
  const count = phase.value === 'build'
    ? block.value.filter((_, order) => arrived(buildWindow(order))).length
    : block.value.length;
  return t('blockRound.labels.blockBuilt', { count: formatNumber(count), peer: formatNumber(leader.value + 1) });
});

const walletText = computed(() => {
  if (!payment.value) return '—';
  const { from, to, amount } = payment.value;
  return `${from} → ${to} ${formatAmount(amount)}`;
});
const walletTextX = computed(() => {
  const { wallet } = layout.value;
  const left = wallet.phone.x + wallet.phone.width + 14;
  return inlineX({ x: left, width: wallet.x + wallet.width - 16 - left }, 0, 'start', rtl.value);
});
const chainBox = computed(() => ({ x: layout.value.chain.x, width: layout.value.chain.width }));
const applyLabelX = computed(() => mirrorX(layout.value.applyLabel[0], layout.value.applyArrow[0][0], rtl.value));

const chainEntries = computed(() => {
  const shift = phase.value === 'final' ? travel(progress.value, 0, 0.6) : 0;
  const step = layout.value.chain.centers[1]! - layout.value.chain.centers[0]!;
  const entries = state.value.chain;
  return entries.map((entry, order) => ({
    ...entry,
    x: layout.value.chain.x + layout.value.chain.width / 2,
    y: layout.value.chain.centers[0]! + (order + shift) * step,
    opacity: order === entries.length - 1 ? 1 - shift : 1,
    link: order > 0,
  }));
});

const incoming = computed(() => {
  if (phase.value !== 'final' || progress.value <= 0) return null;
  const t0 = travel(progress.value, 0, 0.6);
  const [x, y] = lerp(layout.value.center, chainEntryCenter(layout.value, 0), t0);
  return {
    x,
    y,
    width: layout.value.card.width + (layout.value.chain.width - layout.value.card.width) * t0,
    height: layout.value.card.height + (layout.value.chain.height - layout.value.card.height) * t0,
  };
});

interface FlightPath {
  key: string
  kind: FlyerKind
  tone: FlyerTone
  from: Point
  to: Point
  /** Share of the step, from 0 to 1, during which this flyer travels. */
  span: readonly [number, number]
}

/** Where a flyer is at the current progress, or null outside its span. */
function flyerAt({ key, kind, tone, from, to, span }: FlightPath): Flight | null {
  if (progress.value < span[0] || progress.value >= span[1]) return null;
  const [x, y] = lerp(from, to, travel(progress.value, span[0], span[1]));
  return { key, kind, tone, x, y };
}

const flights = computed(() => {
  const L = layout.value;
  const list: (Flight | null)[] = [];
  switch (phase.value) {
    case 'sign':
      list.push(flyerAt({
        key: 'sign',
        kind: 'ticket',
        tone: 'ticket',
        from: phoneCenter(L),
        to: queueSlotCenter(L, ENTRY_PEER, Math.min(state.value.pending.length, BLOCK_SLOTS - 1)),
        span: [0.05, 0.9],
      }));
      break;
    case 'gossip':
      others(ENTRY_PEER).forEach((peer, order) => list.push(flyerAt({
        key: `gossip-${peer}`, kind: 'ticket', tone: 'ticket', from: peerCenter(L, ENTRY_PEER), to: peerCenter(L, peer), span: gossipWindow(order),
      })));
      break;
    case 'build':
      block.value.forEach((_, order) => list.push(flyerAt({
        key: `build-${order}`, kind: 'ticket', tone: 'ticket', from: queueSlotCenter(L, leader.value, order), to: L.center, span: buildWindow(order),
      })));
      break;
    case 'propose':
      others(leader.value).forEach((peer, order) => list.push(flyerAt({
        key: `propose-${peer}`, kind: 'block', tone: 'block', from: peerCenter(L, leader.value), to: peerCenter(L, peer), span: fanOut(order),
      })));
      break;
    case 'prepare':
    case 'commit':
      voters.value
        .filter((peer) => peer !== collector.value)
        .forEach((peer, order) =>
          list.push(flyerAt({
            key: `${phase.value}-${peer}`,
            kind: 'vote',
            tone: phase.value === 'prepare' ? 'prepare' : 'commit',
            from: peerCenter(L, peer),
            to: peerCenter(L, collector.value),
            span: voteWindow(order),
          }))
        );
      break;
    case 'prepareCert':
    case 'commitCert':
      others(collector.value).forEach((peer, order) => list.push(flyerAt({
        key: `${phase.value}-${peer}`, kind: 'cert', tone: 'cert', from: peerCenter(L, collector.value), to: peerCenter(L, peer), span: fanOut(order),
      })));
      break;
    default:
      break;
  }
  return list.filter((entry): entry is Flight => entry !== null);
});

const activeStage = computed(() => stageOf(phase.value));
function stageState(index: number): 'active' | 'done' | 'pending' {
  const active = activeStage.value;
  if (active === index) return 'active';
  return active !== null && index < active ? 'done' : 'pending';
}

const caption = computed(() => {
  const entry = formatNumber(ENTRY_PEER + 1);
  const collectorNumber = formatNumber(collector.value + 1);
  switch (phase.value) {
    case 'idle':
      return t('blockRound.captions.idle');
    case 'sign':
      return payment.value
        ? t('blockRound.captions.sign', { from: payment.value.from, to: payment.value.to, amount: formatAmount(payment.value.amount), peer: entry })
        : '';
    case 'gossip':
      return t('blockRound.captions.gossip', { peer: entry });
    case 'build':
      return t('blockRound.captions.build', { peer: formatNumber(leader.value + 1) });
    case 'propose':
      return t('blockRound.captions.propose');
    case 'execute':
      return t('blockRound.captions.execute');
    case 'prepare':
      return t('blockRound.captions.prepare', { voters: formatNumber(QUORUM), peer: collectorNumber });
    case 'prepareCert':
      return t('blockRound.captions.prepareCert', { peer: collectorNumber, votes: formatNumber(QUORUM), others: formatNumber(PEERS - 1) });
    case 'commit':
      return t('blockRound.captions.commit', { voters: formatNumber(QUORUM), peer: collectorNumber });
    case 'commitCert':
      return t('blockRound.captions.commitCert', { votes: formatNumber(QUORUM), peer: collectorNumber, height: formatNumber(state.value.height) });
    case 'final':
      return t('blockRound.captions.final');
    case 'rotate':
      return t('blockRound.captions.rotate');
    default:
      return '';
  }
});

const totalMs = computed(() => (reducedMotion.value === 'reduce' ? 0 : animationMs.value) + readingTimeMs(caption.value));
/** Text alternative for the drawing: the finalized height and every balance. */
const summary = computed(() => {
  const balances = ACCOUNTS.map((account) => `${account} ${formatAmount(shownState.value.balances[account])}`);
  return t('blockRound.summary', {
    height: formatNumber(shownState.value.height - 1),
    balances: formatList(locale.value, balances),
  });
});
const timerPercent = computed(() => Math.min(100, (100 * elapsed.value) / totalMs.value));

// Hidden tabs stop the clock, so a frame step is capped only to absorb an occasional
// stall: slow devices drawing a few frames a second still play in real time.
const MAX_FRAME_STEP_MS = 250;
const frames = useRafFn(({ delta }) => {
  if (paused.value) return;
  elapsed.value += Math.min(MAX_FRAME_STEP_MS, delta) * speed.value;
  if (elapsed.value >= totalMs.value) advance();
});
// Resuming restarts the frame clock, so time spent hidden never counts towards the step.
watch(visibility, (value) => (value === 'visible' ? frames.resume() : frames.pause()), { immediate: true });

function formatNumber(value: number): string {
  return new Intl.NumberFormat(intlLocale(locale.value)).format(value);
}

function formatAmount(value: number): string {
  return new Intl.NumberFormat(intlLocale(locale.value), { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }).format(value);
}

defineExpose({ advance, step });
</script>

<style lang="scss">
@use '@/shared/ui/styles/main' as *;

// White role labels on these fills keep at least 4.5:1 contrast in both themes.
$leader-fill: color-mix(in srgb, theme-color('chart-accent') 78%, #000);
$collector-fill: color-mix(in srgb, theme-color('chart-series-1') 78%, #000);

.block-round {
  display: grid;
  gap: size(1.5);
  min-width: 0;

  &__rail {
    display: flex;
    flex-wrap: wrap;
    gap: size(0.75);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  &__stage {
    @include tpg-s4;
    display: inline-flex;
    align-items: center;
    gap: size(0.75);
    padding: size(0.75) size(1.5);
    border-radius: 999px;
    border: 1px solid theme-color('dash-axis');
    background: theme-color('dash-well');
    color: theme-color('content-primary');

    &[data-state='done'] {
      border-color: theme-color('chart-accent');
      background: color-mix(in srgb, theme-color('chart-accent') 12%, theme-color('dash-well'));
    }

    &[data-state='active'] {
      border-color: $leader-fill;
      background: $leader-fill;
      color: #fff;
      font-weight: 700;
    }
  }

  &__stage-number {
    font-variant-numeric: tabular-nums;
  }

  &__svg {
    display: block;
    width: 100%;
    height: auto;
    @include dash-well-surface(size(2));

    text {
      fill: theme-color('content-primary');
      font-family: inherit;
    }
  }

  &__mono {
    font-family: 'JetBrainsMono', ui-monospace, monospace;
  }

  &__svg &__muted,
  &__muted {
    fill: theme-color('content-secondary');
  }

  &__arrows line {
    stroke: theme-color('dash-axis');
    stroke-width: 2;
  }

  &__arrowhead {
    fill: theme-color('dash-axis');
  }

  &__panel {
    fill: color-mix(in srgb, theme-color('dash-grid') 55%, theme-color('dash-well'));
    stroke: theme-color('dash-axis');
    stroke-width: 2;
  }

  &__phone {
    fill: theme-color('dash-well');
    stroke: theme-color('dash-axis');
    stroke-width: 2.5;

    &[data-active] {
      stroke: theme-color('chart-series-4');
    }
  }

  &__phone-button {
    fill: theme-color('content-secondary');
  }

  &__ring {
    fill: none;
    stroke: theme-color('dash-axis');
    stroke-width: 2;
    stroke-dasharray: 2 8;
    stroke-linecap: round;
  }

  &__card-box {
    fill: theme-color('dash-well');
    stroke: theme-color('dash-axis');
    stroke-width: 2;
    stroke-dasharray: 6 5;

    &--built {
      stroke: theme-color('chart-accent');
      stroke-dasharray: none;
    }
  }

  &__peer-box {
    fill: theme-color('dash-well');
    stroke: theme-color('dash-axis');
    stroke-width: 2;
  }

  &__peer[data-standby] &__peer-box {
    stroke: theme-color('content-secondary');
    stroke-dasharray: 5 4;
  }

  &__peer[data-standby] &__peer-name {
    fill: theme-color('content-secondary');
  }

  &__peer[data-tone='received'] &__peer-box {
    fill: color-mix(in srgb, theme-color('chart-series-1') 14%, theme-color('dash-well'));
  }

  &__peer[data-tone='prepare'] &__peer-box {
    fill: color-mix(in srgb, theme-color('chart-series-1') 42%, theme-color('dash-well'));
  }

  &__peer[data-tone='commit'] &__peer-box {
    fill: color-mix(in srgb, theme-color('chart-good') 45%, theme-color('dash-well'));
  }

  &__slot {
    fill: color-mix(in srgb, theme-color('dash-grid') 60%, theme-color('dash-well'));
    stroke: theme-color('dash-axis');
    stroke-width: 1;

    &[data-filled] {
      fill: theme-color('chart-series-4');
      stroke: theme-color('chart-series-4');
    }
  }

  &__check {
    fill: theme-color('chart-good') !important;
  }

  &__badge {
    text {
      fill: #fff !important;
      letter-spacing: 0.06em;
    }

    &--leader {
      --block-round-badge: #{$leader-fill};
    }

    &--collector {
      --block-round-badge: #{$collector-fill};
    }
  }

  &__badge-box,
  &__badge-glow {
    fill: var(--block-round-badge);
  }

  &__badge-glow {
    fill-opacity: 0.35;
  }

  &__summary {
    @include dash-visually-hidden;
  }

  &__flash {
    fill: color-mix(in srgb, theme-color('chart-series-4') 30%, transparent);
  }

  &__chain-box {
    fill: theme-color('dash-well');
    stroke: theme-color('chart-good');
    stroke-width: 2;
  }

  &__chain-link {
    stroke: theme-color('chart-good');
    stroke-width: 2;
  }

  &__flyer {
    &--ticket {
      fill: theme-color('chart-series-4');
    }

    &--block {
      fill: theme-color('chart-accent');
    }

    &--prepare {
      fill: color-mix(in srgb, theme-color('chart-series-1') 60%, theme-color('dash-well'));
    }

    &--commit {
      fill: theme-color('chart-good');
    }

    &--cert {
      fill: theme-color('chart-series-1');
    }
  }

  &__bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: size(1.5);
  }

  &__caption {
    @include tpg-s3;
    flex: 1 1 300px;
    min-height: 2.6em;
    display: flex;
    align-items: center;
    margin: 0;
    padding-left: size(1.5);
    border-left: 4px solid theme-color('chart-accent');
    color: theme-color('content-primary');
    line-height: 1.4;
  }

  &__controls {
    display: flex;
    flex-wrap: wrap;
    gap: size(1);
  }

  &__button {
    @include tpg-s4;
    @include dash-key-surface(size(1));
    padding: size(0.875) size(1.75);
    border: 0;
    color: theme-color('content-primary');
    cursor: pointer;

    &:focus-visible {
      outline: 2px solid theme-color('chart-accent');
      outline-offset: 2px;
    }
  }

  &__track {
    height: 3px;
    border-radius: 2px;
    background: theme-color('dash-grid');
    overflow: hidden;
  }

  &__timer {
    height: 100%;
    background: theme-color('chart-accent');
  }

  &__legend {
    @include tpg-s4;
    display: flex;
    flex-wrap: wrap;
    gap: size(1) size(2.25);
    margin: 0;
    padding: 0;
    list-style: none;
    color: theme-color('content-secondary');

    li {
      display: inline-flex;
      align-items: center;
      gap: size(0.75);
    }
  }

  &__chip {
    @include tpg-s5-bold;
    letter-spacing: 0.06em;
    color: #fff;
    border-radius: 4px;
    padding: 2px 6px;

    &--leader {
      background: $leader-fill;
    }

    &--collector {
      background: $collector-fill;
    }
  }

  &__key {
    display: inline-block;
    flex: none;

    &--ticket {
      width: 14px;
      height: 10px;
      border-radius: 2px;
      background: theme-color('chart-series-4');
    }

    &--prepare,
    &--commit {
      width: 12px;
      height: 12px;
      border-radius: 50%;
    }

    &--prepare {
      background: color-mix(in srgb, theme-color('chart-series-1') 60%, theme-color('dash-well'));
    }

    &--commit {
      background: theme-color('chart-good');
    }

    &--cert {
      width: 11px;
      height: 11px;
      margin: 0 2px;
      background: theme-color('chart-series-1');
      transform: rotate(45deg);
    }

    &--standby {
      width: 14px;
      height: 14px;
      border-radius: 3px;
      border: 2px dashed theme-color('content-secondary');
    }
  }

  &__note {
    @include tpg-s4;
    margin: 0;
    color: theme-color('content-secondary');
  }
}
</style>
