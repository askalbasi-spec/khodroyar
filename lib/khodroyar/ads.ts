import { useEffect } from "react";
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

const interstitial = { actions: 0, lastShownAt: null as number | null, busy: false };

/** پس از هر ثبت موفق (هزینه/سرویس/موعد) صدا زده شود. فقط کاربر رایگان تبلیغ می‌بیند. */
export function noteUserActionForAds(isPro: boolean): void {
  if (isPro || !MONETIZATION.tapsellInterstitialZone) return;
  interstitial.actions += 1;
  if (interstitial.busy || !shouldShowInterstitial(interstitial)) return;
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
    if (!enabled || !MONETIZATION.tapsellBannerZone) return;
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
