import Constants from "expo-constants";
import { useRouter, type Href } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";

import { Avatar } from "@/components/khodroyar/auth";
import { Text } from "@/components/khodroyar/text";
import { AppButton, AppIcon, Card, ChoiceChip, ChipRow, ConfirmSheet, Notice, PageHeader, ScreenShell, SectionHeading, Sheet, TextField, usePalette, type KhodroyarIconName } from "@/components/khodroyar/ui";
import { useAppearance, type AppearanceMode } from "@/lib/khodroyar/appearance";
import { THEMES } from "@/lib/khodroyar/palette";
import { useProfile } from "@/lib/khodroyar/profile";
import { testAlarm } from "@/lib/khodroyar/notifications";
import { BackupError, MIN_PASSPHRASE_LENGTH } from "@/lib/khodroyar/backup";
import { pickBackupText, shareBackup, shareCsv, sharePdf } from "@/lib/khodroyar/files";
import { restoreBackup } from "@/lib/khodroyar/backup";
import { MONETIZATION } from "@/lib/khodroyar/monetization-config";
import { usePro } from "@/lib/khodroyar/pro";
import { useGarageStore } from "@/lib/khodroyar/store";

type Busy = "" | "csv" | "pdf" | "backup" | "restore";
type PassphraseMode = "backup" | "restore" | null;

const MODES: { mode: AppearanceMode; label: string }[] = [
  { mode: "system", label: "مطابق دستگاه" },
  { mode: "light", label: "روشن" },
  { mode: "dark", label: "تیره" },
];

export default function SettingsScreen() {
  const palette = usePalette();
  const router = useRouter();
  const { mode, setMode, themeId, activeThemeId, setThemeId } = useAppearance();
  const { profile, resetProfile } = useProfile();
  const { isPro, themesUnlocked } = usePro();
  const { data, preferences, setNotificationsEnabled, updatePreferences, replaceData } = useGarageStore();
  const openStore = () => router.push("/store" as Href);
  const [busy, setBusy] = useState<Busy>("");
  const [notice, setNotice] = useState("");
  const [passMode, setPassMode] = useState<PassphraseMode>(null);
  const [passphrase, setPassphrase] = useState("");
  const [passError, setPassError] = useState("");
  const [pendingRestore, setPendingRestore] = useState<ReturnType<typeof restoreBackup> | null>(null);

  const gated = (action: () => void) => () => { if (isPro) action(); else openStore(); };
  const hasRealData = data.vehicles.some((v) => !v.sample);

  const runShare = async (kind: Busy, action: () => Promise<void>) => {
    setBusy(kind); setNotice("");
    try { await action(); } catch (error) { setNotice(error instanceof Error ? error.message : "عملیات انجام نشد."); }
    setBusy("");
  };

  const submitPassphrase = async () => {
    setPassError("");
    if (passphrase.length < MIN_PASSPHRASE_LENGTH) return setPassError(`گذرواژه باید دست‌کم ${MIN_PASSPHRASE_LENGTH} نویسه باشد.`);
    if (passMode === "backup") {
      setPassMode(null);
      await runShare("backup", () => shareBackup(data, passphrase));
      setPassphrase("");
      setNotice("پشتیبان ساخته شد. گذرواژه را جایی امن نگه دارید؛ بدون آن بازیابی ممکن نیست.");
    } else if (passMode === "restore") {
      setBusy("restore");
      try {
        const text = await pickBackupText();
        if (text === null) { setBusy(""); return; }
        // مشتق‌سازی کلید سنگین است؛ یک فریم فرصت می‌دهیم تا نشانگر انتظار دیده شود.
        await new Promise((resolve) => setTimeout(resolve, 30));
        const restored = restoreBackup(text, passphrase);
        setPendingRestore(restored);
        setPassMode(null);
      } catch (error) {
        setPassError(error instanceof BackupError ? error.message : "بازیابی انجام نشد.");
      }
      setBusy("");
    }
  };

  const applyRestore = () => {
    if (!pendingRestore) return;
    // اسناد: مسیر فایل‌ها در دستگاه دیگر معتبر نیست؛ رکورد می‌ماند و فایل باید دوباره افزوده شود.
    const ok = replaceData(pendingRestore);
    setNotice(ok ? "اطلاعات بازیابی شد." : "بازیابی انجام نشد.");
    setPendingRestore(null);
    setPassphrase("");
  };

  const Row = ({ icon, title, subtitle, onPress, locked, loading }: { icon: KhodroyarIconName; title: string; subtitle: string; onPress: () => void; locked?: boolean; loading?: boolean }) => (
    <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={loading} onPress={onPress}
      style={({ pressed }) => [styles.row, { borderColor: palette.line }, pressed && { opacity: 0.7 }]}>
      <AppIcon name={locked ? "lock-outline" : icon} size={21} color={locked ? palette.muted : palette.accent} />
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: palette.ink }]}>{title}</Text>
        <Text style={[styles.rowSub, { color: palette.muted }]}>{loading ? "در حال انجام…" : subtitle}</Text>
      </View>
      <AppIcon name="chevron-left" size={18} color={palette.muted} />
    </Pressable>
  );

  return (
    <ScreenShell scene="settings">
      <PageHeader eyebrow="خودرویار" title="بیشتر" subtitle="ظاهر، اعلان‌ها، پشتیبان و اشتراک" />

      <Card>
        {profile ? (
          <Pressable accessibilityRole="button" accessibilityLabel="حساب کاربری" onPress={() => router.push("/profile" as Href)} style={styles.proHead}>
            <Avatar avatar={profile.avatar} size={52} />
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: palette.ink }]}>{profile.name}</Text>
              <Text style={[styles.rowSub, { color: palette.muted }]}>@{profile.username} · ویرایش حساب و رمز</Text>
            </View>
            <AppIcon name="chevron-left" size={18} color={palette.muted} />
          </Pressable>
        ) : (
          <View style={styles.proHead}>
            <AppIcon name="account-circle-outline" size={44} color={palette.muted} />
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: palette.ink }]}>حساب کاربری ندارید</Text>
              <Text style={[styles.rowSub, { color: palette.muted }]}>با نام کاربری و رمز، اپ را قفل کنید.</Text>
            </View>
            <AppButton label="ساخت حساب" compact tone="soft" onPress={resetProfile} />
          </View>
        )}
      </Card>

      <Card>
        <View style={styles.proHead}>
          <AppIcon name={isPro ? "star-circle" : "star-circle-outline"} size={26} color={palette.amber} />
          <View style={styles.rowText}>
            <Text style={[styles.rowTitle, { color: palette.ink }]}>{isPro ? "اشتراک پرو فعال است" : "فروشگاه خودرویار"}</Text>
            <Text style={[styles.rowSub, { color: palette.muted }]}>{isPro ? "تبلیغات حذف شده و همهٔ امکانات باز است." : "پرو، حذف تبلیغات، بستهٔ تم و پس‌زمینه‌ها"}</Text>
          </View>
        </View>
        <AppButton label={isPro ? "مدیریت اشتراک و خریدها" : "ورود به فروشگاه"} tone={isPro ? "soft" : "primary"} icon="storefront-outline" onPress={openStore} />
      </Card>

      {notice ? <Notice text={notice} /> : null}

      <SectionHeading title="تم و ظاهر" />
      <Card>
        <View style={styles.themeGrid}>
          {THEMES.map((theme) => {
            const selected = themeId === theme.id;
            const locked = theme.pro && !themesUnlocked;
            return (
              <Pressable key={theme.id} accessibilityRole="button" accessibilityLabel={`تم ${theme.name}`} accessibilityState={{ selected }}
                onPress={() => { if (locked) openStore(); else setThemeId(theme.id); }}
                style={[styles.themeTile, { borderColor: selected ? palette.accent : palette.line, backgroundColor: palette.surfaceAlt }]}>
                <View style={[styles.swatch, { backgroundColor: theme.swatch }]}>
                  <AppIcon name={locked ? "lock" : selected ? "check" : theme.pro ? "car-sports" : "palette-outline"} size={20} color="#FFFFFF" />
                </View>
                <Text style={[styles.rowTitle, { color: palette.ink, fontSize: 12 }]}>{theme.name}</Text>
                <Text style={[styles.rowSub, { color: palette.muted, fontSize: 10, lineHeight: 15 }]} numberOfLines={2}>{theme.pro ? "پولی · " : ""}{theme.caption}</Text>
              </Pressable>
            );
          })}
        </View>
        {themeId !== activeThemeId ? <Text style={[styles.rowSub, { color: palette.muted }]}>تم پولی انتخاب‌شده تا فعال‌شدن پرو یا بستهٔ تم اعمال نمی‌شود.</Text> : null}
        <Text style={[styles.rowTitle, { color: palette.ink, marginTop: 4 }]}>حالت روشنایی</Text>
        <ChipRow>
          {MODES.map((item) => (
            <ChoiceChip key={item.mode} label={item.label} selected={mode === item.mode} onPress={() => setMode(item.mode)} />
          ))}
        </ChipRow>
      </Card>

      <SectionHeading title="آلارم و اعلان‌ها" />
      <Card>
        <ChipRow>
          <ChoiceChip label="آلارم موعدها روشن" icon="alarm" selected={preferences.notificationsEnabled} onPress={() => setNotificationsEnabled(true)} />
          <ChoiceChip label="خاموش" selected={!preferences.notificationsEnabled} onPress={() => setNotificationsEnabled(false)} />
        </ChipRow>
        <Text style={[styles.rowTitle, { color: palette.ink }]}>ساعت آلارم روز موعد</Text>
        <ChipRow>
          {[7, 8, 9, 10, 12, 16, 18, 20].map((hour) => (
            <ChoiceChip key={hour} label={`${hour.toLocaleString("fa-IR")}:۰۰`} selected={preferences.alarmHour === hour} onPress={() => updatePreferences({ alarmHour: hour })} />
          ))}
        </ChipRow>
        <Text style={[styles.rowTitle, { color: palette.ink }]}>پیش‌هشدار</Text>
        <ChipRow>
          {[0, 1, 3, 7].map((days) => (
            <ChoiceChip key={days} label={days === 0 ? "فقط روز موعد" : `${days.toLocaleString("fa-IR")} روز قبل`} selected={preferences.leadDays === days} onPress={() => updatePreferences({ leadDays: days })} />
          ))}
        </ChipRow>
        <ChipRow>
          <ChoiceChip label="یادآور هفتگی ثبت کیلومتر (جمعه ۱۸:۰۰)" icon="speedometer" selected={preferences.weeklyKmNudge} onPress={() => updatePreferences({ weeklyKmNudge: !preferences.weeklyKmNudge })} />
        </ChipRow>
        <AppButton label="آزمایش آلارم (۵ ثانیه بعد)" icon="bell-ring-outline" tone="soft" compact onPress={() => void (async () => { setNotice((await testAlarm()) ? "آلارم آزمایشی تا ۵ ثانیهٔ دیگر می‌آید؛ اپ را ببندید یا صفحهٔ دیگری بروید." : "اجازهٔ اعلان داده نشده یا اعلان در این دستگاه ممکن نیست."); })()} />
        <Text style={[styles.rowSub, { color: palette.muted }]}>آلارم روز موعد با صدا و لرزش در ساعت انتخابی می‌آید. موعد کیلومتری هم هنگام نزدیک‌شدن یا رسیدن، یک‌بار هشدار می‌دهد. اگر آلارم دیر آمد، در تنظیمات گوشی برای خودرویار «بهینه‌سازی باتری» را خاموش و مجوز «آلارم‌ها و یادآورها» را روشن کنید.</Text>
      </Card>

      <SectionHeading title="داده‌ها و اسناد" />
      <Card style={styles.list}>
        <Row icon="folder-lock-outline" title="کیف اسناد" subtitle="بیمه، کارت خودرو، معاینهٔ فنی و ..." locked={!isPro} onPress={gated(() => router.push("/documents" as Href))} />
        <Row icon="file-delimited-outline" title="خروجی CSV" subtitle="برای Excel و Google Sheets" locked={!isPro} loading={busy === "csv"} onPress={gated(() => void runShare("csv", () => shareCsv(data)))} />
        <Row icon="file-pdf-box" title="گزارش PDF" subtitle="فهرست هزینه‌ها و سرویس‌ها" locked={!isPro} loading={busy === "pdf"} onPress={gated(() => void runShare("pdf", () => sharePdf(data)))} />
        <Row icon="cloud-lock-outline" title="پشتیبان رمزنگاری‌شده" subtitle={hasRealData ? "ساخت فایل پشتیبان با گذرواژهٔ شما" : "ابتدا اطلاعات واقعی ثبت کنید"} locked={!isPro} loading={busy === "backup"}
          onPress={gated(() => { if (!hasRealData) { setNotice("ابتدا یک خودرو یا سابقهٔ واقعی ثبت کنید."); return; } setPassphrase(""); setPassError(""); setPassMode("backup"); })} />
        <Row icon="backup-restore" title="بازیابی از پشتیبان" subtitle="جایگزین‌کردن اطلاعات فعلی" locked={!isPro} loading={busy === "restore"}
          onPress={gated(() => { setPassphrase(""); setPassError(""); setPassMode("restore"); })} />
      </Card>

      <SectionHeading title="دربارهٔ خودرویار" />
      <Card>
        <Text style={[styles.rowSub, { color: palette.muted }]}>
          اطلاعات شما فقط روی همین دستگاه ذخیره می‌شود و بدون اقدام شما به جایی ارسال نمی‌شود. نسخهٔ رایگان شامل تبلیغات است؛ تبلیغات از اطلاعات خودرو یا مدارک شما استفاده نمی‌کنند.
        </Text>
        <Text style={[styles.rowSub, { color: palette.ink, textAlign: "center", fontWeight: "700" }]}>
          نسخه {Constants.expoConfig?.version ?? "—"} (شمارهٔ ساخت {Constants.expoConfig?.android?.versionCode ?? "—"})
        </Text>
        {MONETIZATION.privacyUrl ? <AppButton label="سیاست حریم خصوصی" tone="outline" onPress={() => void Linking.openURL(MONETIZATION.privacyUrl)} /> : null}
        {MONETIZATION.supportEmail ? <AppButton label="تماس با پشتیبانی" tone="outline" onPress={() => void Linking.openURL(`mailto:${MONETIZATION.supportEmail}`)} /> : null}
      </Card>

      

      <Sheet visible={passMode !== null} title={passMode === "backup" ? "گذرواژهٔ پشتیبان" : "بازیابی از پشتیبان"}
        subtitle={passMode === "backup" ? "این گذرواژه قابل بازیابی نیست؛ آن را فراموش نکنید." : "گذرواژهٔ هنگام ساخت پشتیبان را وارد کنید."} onClose={() => setPassMode(null)}>
        <TextField label="گذرواژه" value={passphrase} onChangeText={setPassphrase} placeholder="دست‌کم ۸ نویسه" autoCapitalize="none" />
        {passError ? <Notice text={passError} /> : null}
        <AppButton label={busy === "restore" ? "در حال بررسی…" : passMode === "backup" ? "ساخت پشتیبان" : "انتخاب فایل و بازیابی"} disabled={busy !== ""} onPress={() => void submitPassphrase()} />
      </Sheet>

      <ConfirmSheet visible={pendingRestore !== null} title="جایگزینی اطلاعات؟"
        message="اطلاعات فعلی این دستگاه با محتوای پشتیبان جایگزین می‌شود. فایل‌های پیوست اسناد در پشتیبان نیست و باید دوباره افزوده شوند."
        confirmLabel="جایگزین شود" onCancel={() => setPendingRestore(null)} onConfirm={applyRestore} />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  list: { padding: 0, overflow: "hidden" },
  row: { flexDirection: "row-reverse", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 14, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  rowSub: { fontSize: 12, lineHeight: 19, textAlign: "right", writingDirection: "rtl" },
  themeGrid: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 9 },
  themeTile: { width: "31%", flexGrow: 1, borderWidth: 2, borderRadius: 16, padding: 10, gap: 5, alignItems: "center" },
  swatch: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  proHead: { flexDirection: "row-reverse", alignItems: "center", gap: 12, marginBottom: 12 },
});
