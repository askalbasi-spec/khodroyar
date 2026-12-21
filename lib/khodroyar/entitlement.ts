/** منطق خالص و آزمون‌پذیر اشتراک «خودرویار پرو». */

/** اگر بازار در دسترس نباشد (آفلاین)، اشتراکِ تأییدشده تا این مدت معتبر می‌ماند. */
export const OFFLINE_GRACE_DAYS = 7;
const DAY_MS = 86_400_000;

export interface CachedEntitlement {
  active: boolean;
  productId?: string;
  /** آخرین زمانی که بازار وضعیت را تأیید کرده است (ISO). */
  verifiedAt: string;
}

export interface PurchaseLike {
  productId: string;
  purchaseState: string;
}

export function pickActiveSubscription<T extends PurchaseLike>(purchases: T[], productIds: string[]): T | null {
  return purchases.find((item) => productIds.includes(item.productId) && item.purchaseState === "PURCHASED") ?? null;
}

export function isEntitlementValid(cache: CachedEntitlement | null, now = Date.now()): boolean {
  if (!cache || !cache.active) return false;
  const verified = Date.parse(cache.verifiedAt);
  if (!Number.isFinite(verified)) return false;
  // ساعت دستگاه عقب برده شده باشد (verified در آینده) معتبر نیست.
  if (verified > now + 5 * 60_000) return false;
  return now - verified <= OFFLINE_GRACE_DAYS * DAY_MS;
}

export function parseCachedEntitlement(raw: string | null): CachedEntitlement | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<CachedEntitlement>;
    if (typeof value.active !== "boolean" || typeof value.verifiedAt !== "string") return null;
    return { active: value.active, productId: typeof value.productId === "string" ? value.productId : undefined, verifiedAt: value.verifiedAt };
  } catch {
    return null;
  }
}

/** تبلیغ تمام‌صفحه: حداقل فاصله و حداقل تعداد ثبت پیش از اولین نمایش. */
export const INTERSTITIAL_MIN_INTERVAL_MS = 5 * 60_000;
export const INTERSTITIAL_MIN_ACTIONS = 6;

export function shouldShowInterstitial(
  state: { actions: number; lastShownAt: number | null },
  now = Date.now(),
): boolean {
  if (state.actions < INTERSTITIAL_MIN_ACTIONS) return false;
  if (state.lastShownAt !== null && now - state.lastShownAt < INTERSTITIAL_MIN_INTERVAL_MS) return false;
  return true;
}
