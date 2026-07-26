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
 * Core gacha engine. Each instance owns one banner's independent pity,
 * guarantees, history, and precombined item pools.
 */
export class GachaSystem {
  readonly History: ItemData[] = [];
  private readonly goldItemRecords: GoldItemRecord[] = [];

  private nonGoldGachaCountValue = 0;
  private nonPurpleGachaCountValue = 0;
  private missedGoldEventItem = false;
  private missedPurpleEventItem = false;

  constructor(
    readonly Type: GachaType,
    private readonly goldItemPool: readonly ItemData[],
    private readonly eventGoldItemPool: readonly ItemData[],
    private readonly purpleItemPool: readonly ItemData[],
    private readonly eventPurpleItemPool: readonly ItemData[],
    private readonly blueItemPool: readonly ItemData[],
  ) {}

  get goldItemRecordList(): readonly GoldItemRecord[] {
    return this.goldItemRecords;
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
    this.History.length = 0;
    this.goldItemRecords.length = 0;
    this.nonGoldGachaCountValue = 0;
    this.nonPurpleGachaCountValue = 0;
    this.missedGoldEventItem = false;
    this.missedPurpleEventItem = false;
  }

  get nonGoldGachaCount(): number {
    return this.nonGoldGachaCountValue;
  }

  get nonPurpleGachaCount(): number {
    return this.nonPurpleGachaCountValue;
  }

  get isGuaranteed(): boolean {
    return this.missedGoldEventItem;
  }

  get isPurpleGuaranteed(): boolean {
    return this.missedPurpleEventItem;
  }

  get hasEventItems(): boolean {
    return this.eventGoldItemPool.length > 0;
  }

  private doGacha(): ItemData {
    const isEventBanner = this.Type !== GachaType.Ordinary;
    const isGold = this.Type === GachaType.EventLightCone
      ? this.isGoldLightCone()
      : this.isGoldAvatar();

    if (isGold) {
      const pullsSinceLastGold = this.nonGoldGachaCountValue + 1;
      this.nonGoldGachaCountValue = 0;
      this.nonPurpleGachaCountValue = 0;

      const result = this.getGoldItem(this.missedGoldEventItem);
      const isMissed = isEventBanner && !this.eventGoldItemPool.includes(result);
      this.missedGoldEventItem = isMissed;
      this.goldItemRecords.push({ item: result, pullsSinceLastGold, isMissed });
      return result;
    }

    if (this.isPurpleItem()) {
      this.nonGoldGachaCountValue++;
      this.nonPurpleGachaCountValue = 0;

      const result = this.getPurpleItem(this.missedPurpleEventItem);
      this.missedPurpleEventItem =
        this.eventPurpleItemPool.length > 0 &&
        !this.eventPurpleItemPool.includes(result);
      return result;
    }

    this.nonGoldGachaCountValue++;
    this.nonPurpleGachaCountValue++;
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
    if (this.nonGoldGachaCountValue > GOLD_AVATAR_RATE_UP_THRESHOLD) {
      return GOLD_AVATAR_BASE_PROBABILITY +
        (this.nonGoldGachaCountValue + 1 - GOLD_AVATAR_RATE_UP_THRESHOLD) *
          GOLD_AVATAR_RATE_UP_STEP;
    }
    return GOLD_AVATAR_BASE_PROBABILITY;
  }

  private getGoldLightConeProbability(): number {
    if (this.nonGoldGachaCountValue > GOLD_LIGHT_CONE_RATE_UP_THRESHOLD) {
      return GOLD_LIGHT_CONE_BASE_PROBABILITY +
        (this.nonGoldGachaCountValue + 1 - GOLD_LIGHT_CONE_RATE_UP_THRESHOLD) *
          GOLD_LIGHT_CONE_RATE_UP_STEP;
    }
    return GOLD_LIGHT_CONE_BASE_PROBABILITY;
  }

  private getPurpleItemProbability(): number {
    if (this.nonPurpleGachaCountValue > PURPLE_ITEM_RATE_UP_THRESHOLD) {
      return PURPLE_ITEM_BASE_PROBABILITY +
        (this.nonPurpleGachaCountValue + 1 - PURPLE_ITEM_RATE_UP_THRESHOLD) *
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
