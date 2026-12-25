import { createElement, useEffect, useState, type ReactElement } from "react";
import { Platform } from "react-native";

import { MONETIZATION } from "./monetization-config";
import { shouldShowInterstitial } from "./entitlement";

type TapsellModule = typeof import("@react-native-tapsell-mediation/tapsell");

/** ماژول بومی تپسل فقط در build اندروید وجود دارد؛ در Expo Go/وب بی‌صدا غیرفعال می‌شود. */
function loadTapsell(): TapsellModule | null {
  if (Platform.OS !== "android") return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("@react-native-tapsell-mediation/tapsell") as TapsellModule;
  } catch {
    return null;
  }
}

let tapsellReady: Promise<void> | null = null;

/** راه‌اندازی دستی و ایمن تپسل (یک بار). هر خطایی بی‌صدا نادیده گرفته می‌شود تا اپ هرگز به‌خاطر تبلیغ نشکند. */
function ensureTapsell(tapsell: TapsellModule): Promise<void> {
  if (!tapsellReady) {
    tapsellReady = Promise.resolve()
      .then(() => tapsell.initialize())
      .catch(() => { tapsellReady = null; throw new Error("tapsell-init-failed"); });
  }
  return tapsellReady;
}

type AdiveryModule = typeof import("adivery");

const adiveryEnabled = () => Platform.OS === "android" && !!MONETIZATION.adiveryAppId;

function loadAdivery(): AdiveryModule | null {
  if (!adiveryEnabled()) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("adivery") as AdiveryModule;
  } catch {
    return null;
  }
}

let adiveryReady = false;
function ensureAdivery(mod: AdiveryModule): boolean {
  if (adiveryReady) return true;
  try {
    mod.Adivery.configure(MONETIZATION.adiveryAppId);
    if (MONETIZATION.adiveryInterstitialPlacement) mod.Adivery.prepareInterstitialAd(MONETIZATION.adiveryInterstitialPlacement);
    adiveryReady = true;
  } catch {
    adiveryReady = false;
  }
  return adiveryReady;
}

/** بنر آدیوری؛ اگر آدیوری تنظیم نشده یا بنر خالی باشد null برمی‌گرداند. */
export function AdiveryBannerBar({ bottom }: { bottom: number }): ReactElement | null {
  const [mod] = useState(() => {
    const m = loadAdivery();
    return m && MONETIZATION.adiveryBannerPlacement && ensureAdivery(m) ? m : null;
  });
  if (!mod) return null;
  return createBannerElement(mod, bottom);
}

function createBannerElement(mod: AdiveryModule, bottom: number): ReactElement {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require("react-native") as typeof import("react-native");
  return createElement(
    View,
    { pointerEvents: "box-none", style: { position: "absolute", left: 0, right: 0, bottom, alignItems: "center" } },
    createElement(mod.AdiveryBanner as never, {
      placementId: MONETIZATION.adiveryBannerPlacement,
      bannerSize: mod.Banner,
      style: { width: 320, height: 50 },
      onAdLoaded: () => undefined,
      onAdShown: () => undefined,
      onAdClicked: () => undefined,
      onError: () => undefined,
    } as never),
  );
}

const interstitial = { actions: 0, lastShownAt: null as number | null, busy: false };

/** پس از هر ثبت موفق (هزینه/سرویس/موعد) صدا زده شود. فقط کاربر رایگان تبلیغ می‌بیند. */
export function noteUserActionForAds(isPro: boolean): void {
  const adivery = loadAdivery();
  if (isPro || (!MONETIZATION.tapsellInterstitialZone && !(adivery && MONETIZATION.adiveryInterstitialPlacement))) return;
  interstitial.actions += 1;
  if (interstitial.busy || !shouldShowInterstitial(interstitial)) return;
  if (adivery && MONETIZATION.adiveryInterstitialPlacement) {
    try {
      if (!ensureAdivery(adivery)) return;
      const placement = MONETIZATION.adiveryInterstitialPlacement;
      interstitial.busy = true;
      adivery.Adivery.isLoaded(placement)
        .then((loaded: boolean) => {
          if (loaded) {
            adivery.Adivery.showAd(placement);
            interstitial.lastShownAt = Date.now();
            interstitial.actions = 0;
          }
        })
        .catch(() => undefined)
        .finally(() => { interstitial.busy = false; });
    } catch {
      interstitial.busy = false;
    }
    return;
  }
  const tapsell = loadTapsell();
  if (!tapsell) return;
  interstitial.busy = true;
  ensureTapsell(tapsell)
    .then(() => tapsell.requestInterstitialAd(MONETIZATION.tapsellInterstitialZone))
    .then((adId) => {
      tapsell.showInterstitialAd(adId, {
        onAdImpression: () => { interstitial.lastShownAt = Date.now(); interstitial.actions = 0; },
        onAdClicked: () => undefined,
        onAdFailed: () => { interstitial.busy = false; },
        onAdClosed: () => { interstitial.busy = false; },
      });
    })
    .catch(() => { interstitial.busy = false; });
}

/** بنر ثابت پایین صفحه (بالای تب‌بار). با ورود به پرو بلافاصله برداشته می‌شود. */
export function useBottomBanner(enabled: boolean, bottomMarginPx: number): void {
  useEffect(() => {
    if (!enabled || !MONETIZATION.tapsellBannerZone || MONETIZATION.adiveryAppId) return;
    const tapsell = loadTapsell();
    if (!tapsell) return;
    let cancelled = false;
    let shownId: string | null = null;
    ensureTapsell(tapsell)
      .then(() => tapsell.requestBannerAd(MONETIZATION.tapsellBannerZone, tapsell.BannerSize.BANNER_320_50))
      .then((adId) => {
        if (cancelled) { tapsell.destroyBannerAd(adId); return; }
        shownId = adId;
        tapsell.showBannerAd(
          adId,
          tapsell.BannerPosition.Bottom,
          { onAdImpression: () => undefined, onAdClicked: () => undefined, onAdFailed: () => undefined },
          { bottom: bottomMarginPx },
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      if (shownId) tapsell.destroyBannerAd(shownId);
    };
  }, [enabled, bottomMarginPx]);
}
