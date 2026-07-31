import {
  GachaType,
  type GoldItemRecord,
  type ItemData,
} from '@/types';

const GOLD_AVATAR_RATE_UP_THRESHOLD = 73;
const GOLD_LIGHT_CONE_RATE_UP_THRESHOLD = 65;
const PURPLE_ITEM_RATE_UP_THRESHOLD = 8;

const GOLD_AVATAR_BASE_PROBABILITY = 6;
const GOLD_LIGHT_CONE_BASE_PROBABILITY = 8;
const GOLD_AVATAR_RATE_UP_STEP = 60;
const GOLD_LIGHT_CONE_RATE_UP_STEP = 70;
const PURPLE_ITEM_BASE_PROBABILITY = 51;
const PURPLE_ITEM_RATE_UP_STEP = 500;

const EVENT_AVATAR_PROBABILITY = 500;
const EVENT_LIGHT_CONE_PROBABILITY = 750;

function pickRandom<T>(pool: readonly T[]): T {
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Mutable pull-session state. Multiple banner systems can reference the same
 * instance to share pity, guarantees, history, and statistics while retaining
 * their own banner-specific item pools.
 */
export class GachaSessionState {
  readonly History: ItemData[] = [];
  readonly goldItemRecords: GoldItemRecord[] = [];

  nonGoldGachaCount = 0;
  nonPurpleGachaCount = 0;
  missedGoldEventItem = false;
  missedPurpleEventItem = false;

  reset(): void {
    this.History.length = 0;
    this.goldItemRecords.length = 0;
    this.nonGoldGachaCount = 0;
    this.nonPurpleGachaCount = 0;
    this.missedGoldEventItem = false;
    this.missedPurpleEventItem = false;
  }
}

/**
 * Core gacha engine. Each instance owns one banner's item pools and operates
 * on an injected pull-session state. Without an injected state, the banner
 * receives its own independent session.
 */
export class GachaSystem {
  constructor(
    readonly Type: GachaType,
    private readonly goldItemPool: readonly ItemData[],
    private readonly eventGoldItemPool: readonly ItemData[],
    private readonly purpleItemPool: readonly ItemData[],
    private readonly eventPurpleItemPool: readonly ItemData[],
    private readonly blueItemPool: readonly ItemData[],
    readonly sessionState = new GachaSessionState(),
  ) {}

  get History(): ItemData[] {
    return this.sessionState.History;
  }

  get goldItemRecordList(): readonly GoldItemRecord[] {
    return this.sessionState.goldItemRecords;
  }

  pull(): ItemData {
    const result = this.doGacha();
    this.History.push(result);
    return result;
  }

  pull10(): ItemData[] {
    const results = Array.from({ length: 10 }, () => this.doGacha());
    this.History.push(...results);
    return results;
  }

  reset(): void {
    this.sessionState.reset();
  }

  get nonGoldGachaCount(): number {
    return this.sessionState.nonGoldGachaCount;
  }

  get nonPurpleGachaCount(): number {
    return this.sessionState.nonPurpleGachaCount;
  }

  get isGuaranteed(): boolean {
    return this.sessionState.missedGoldEventItem;
  }

  get isPurpleGuaranteed(): boolean {
    return this.sessionState.missedPurpleEventItem;
  }

  get hasEventItems(): boolean {
    return this.eventGoldItemPool.length > 0;
  }

  private doGacha(): ItemData {
    const state = this.sessionState;
    const isEventBanner = this.Type !== GachaType.Ordinary;
    const isGold = this.Type === GachaType.EventLightCone
      ? this.isGoldLightCone()
      : this.isGoldAvatar();

    if (isGold) {
      const pullsSinceLastGold = state.nonGoldGachaCount + 1;
      state.nonGoldGachaCount = 0;
      state.nonPurpleGachaCount = 0;

      const result = this.getGoldItem(state.missedGoldEventItem);
      const isMissed = isEventBanner && !this.eventGoldItemPool.includes(result);
      state.missedGoldEventItem = isMissed;
      state.goldItemRecords.push({ item: result, pullsSinceLastGold, isMissed });
      return result;
    }

    if (this.isPurpleItem()) {
      state.nonGoldGachaCount++;
      state.nonPurpleGachaCount = 0;

      const result = this.getPurpleItem(state.missedPurpleEventItem);
      state.missedPurpleEventItem =
        this.eventPurpleItemPool.length > 0 &&
        !this.eventPurpleItemPool.includes(result);
      return result;
    }

    state.nonGoldGachaCount++;
    state.nonPurpleGachaCount++;
    return pickRandom(this.blueItemPool);
  }

  private getGoldItem(isRateUp: boolean): ItemData {
    if (this.Type === GachaType.Ordinary) {
      return pickRandom(this.goldItemPool);
    }
    if (this.isEvent(this.Type === GachaType.EventAvatar) || isRateUp) {
      return pickRandom(this.eventGoldItemPool);
    }
    return pickRandom(this.goldItemPool);
  }

  private getPurpleItem(isRateUp: boolean): ItemData {
    if (this.Type === GachaType.Ordinary) {
      return pickRandom(this.purpleItemPool);
    }
    if (
      this.eventPurpleItemPool.length > 0 &&
      (this.isEvent(this.Type === GachaType.EventAvatar) || isRateUp)
    ) {
      return pickRandom(this.eventPurpleItemPool);
    }
    return pickRandom(this.purpleItemPool);
  }

  private getGoldAvatarProbability(): number {
    const count = this.sessionState.nonGoldGachaCount;
    if (count > GOLD_AVATAR_RATE_UP_THRESHOLD) {
      return GOLD_AVATAR_BASE_PROBABILITY +
        (count + 1 - GOLD_AVATAR_RATE_UP_THRESHOLD) *
          GOLD_AVATAR_RATE_UP_STEP;
    }
    return GOLD_AVATAR_BASE_PROBABILITY;
  }

  private getGoldLightConeProbability(): number {
    const count = this.sessionState.nonGoldGachaCount;
    if (count > GOLD_LIGHT_CONE_RATE_UP_THRESHOLD) {
      return GOLD_LIGHT_CONE_BASE_PROBABILITY +
        (count + 1 - GOLD_LIGHT_CONE_RATE_UP_THRESHOLD) *
          GOLD_LIGHT_CONE_RATE_UP_STEP;
    }
    return GOLD_LIGHT_CONE_BASE_PROBABILITY;
  }

  private getPurpleItemProbability(): number {
    const count = this.sessionState.nonPurpleGachaCount;
    if (count > PURPLE_ITEM_RATE_UP_THRESHOLD) {
      return PURPLE_ITEM_BASE_PROBABILITY +
        (count + 1 - PURPLE_ITEM_RATE_UP_THRESHOLD) *
          PURPLE_ITEM_RATE_UP_STEP;
    }
    return PURPLE_ITEM_BASE_PROBABILITY;
  }

  private isEvent(isAvatar: boolean): boolean {
    const probability = isAvatar
      ? EVENT_AVATAR_PROBABILITY
      : EVENT_LIGHT_CONE_PROBABILITY;
    return Math.floor(Math.random() * 1000) < probability;
  }

  private isGoldAvatar(): boolean {
    return Math.floor(Math.random() * 1000) < this.getGoldAvatarProbability();
  }

  private isGoldLightCone(): boolean {
    return Math.floor(Math.random() * 1000) < this.getGoldLightConeProbability();
  }

  private isPurpleItem(): boolean {
    return Math.floor(Math.random() * 1000) < this.getPurpleItemProbability();
  }
}
