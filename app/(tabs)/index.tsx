import { ProLockCard } from "@/components/khodroyar/paywall";
import { usePro } from "@/lib/khodroyar/pro";
import { useRouter } from "expo-router";
import { useState, useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/khodroyar/text";

import { Avatar } from "@/components/khodroyar/auth";
import { VehicleCostReport } from "@/components/khodroyar/VehicleCostReport";
import { ExpenseAnalytics } from "@/components/khodroyar/ExpenseAnalytics";
import { AppButton, AppIcon, Card, ChoiceChip, ChipRow, ConfirmSheet, Notice, PageHeader, ScreenShell, SectionHeading, Sheet, StatusBadge, TextField } from "@/components/khodroyar/ui";
import { usePalette } from "@/lib/khodroyar/appearance";
import type { Palette } from "@/lib/khodroyar/palette";
import { formatJalaliDate, formatKilometers, formatMoney, formatNumber, localDateToIso, normalizeDigits, parseIntegerInput } from "@/lib/khodroyar/format";
import { getNearestActiveReminder, getReminderState, getReminderStateLabel, getVehicleById, sumPersianMonthEntries, summarizePm } from "@/lib/khodroyar/logic";
import { greetingFor } from "@/lib/khodroyar/profile-logic";
import { useProfile } from "@/lib/khodroyar/profile";
import { useGarageStore } from "@/lib/khodroyar/store";
import type { ReminderState, VehicleEntry } from "@/lib/khodroyar/types";

export default function HomeScreen() {
  const palette = usePalette();
  const styles = useStyles();
  const router = useRouter();
  const { data, hasSampleData, clearSampleData, updateVehicle } = useGarageStore();
  const { profile } = useProfile();
  const { isPro } = usePro();
  const [selectedId, setSelectedId] = useState<string>("all");
  const [confirmSamples, setConfirmSamples] = useState(false);
  const [mileageSheetVisible, setMileageSheetVisible] = useState(false);
  const [mileageVehicleId, setMileageVehicleId] = useState(data.vehicles[0]?.id ?? "");
  const [mileageValue, setMileageValue] = useState("");
  const [mileageError, setMileageError] = useState("");
  const today = localDateToIso();
  const selected = data.vehicles.find((item) => item.id === selectedId);
  const scopedVehicles = selected ? [selected] : data.vehicles;
  const scopedEntries = selected ? data.entries.filter((entry) => entry.vehicleId === selected.id) : data.entries;
  const scopedReminders = selected ? data.reminders.filter((reminder) => reminder.vehicleId === selected.id) : data.reminders;
  const nearestReminder = getNearestActiveReminder(scopedReminders, scopedVehicles, today);
  const reminderVehicle = nearestReminder ? getVehicleById(data, nearestReminder.vehicleId) : undefined;
  const reminderState: ReminderState | undefined = nearestReminder
    ? getReminderState(nearestReminder, reminderVehicle, today)
    : undefined;
  const pm = scopedVehicles.reduce((acc, vehicle) => {
    const item = summarizePm(data.reminders.filter((r) => r.vehicleId === vehicle.id), vehicle, today);
    return { overdue: acc.overdue + item.overdue, soon: acc.soon + item.soon, upcoming: acc.upcoming + item.upcoming };
  }, { overdue: 0, soon: 0, upcoming: 0 });
  const monthlySpend = sumPersianMonthEntries(scopedEntries, today);
  const recentEntries = [...scopedEntries].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);

  const open = (path: "/cars" | "/records" | "/reminders") => router.push(path);
  const openMileage = () => {
    const firstVehicle = selected ?? data.vehicles[0];
    if (!firstVehicle) return open("/cars");
    setMileageVehicleId(firstVehicle.id);
    setMileageValue(String(firstVehicle.currentKm));
    setMileageError("");
    setMileageSheetVisible(true);
  };
  const saveMileage = () => {
    const vehicle = data.vehicles.find((item) => item.id === mileageVehicleId);
    const currentKm = parseIntegerInput(mileageValue);
    if (!vehicle) return setMileageError("خودرو را انتخاب کنید.");
    if (currentKm === null || currentKm < vehicle.currentKm) return setMileageError("کیلومتر معتبر و مساوی یا بیشتر از مقدار ثبت‌شده وارد کنید.");
    updateVehicle(vehicle.id, { name: vehicle.name, year: vehicle.year, plate: vehicle.plate, currentKm });
    setMileageSheetVisible(false);
  };
  const openQuickService = () => router.push({ pathname: "/records", params: { quick: "service", vehicle: selected?.id } });
  const openQuickExpense = () => router.push({ pathname: "/records", params: { quick: "expense", vehicle: selected?.id } });

  return (
    <ScreenShell>
      <PageHeader
        eyebrow={`${greetingFor()} · ${formatJalaliDate(today)}`}
        title={profile ? `سلام ${profile.name}` : "خودرویار"}
        subtitle="همه‌چیزِ خودروهای خانواده، یک‌جا و به‌موقع"
        trailing={profile ? (
          <Pressable accessibilityRole="button" accessibilityLabel="حساب کاربری" onPress={() => router.push("/profile" as never)}>
            <Avatar avatar={profile.avatar} size={48} />
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel="تنظیمات" onPress={() => router.push("/settings" as never)}>
            <View style={styles.brandIcon}><AppIcon name="car-sports" size={26} color={palette.onPetrol} /></View>
          </Pressable>
        )}
      />

      {hasSampleData ? (
        <View style={styles.sampleBanner}>
          <View style={styles.sampleTextWrap}>
            <Text style={styles.sampleTitle}>داده‌های نمایشی</Text>
            <Text style={styles.sampleText}>این خودروها و مبالغ نمونه‌اند؛ اطلاعات واقعی خودتان را ثبت کنید.</Text>
          </View>
          <Pressable onPress={() => setConfirmSamples(true)} style={styles.sampleAction} accessibilityRole="button">
            <Text style={styles.sampleActionText}>پاک‌کردن</Text>
          </Pressable>
        </View>
      ) : null}

      {data.vehicles.length > 1 ? (
        <ChipRow>
          <ChoiceChip label="همهٔ خودروها" icon="car-multiple" selected={!selected} onPress={() => setSelectedId("all")} />
          {data.vehicles.map((vehicle) => (
            <ChoiceChip key={vehicle.id} label={vehicle.name} icon="car-outline" selected={selected?.id === vehicle.id} onPress={() => setSelectedId(vehicle.id)} />
          ))}
        </ChipRow>
      ) : null}

      <View style={styles.hero}>
        <View style={styles.heroContent}>
          <Text style={styles.heroEyebrow}>{selected ? "خودروی انتخاب‌شده" : "پارکینگ خانواده"}</Text>
          {selected ? (
            <>
              <Text style={styles.heroName} numberOfLines={1}>{selected.name}</Text>
              <Text style={styles.heroCaption}>{formatKilometers(selected.currentKm)}{selected.plate ? ` · پلاک ${selected.plate}` : ""}</Text>
            </>
          ) : (
            <>
              <Text style={styles.heroNumber}>{formatNumber(data.vehicles.length)}</Text>
              <Text style={styles.heroCaption}>خودرو ثبت‌شده</Text>
            </>
          )}
          <AppButton
            label="مدیریت خودروها"
            icon="arrow-left"
            tone="light"
            compact
            onPress={() => open("/cars")}
            style={styles.heroButton}
          />
        </View>
        <View style={styles.heroMark}>
          <AppIcon name="car-multiple" size={38} color={palette.mint} />
          <View style={styles.heroLine} />
          <AppIcon name="check-circle-outline" size={19} color={palette.mint} />
        </View>
      </View>

      <View style={styles.statsRow}>
        <Card style={styles.statCard}>
          <View style={styles.statIcon}><AppIcon name="cash-multiple" size={19} color={palette.accent} /></View>
          <Text style={styles.statLabel}>هزینهٔ این ماه</Text>
          <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(monthlySpend)}</Text>
        </Card>
        <Card style={styles.statCard}>
          <View style={[styles.statIcon, styles.statIconAmber]}><AppIcon name="calendar-clock" size={19} color={palette.amber} /></View>
          <Text style={styles.statLabel}>موعدهای فعال</Text>
          <Text style={styles.statValue}>{formatNumber(scopedReminders.filter((reminder) => !reminder.done).length)}</Text>
        </Card>
      </View>

      <View style={styles.quickActions}>
        <AppButton label="ثبت کیلومتر" icon="speedometer" compact tone="soft" onPress={openMileage} style={styles.quickButton} />
        <AppButton label="ثبت سرویس" icon="wrench-outline" compact onPress={openQuickService} style={styles.quickButton} />
      </View>
      <View style={styles.quickActions}>
        <AppButton label="ثبت هزینه" icon="plus" compact onPress={openQuickExpense} style={styles.quickButton} />
        <AppButton label="یادآور تازه" icon="bell-plus-outline" tone="outline" compact onPress={() => open("/reminders")} style={styles.quickButton} />
      </View>

      <Pressable accessibilityRole="button" onPress={() => router.push("/reminders")}>
        <Card style={styles.pmCard}>
          <View style={styles.pmIcon}><AppIcon name="wrench-clock" size={23} color={palette.accent} /></View>
          <View style={styles.pmText}>
            <Text style={styles.pmTitle}>برنامهٔ نگهداری (PM)</Text>
            <Text style={styles.pmCaption}>
              {pm.overdue + pm.soon + pm.upcoming === 0
                ? "روغن، تسمهٔ تایم، لنت و لاستیک را بر اساس کیلومتر برنامه‌ریزی کنید."
                : pm.overdue > 0
                  ? `${formatNumber(pm.overdue)} کار گذشته از موعد و ${formatNumber(pm.soon)} کار نزدیک موعد`
                  : pm.soon > 0 ? `${formatNumber(pm.soon)} کار نزدیک موعد است` : `همه‌چیز طبق برنامه است · ${formatNumber(pm.upcoming)} کار در برنامه`}
            </Text>
          </View>
          <AppIcon name="chevron-left" size={20} color={pm.overdue > 0 ? palette.coral : palette.muted} />
        </Card>
      </Pressable>

      {isPro ? <VehicleCostReport vehicleId={selected?.id} /> : <ProLockCard title="گزارش هزینه هر کیلومتر" message="هزینه کل و هزینه هر کیلومتر برای هر خودرو در پرو باز می‌شود." />}

      {isPro ? <ExpenseAnalytics entries={scopedEntries} vehicles={scopedVehicles} referenceDate={today} /> : <ProLockCard title="تحلیل و نمودار هزینه‌ها" message="نمودارهای کامل مصرف و هزینه در پرو باز می‌شود." />}

      <View style={styles.sectionBlock}>
        <SectionHeading title="نزدیک‌ترین موعد" actionLabel="همهٔ یادآورها" onAction={() => open("/reminders")} />
        {nearestReminder && reminderVehicle && reminderState ? (
          <Card style={styles.reminderCard}>
            <View style={styles.reminderTop}>
              <View style={styles.reminderIcon}><AppIcon name="bell-ring-outline" size={20} color={palette.accent} /></View>
              <StatusBadge
                label={getReminderStateLabel(reminderState)}
                tone={reminderState === "overdue" ? "overdue" : reminderState === "soon" ? "soon" : "neutral"}
              />
            </View>
            <Text style={styles.reminderTitle}>{nearestReminder.title}</Text>
            <Text style={styles.reminderCar}>{reminderVehicle.name}</Text>
            <View style={styles.reminderDetails}>
              {nearestReminder.dueDate ? <Detail icon="calendar-outline" text={formatJalaliDate(nearestReminder.dueDate)} /> : null}
              {nearestReminder.dueKm !== undefined ? <Detail icon="speedometer" text={formatKilometers(nearestReminder.dueKm)} /> : null}
            </View>
          </Card>
        ) : (
          <Card style={styles.noReminderCard}>
            <View style={styles.reminderIcon}><AppIcon name="check-circle-outline" size={20} color={palette.accent} /></View>
            <View style={styles.noReminderText}>
              <Text style={styles.noReminderTitle}>فعلاً موعدی ثبت نشده</Text>
              <Text style={styles.noReminderCaption}>بیمه، معاینهٔ فنی یا سرویس بعدی را اضافه کنید.</Text>
            </View>
            <AppButton label="ثبت" compact icon="plus" tone="soft" onPress={() => open("/reminders")} />
          </Card>
        )}
      </View>

      <View style={styles.sectionBlock}>
        <SectionHeading title="آخرین سوابق" actionLabel="مشاهدهٔ همه" onAction={() => open("/records")} />
        {recentEntries.length ? (
          <Card style={styles.recordsCard}>
            {recentEntries.map((entry, index) => (
              <RecentEntry key={entry.id} entry={entry} last={index === recentEntries.length - 1} />
            ))}
          </Card>
        ) : (
          <Notice text="هنوز سابقه‌ای ندارید. بعد از اولین ثبت، اینجا خلاصهٔ آن را می‌بینید." />
        )}
      </View>

      <ConfirmSheet
        visible={confirmSamples}
        title="پاک‌کردن داده‌های نمایشی؟"
        message="فقط خودروها و سوابق نمونه حذف می‌شوند. اطلاعاتی که خودتان ثبت کرده‌اید باقی می‌ماند."
        confirmLabel="پاک‌کردن نمونه‌ها"
        onCancel={() => setConfirmSamples(false)}
        onConfirm={() => { clearSampleData(); setConfirmSamples(false); }}
      />
      <Sheet visible={mileageSheetVisible} title="ثبت کیلومتر" subtitle="عدد جدید، وضعیت موعدهای کیلومتری را هم به‌روز می‌کند." onClose={() => setMileageSheetVisible(false)}>
        <Text style={styles.formLabel}>خودرو</Text>
        <ChipRow>
          {data.vehicles.map((vehicle) => (
            <ChoiceChip
              key={vehicle.id}
              label={vehicle.name}
              selected={mileageVehicleId === vehicle.id}
              onPress={() => { setMileageVehicleId(vehicle.id); setMileageValue(String(vehicle.currentKm)); setMileageError(""); }}
            />
          ))}
        </ChipRow>
        <TextField label="کیلومترشمار فعلی" value={mileageValue} onChangeText={(value) => setMileageValue(normalizeDigits(value))} placeholder="مثلاً ۴۸۵۰۰" keyboardType="number-pad" />
        {mileageError ? <Text style={styles.mileageError}>{mileageError}</Text> : null}
        <AppButton label="به‌روزرسانی کیلومتر" icon="check" onPress={saveMileage} />
      </Sheet>
    </ScreenShell>
  );
}

function Detail({ icon, text }: { icon: "calendar-outline" | "speedometer"; text: string }) {
  const palette = usePalette();
  const styles = useStyles();
  return (
    <View style={styles.detailItem}>
      <AppIcon name={icon} size={15} color={palette.muted} />
      <Text style={styles.detailText}>{text}</Text>
    </View>
  );
}

function RecentEntry({ entry, last }: { entry: VehicleEntry; last: boolean }) {
  const palette = usePalette();
  const styles = useStyles();
  const { data } = useGarageStore();
  const vehicle = data.vehicles.find((item) => item.id === entry.vehicleId);
  return (
    <View style={[styles.entryRow, !last && styles.entryDivider]}>
      <View style={styles.entryIcon}>
        <AppIcon name={entry.kind === "service" ? "wrench-outline" : "receipt-text-outline"} size={19} color={palette.accent} />
      </View>
      <View style={styles.entryMain}>
        <Text style={styles.entryTitle} numberOfLines={1}>{entry.title}</Text>
        <Text style={styles.entrySub}>{vehicle?.name ?? "خودرو"} · {formatJalaliDate(entry.date)}</Text>
      </View>
      <Text style={styles.entryAmount} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(entry.amount)}</Text>
    </View>
  );
}

const createStyles = (palette: Palette) => StyleSheet.create({
  brandIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: palette.petrol, alignItems: "center", justifyContent: "center" },
  pmCard: { flexDirection: "row-reverse", alignItems: "center", gap: 12, padding: 14 },
  pmIcon: { width: 44, height: 44, borderRadius: 15, backgroundColor: palette.greenSoft, alignItems: "center", justifyContent: "center" },
  pmText: { flex: 1, alignItems: "flex-start", gap: 3 },
  pmTitle: { color: palette.ink, fontSize: 14, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  pmCaption: { color: palette.muted, fontSize: 12, lineHeight: 18, textAlign: "right", writingDirection: "rtl" },
  sampleBanner: { backgroundColor: palette.amberSoft, borderRadius: 17, padding: 12, flexDirection: "row-reverse", alignItems: "center", gap: 10, borderWidth: 1, borderColor: palette.amber },
  sampleTextWrap: { flex: 1, alignItems: "flex-start", gap: 3 },
  sampleTitle: { color: palette.amberInk, fontSize: 12, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  sampleText: { color: palette.amberMuted, fontSize: 11, lineHeight: 17, textAlign: "right", writingDirection: "rtl" },
  sampleAction: { paddingHorizontal: 9, paddingVertical: 6 },
  sampleActionText: { color: palette.amberInk, fontSize: 11, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  hero: { minHeight: 174, backgroundColor: palette.petrol, borderRadius: 26, padding: 20, flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", overflow: "hidden" },
  heroContent: { alignItems: "flex-start", flex: 1, gap: 2 },
  heroEyebrow: { color: palette.mint, opacity: 0.86, fontSize: 12, fontWeight: "600", textAlign: "right", writingDirection: "rtl" },
  heroNumber: { color: palette.onPetrol, fontSize: 37, lineHeight: 45, fontWeight: "800", textAlign: "right", writingDirection: "rtl", fontVariant: ["tabular-nums"] },
  heroName: { color: palette.onPetrol, fontSize: 24, fontWeight: "800", textAlign: "right", writingDirection: "rtl", marginTop: 2 },
  heroCaption: { color: palette.mint, fontSize: 12, textAlign: "right", writingDirection: "rtl" },
  heroButton: { marginTop: 12, minHeight: 38, borderRadius: 13 },
  heroMark: { width: 96, height: 116, borderRadius: 30, backgroundColor: palette.petrolSoft, alignItems: "center", justifyContent: "center", gap: 8, transform: [{ rotate: "-5deg" }] },
  heroLine: { width: 43, height: 2, backgroundColor: palette.mint, borderRadius: 2 },
  statsRow: { flexDirection: "row-reverse", gap: 11 },
  statCard: { flex: 1, minWidth: 0, padding: 14, borderRadius: 20, gap: 6 },
  statIcon: { width: 34, height: 34, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: palette.greenSoft, marginBottom: 1 },
  statIconAmber: { backgroundColor: palette.amberSoft },
  statLabel: { color: palette.muted, fontSize: 11, fontWeight: "600", textAlign: "right", writingDirection: "rtl" },
  statValue: { color: palette.ink, fontSize: 16, fontWeight: "800", textAlign: "right", writingDirection: "rtl", fontVariant: ["tabular-nums"] },
  quickActions: { flexDirection: "row-reverse", gap: 10 },
  quickButton: { flex: 1 },
  formLabel: { color: palette.ink, fontSize: 13, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  mileageError: { color: palette.coral, fontSize: 12, textAlign: "right", writingDirection: "rtl" },
  sectionBlock: { gap: 10 },
  reminderCard: { padding: 16, gap: 9, borderRadius: 22 },
  reminderTop: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" },
  reminderIcon: { width: 39, height: 39, borderRadius: 14, backgroundColor: palette.greenSoft, alignItems: "center", justifyContent: "center" },
  reminderTitle: { color: palette.ink, fontSize: 16, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  reminderCar: { color: palette.muted, fontSize: 12, textAlign: "right", writingDirection: "rtl" },
  reminderDetails: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 14, marginTop: 2 },
  detailItem: { flexDirection: "row-reverse", alignItems: "center", gap: 5 },
  detailText: { color: palette.muted, fontSize: 11, textAlign: "right", writingDirection: "rtl" },
  noReminderCard: { flexDirection: "row-reverse", alignItems: "center", gap: 10, padding: 13 },
  noReminderText: { flex: 1, gap: 4 },
  noReminderTitle: { color: palette.ink, fontSize: 13, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  noReminderCaption: { color: palette.muted, fontSize: 11, lineHeight: 17, textAlign: "right", writingDirection: "rtl" },
  recordsCard: { paddingVertical: 2, paddingHorizontal: 14, gap: 0 },
  entryRow: { minHeight: 69, flexDirection: "row-reverse", alignItems: "center", gap: 10, paddingVertical: 10 },
  entryDivider: { borderBottomWidth: 1, borderBottomColor: palette.line },
  entryIcon: { width: 38, height: 38, borderRadius: 14, backgroundColor: palette.greenSoft, alignItems: "center", justifyContent: "center" },
  entryMain: { flex: 1, minWidth: 0, alignItems: "flex-start", gap: 4 },
  entryTitle: { color: palette.ink, fontSize: 12, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  entrySub: { color: palette.muted, fontSize: 12, textAlign: "right", writingDirection: "rtl" },
  entryAmount: { maxWidth: 110, color: palette.ink, fontSize: 11, fontWeight: "700", textAlign: "left", writingDirection: "rtl", fontVariant: ["tabular-nums"] },
});


function useStyles() {
  const palette = usePalette();
  return useMemo(() => createStyles(palette), [palette]);
}
