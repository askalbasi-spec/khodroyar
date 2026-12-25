import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Platform } from "react-native";

import { BazaarBilling } from "../../modules/bazaar-billing/src";
import { MONETIZATION } from "./monetization-config";
import { computeUnlocks, parseCachedEntitlement, pickActiveSubscription } from "./entitlement";
import type { CachedEntitlement } from "./entitlement";

const KEY = "khodroyar.pro.v1";

export type BillingStatus = "idle" | "checking" | "purchasing" | "unavailable";
export type BillingResult = { ok: true } | { ok: false; message: string };

type ProContextValue = {
  /** اشتراک فعال یا خرید کلی */
  isPro: boolean;
  /** بدون تبلیغ (پرو یا خرید «حذف تبلیغات») */
  adsFree: boolean;
  /** تم‌ها و پس‌زمینه‌ها (پرو یا خرید «بستهٔ تم») */
  themesUnlocked: boolean;
  status: BillingStatus;
  /** آیا خرید در این نسخه ممکن است (اندروید + ماژول بازار + کلید RSA). */
  billingAvailable: boolean;
  subscribe: (plan: "monthly" | "yearly") => Promise<BillingResult>;
  restore: () => Promise<BillingResult>;
  /** خرید یک‌باره: "noAds" | "themePack" | "lifetime" */
  buy: (item: "noAds" | "themePack" | "lifetime") => Promise<BillingResult>;
};

const ProContext = createContext<ProContextValue | null>(null);
const skus = () => [MONETIZATION.skuMonthly, MONETIZATION.skuYearly];
const oneTimeSkus = () => [MONETIZATION.skuNoAds, MONETIZATION.skuThemePack, MONETIZATION.skuLifetime];

function errorMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  if (code === "E_CANCELED") return "خرید لغو شد.";
  if (code === "E_CONNECT" || code === "E_NOT_CONNECTED") return "اتصال به کافه‌بازار برقرار نشد. مطمئن شوید بازار نصب و وارد حساب شده است.";
  if (code === "E_BEGIN") return "شروع پرداخت ممکن نشد. بازار را به‌روز کنید و دوباره تلاش کنید.";
  return "پرداخت انجام نشد. دوباره تلاش کنید.";
}

export function ProProvider({ children }: { children: React.ReactNode }) {
  const billingAvailable = Platform.OS === "android" && !!BazaarBilling;
  const [cache, setCache] = useState<CachedEntitlement | null>(null);
  const [status, setStatus] = useState<BillingStatus>("idle");
  const connected = useRef(false);

  const writeCache = useCallback(async (next: CachedEntitlement) => {
    setCache(next);
    try { await AsyncStorage.setItem(KEY, JSON.stringify(next)); } catch { /* حافظهٔ پنهان فقط بهینه‌سازی است */ }
  }, []);

  const ensureConnected = useCallback(async () => {
    if (!BazaarBilling) throw Object.assign(new Error("unavailable"), { code: "E_NOT_CONNECTED" });
    if (!connected.current) {
      await BazaarBilling.connect(MONETIZATION.bazaarRsaKey);
      connected.current = true;
    }
  }, []);

  const verify = useCallback(async (): Promise<BillingResult> => {
    try {
      await ensureConnected();
      const list = await BazaarBilling!.getActiveSubscriptions();
      const active = pickActiveSubscription(list, skus());
      const bought = await BazaarBilling!.getPurchasedProducts();
      const owned = bought.filter((item) => item.purchaseState === "PURCHASED" && oneTimeSkus().includes(item.productId)).map((item) => item.productId);
      await writeCache({ active: !!active, productId: active?.productId, owned, verifiedAt: new Date().toISOString() });
      return { ok: true };
    } catch (error) {
      connected.current = false;
      // اگر بازار در دسترس نبود، وضعیت ذخیره‌شده تا پایان مهلت آفلاین معتبر می‌ماند.
      return { ok: false, message: errorMessage(error) };
    }
  }, [ensureConnected, writeCache]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        if (alive) setCache(parseCachedEntitlement(raw));
      } catch { /* ادامه بدون حافظهٔ پنهان */ }
      if (!billingAvailable) return;
      setStatus("checking");
      await verify();
      if (alive) setStatus("idle");
    })();
    return () => { alive = false; void BazaarBilling?.disconnect().catch(() => undefined); connected.current = false; };
  }, [billingAvailable, verify]);

  const subscribe = useCallback(async (plan: "monthly" | "yearly"): Promise<BillingResult> => {
    if (!billingAvailable) return { ok: false, message: "پرداخت فقط در نسخهٔ نصب‌شده از کافه‌بازار در دسترس است." };
    setStatus("purchasing");
    try {
      await ensureConnected();
      const sku = plan === "monthly" ? MONETIZATION.skuMonthly : MONETIZATION.skuYearly;
      const purchase = await BazaarBilling!.subscribe(sku, "khodroyar-pro");
      if (purchase.purchaseState !== "PURCHASED") return { ok: false, message: "پرداخت تأیید نشد." };
      await writeCache({ active: true, productId: purchase.productId, owned: cache?.owned ?? [], verifiedAt: new Date().toISOString() });
      return { ok: true };
    } catch (error) {
      connected.current = false;
      return { ok: false, message: errorMessage(error) };
    } finally {
      setStatus("idle");
    }
  }, [billingAvailable, cache, ensureConnected, writeCache]);

  const buy = useCallback(async (item: "noAds" | "themePack" | "lifetime"): Promise<BillingResult> => {
    if (!billingAvailable) return { ok: false, message: "پرداخت فقط در نسخهٔ نصب‌شده از کافه‌بازار در دسترس است." };
    setStatus("purchasing");
    try {
      await ensureConnected();
      const sku = item === "noAds" ? MONETIZATION.skuNoAds : item === "themePack" ? MONETIZATION.skuThemePack : MONETIZATION.skuLifetime;
      const purchase = await BazaarBilling!.purchase(sku, "khodroyar-" + item);
      if (purchase.purchaseState !== "PURCHASED") return { ok: false, message: "پرداخت تأیید نشد." };
      const prev = cache?.owned ?? [];
      await writeCache({
        active: cache?.active ?? false,
        productId: cache?.productId,
        owned: Array.from(new Set([...prev, purchase.productId])),
        verifiedAt: new Date().toISOString(),
      });
      return { ok: true };
    } catch (error) {
      connected.current = false;
      return { ok: false, message: errorMessage(error) };
    } finally {
      setStatus("idle");
    }
  }, [billingAvailable, cache, ensureConnected, writeCache]);

  const restore = useCallback(async (): Promise<BillingResult> => {
    if (!billingAvailable) return { ok: false, message: "بازیابی فقط در نسخهٔ بازار ممکن است." };
    setStatus("checking");
    const result = await verify();
    setStatus("idle");
    return result;
  }, [billingAvailable, verify]);

  const value = useMemo<ProContextValue>(() => {
    const unlocks = computeUnlocks(cache, { noAds: MONETIZATION.skuNoAds, themePack: MONETIZATION.skuThemePack, lifetime: MONETIZATION.skuLifetime });
    return { isPro: unlocks.pro, adsFree: unlocks.adsFree, themesUnlocked: unlocks.themes, status, billingAvailable, subscribe, restore, buy };
  }, [cache, status, billingAvailable, subscribe, restore, buy]);

  return <ProContext.Provider value={value}>{children}</ProContext.Provider>;
}

export function usePro(): ProContextValue {
  const ctx = useContext(ProContext);
  if (!ctx) throw new Error("usePro must be used inside ProProvider");
  return ctx;
}
