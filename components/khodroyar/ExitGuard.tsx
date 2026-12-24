import { usePathname, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { BackHandler, Platform, View } from "react-native";

import { AppButton, ConfirmSheet, Sheet } from "./ui";
import { Text } from "./text";
import { usePalette } from "@/lib/khodroyar/appearance";
import { useGarageStore } from "@/lib/khodroyar/store";
import type { LocalGarageData } from "@/lib/khodroyar/types";

/**
 * هنگام زدن «بازگشت» در صفحهٔ اصلی: می‌پرسد تغییرات ذخیره شود یا نه، و بعد خروج را تأیید می‌گیرد.
 * اطلاعات همیشه فوری ذخیره می‌شود؛ «خروج بدون ذخیره» تغییرات همین نشست را به وضعیت زمان ورود برمی‌گرداند.
 */
export function ExitGuard() {
  const palette = usePalette();
  const router = useRouter();
  const pathname = usePathname();
  const { data, hydrated, replaceData } = useGarageStore();
  const snapshot = useRef<string | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const [ask, setAsk] = useState<"save" | "confirm" | null>(null);
  const [discard, setDiscard] = useState(false);
  const [changed, setChanged] = useState(false);

  useEffect(() => {
    if (hydrated && snapshot.current === null) snapshot.current = JSON.stringify(data);
  }, [hydrated, data]);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (pathname !== "/" && pathname !== "/index") {
        if (router.canGoBack()) return false;
        router.navigate("/");
        return true;
      }
      const hasChanges = snapshot.current !== null && JSON.stringify(dataRef.current) !== snapshot.current;
      setChanged(hasChanges);
      setDiscard(false);
      setAsk(hasChanges ? "save" : "confirm");
      return true;
    });
    return () => sub.remove();
  }, [pathname, router]);

  const exit = () => { setAsk(null); BackHandler.exitApp(); };
  const discardAndConfirm = () => {
    if (snapshot.current) replaceData(JSON.parse(snapshot.current) as LocalGarageData);
    setDiscard(true);
    setAsk("confirm");
  };

  return (
    <>
      <Sheet visible={ask === "save"} title="تغییرات ذخیره شود؟" subtitle="در این نشست اطلاعاتی را ثبت یا تغییر داده‌اید." onClose={() => setAsk(null)}>
        <Text style={{ color: palette.muted, fontSize: 13, lineHeight: 22, textAlign: "right", writingDirection: "rtl" }}>
          «ذخیره» یعنی تغییرات همین‌طور که هست بماند. «بدون ذخیره» یعنی همهٔ تغییرات این بار استفاده لغو شود و اطلاعات به حالت زمان ورود برگردد.
        </Text>
        <AppButton label="ذخیره کن" icon="content-save-outline" onPress={() => setAsk("confirm")} />
        <AppButton label="بدون ذخیره (لغو تغییرات)" icon="undo-variant" tone="danger" onPress={discardAndConfirm} />
        <AppButton label="ماندن در برنامه" tone="outline" onPress={() => setAsk(null)} />
      </Sheet>
      <ConfirmSheet
        visible={ask === "confirm"}
        title="مطمئن هستید از برنامه خارج می‌شوید؟"
        message={changed ? (discard ? "تغییرات این نشست لغو شد." : "تغییرات شما ذخیره شده است.") : "برنامه بسته می‌شود."}
        confirmLabel="بله، خارج شو"
        onCancel={() => setAsk(null)}
        onConfirm={exit}
      />
      <View />
    </>
  );
}
