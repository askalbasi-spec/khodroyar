import { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/khodroyar/text";
import { useLocalSearchParams, useRouter } from "expo-router";

import { AppButton, AppIcon, Card, ChoiceChip, ChipRow, ConfirmSheet, EmptyState, IconButton, PageHeader, ScreenShell, SectionHeading, Sheet, TextField } from "@/components/khodroyar/ui";
import { usePalette } from "@/lib/khodroyar/appearance";
import type { Palette } from "@/lib/khodroyar/palette";
import { formatDecimal, formatJalaliDate, formatKilometers, formatMoney, jalaliInputForDate, localDateToIso, normalizeDigits, parseDecimalInput, parseIntegerInput, parseJalaliDate } from "@/lib/khodroyar/format";
import { sumEntries, sumPersianMonthEntries } from "@/lib/khodroyar/logic";
import { useGarageStore } from "@/lib/khodroyar/store";
import { usePro } from "@/lib/khodroyar/pro";
import { noteUserActionForAds } from "@/lib/khodroyar/ads";
import type { EntryKind, VehicleEntry } from "@/lib/khodroyar/types";

const expenseCategories = ["سوخت", "تعمیر", "قطعه و لوازم", "بیمه", "پارکینگ", "متفرقه"];
const serviceCategories = ["روغن و فیلتر", "ترمز", "لاستیک", "باتری", "سرویس دوره‌ای", "سایر سرویس"];

type Filter = "all" | EntryKind;
interface RecordForm {
  kind: EntryKind;
  vehicleId: string;
  title: string;
  category: string;
  amount: string;
  date: string;
  odometer: string;
  fuelLiters: string;
  fuelFull: boolean;
  note: string;
}

function blankForm(vehicleId = "", odometer = ""): RecordForm {
  return {
    kind: "expense",
    vehicleId,
    title: "",
    category: expenseCategories[0],
    amount: "",
    date: jalaliInputForDate(localDateToIso()),
    odometer,
    fuelLiters: "",
    fuelFull: true,
    note: "",
  };
}

export default function RecordsScreen() {
  const palette = usePalette();
  const styles = useStyles();
  const router = useRouter();
  const { quick } = useLocalSearchParams<{ quick?: string }>();
  const { data, addEntry, deleteEntry } = useGarageStore();
  const { isPro } = usePro();
  const [filter, setFilter] = useState<Filter>("all");
  const [sheetVisible, setSheetVisible] = useState(false);
  const [form, setForm] = useState<RecordForm>(() => blankForm(data.vehicles[0]?.id, String(data.vehicles[0]?.currentKm ?? "")));
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<VehicleEntry | null>(null);
  const parsedFuelLiters = parseDecimalInput(form.fuelLiters);
  const parsedAmount = parseIntegerInput(form.amount);

  const visibleEntries = useMemo(() => [...data.entries]
    .filter((entry) => filter === "all" || entry.kind === filter)
    .sort((a, b) => b.date.localeCompare(a.date)), [data.entries, filter]);
  const thisMonth = sumPersianMonthEntries(data.entries);
  const totalSpend = sumEntries(data.entries);

  useEffect(() => {
    if (quick !== "service" || data.vehicles.length === 0) return;
    const timeout = setTimeout(() => {
      const vehicle = data.vehicles[0];
      setForm({ ...blankForm(vehicle.id, String(vehicle.currentKm)), kind: "service", category: serviceCategories[0] });
      setError("");
      setSheetVisible(true);
      router.setParams({ quick: undefined });
    }, 0);
    return () => clearTimeout(timeout);
  }, [data.vehicles, quick, router]);

  const openNew = () => {
    const firstVehicle = data.vehicles[0];
    setForm(blankForm(firstVehicle?.id ?? "", firstVehicle ? String(firstVehicle.currentKm) : ""));
    setError("");
    setSheetVisible(true);
  };

  const setKind = (kind: EntryKind) => {
    setForm((current) => ({
      ...current,
      kind,
      category: kind === "service" ? serviceCategories[0] : expenseCategories[0],
      fuelLiters: "",
      fuelFull: true,
    }));
  };

  const saveEntry = () => {
    const amount = parseIntegerInput(form.amount);
    const odometer = parseIntegerInput(form.odometer);
    const date = parseJalaliDate(form.date);
    const fuelLiters = form.category === "سوخت" ? parseDecimalInput(form.fuelLiters) : null;
    if (!form.vehicleId) return setError("ابتدا یک خودرو انتخاب کنید.");
    if (!form.title.trim()) return setError("عنوان هزینه یا سرویس را بنویسید.");
    if (amount === null || amount < 0) return setError("مبلغ را با عدد معتبر وارد کنید؛ برای سرویس رایگان عدد صفر بزنید.");
    if (!date) return setError("تاریخ شمسی را به شکل ۱۴۰۵/۰۹/۲۸ وارد کنید.");
    if (odometer === null || odometer < 0) return setError("کیلومتر زمان ثبت را بررسی کنید.");
    if (form.category === "سوخت" && (fuelLiters === null || fuelLiters <= 0)) return setError("مقدار سوخت را به لیتر وارد کنید تا مصرف قابل محاسبه باشد.");

    addEntry({
      vehicleId: form.vehicleId,
      kind: form.kind,
      title: form.title.trim(),
      category: form.category,
      amount,
      date,
      odometer,
      fuelLiters: fuelLiters ?? undefined,
      fuelFull: form.category === "سوخت" ? form.fuelFull : undefined,
      note: form.note.trim() || undefined,
    });
    noteUserActionForAds(isPro);
    setSheetVisible(false);
  };

  const removeEntry = () => {
    if (!deleting) return;
    deleteEntry(deleting.id);
    setDeleting(null);
  };

  return (
    <ScreenShell>
      <PageHeader
        eyebrow="دفتر هزینه و نگهداری"
        title="سوابق"
        subtitle="هزینه‌ها و سرویس‌های انجام‌شده را ثبت و مرور کنید."
        trailing={<AppButton label="ثبت مورد" icon="plus" compact onPress={openNew} />}
      />

      <View style={styles.summaryRow}>
        <Card style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>هزینهٔ این ماه</Text>
          <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(thisMonth)}</Text>
        </Card>
        <Card style={[styles.summaryCard, styles.summaryCardMuted]}>
          <Text style={styles.summaryLabel}>مجموع سوابق</Text>
          <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(totalSpend)}</Text>
        </Card>
      </View>

      <ChipRow>
        <ChoiceChip label="همه" selected={filter === "all"} onPress={() => setFilter("all")} />
        <ChoiceChip label="هزینه‌ها" selected={filter === "expense"} onPress={() => setFilter("expense")} icon="receipt-text-outline" />
        <ChoiceChip label="سرویس‌ها" selected={filter === "service"} onPress={() => setFilter("service")} icon="wrench-outline" />
      </ChipRow>

      <View style={styles.listBlock}>
        <SectionHeading title="ریز سوابق" />
        {data.vehicles.length === 0 ? (
          <EmptyState
            icon="car-outline"
            title="اول یک خودرو ثبت کنید"
            message="هر سابقه باید به یکی از خودروهای خانواده متصل باشد."
            action={<AppButton label="رفتن به خودروها" icon="arrow-left" onPress={() => router.push("/cars")} />}
          />
        ) : visibleEntries.length ? (
          <View style={styles.entryList}>
            {visibleEntries.map((entry) => {
              const vehicle = data.vehicles.find((item) => item.id === entry.vehicleId);
              return (
                <Card key={entry.id} style={styles.entryCard}>
                  <View style={styles.entryTop}>
                    <View style={styles.entryIcon}><AppIcon name={entry.kind === "service" ? "wrench-outline" : "receipt-text-outline"} size={19} color={palette.accent} /></View>
                    <View style={styles.entryInfo}>
                      <Text style={styles.entryTitle} numberOfLines={1}>{entry.title}</Text>
                      <Text style={styles.entryMeta}>{entry.category}</Text>
                    </View>
                    <IconButton icon="delete-outline" label="حذف سابقه" tone="danger" onPress={() => setDeleting(entry)} />
                  </View>
                  <View style={styles.entryMetaRow}>
                    <Text style={styles.detailText} numberOfLines={1}>{vehicle?.name ?? "خودروی حذف‌شده"}</Text>
                    <Text style={styles.detailText}>{formatJalaliDate(entry.date)}</Text>
                    <Text style={styles.detailText}>{formatKilometers(entry.odometer)}</Text>
                  </View>
                  <View style={styles.entryBottom}>
                    <Text style={styles.entryAmount}>{formatMoney(entry.amount)}</Text>
                    {entry.category === "سوخت" && entry.fuelLiters ? (
                      <Text style={styles.fuelMeta}>{formatDecimal(entry.fuelLiters)} لیتر · هر لیتر {formatMoney(Math.round(entry.amount / entry.fuelLiters))}</Text>
                    ) : null}
                  </View>
                  {entry.note ? <Text style={styles.note}>{entry.note}</Text> : null}
                  {entry.sample ? <Text style={styles.sampleNote}>نمونهٔ نمایشی</Text> : null}
                </Card>
              );
            })}
          </View>
        ) : (
          <EmptyState
            icon={filter === "service" ? "wrench-outline" : "receipt-text-outline"}
            title="موردی در این فهرست نیست"
            message="هزینه یا سرویس تازه را ثبت کنید تا سابقهٔ خودرو مرتب بماند."
            action={<AppButton label="ثبت سابقه" icon="plus" onPress={openNew} />}
          />
        )}
      </View>

      <Sheet visible={sheetVisible} title="ثبت هزینه یا سرویس" subtitle="مورد به‌صورت آفلاین روی همین دستگاه ذخیره می‌شود." onClose={() => setSheetVisible(false)}>
        <ChipRow>
          <ChoiceChip label="هزینه" selected={form.kind === "expense"} onPress={() => setKind("expense")} icon="receipt-text-outline" />
          <ChoiceChip label="سرویس" selected={form.kind === "service"} onPress={() => setKind("service")} icon="wrench-outline" />
        </ChipRow>
        <Text style={styles.formLabel}>خودرو</Text>
        <ChipRow>
          {data.vehicles.map((vehicle) => (
            <ChoiceChip
              key={vehicle.id}
              label={vehicle.name}
              selected={form.vehicleId === vehicle.id}
              onPress={() => setForm((current) => ({ ...current, vehicleId: vehicle.id, odometer: String(vehicle.currentKm) }))}
            />
          ))}
        </ChipRow>
        <TextField label={form.kind === "service" ? "عنوان سرویس" : "عنوان هزینه"} value={form.title} onChangeText={(title) => setForm((current) => ({ ...current, title }))} placeholder={form.kind === "service" ? "مثلاً تعویض روغن" : "مثلاً سوخت‌گیری"} />
        <Text style={styles.formLabel}>دسته‌بندی</Text>
        <ChipRow>
          {(form.kind === "service" ? serviceCategories : expenseCategories).map((category) => (
            <ChoiceChip key={category} label={category} selected={form.category === category} onPress={() => setForm((current) => ({ ...current, category, fuelLiters: category === "سوخت" ? current.fuelLiters : "", fuelFull: true }))} />
          ))}
        </ChipRow>
        <View style={styles.twoFields}>
          <View style={styles.flexField}>
            <TextField label="مبلغ (تومان)" value={form.amount} onChangeText={(amount) => setForm((current) => ({ ...current, amount: normalizeDigits(amount) }))} placeholder="مثلاً ۲۴۵۰۰۰۰" keyboardType="number-pad" />
          </View>
          <View style={styles.flexField}>
            <TextField label="کیلومتر" value={form.odometer} onChangeText={(odometer) => setForm((current) => ({ ...current, odometer: normalizeDigits(odometer) }))} placeholder="۴۸۵۰۰" keyboardType="number-pad" />
          </View>
        </View>
        {form.kind === "expense" && form.category === "سوخت" ? (
          <>
            <TextField
              label="مقدار سوخت (لیتر)"
              value={form.fuelLiters}
              onChangeText={(fuelLiters) => setForm((current) => ({ ...current, fuelLiters: normalizeDigits(fuelLiters) }))}
              placeholder="مثلاً ۳۵٫۵"
              keyboardType="decimal-pad"
              helperText={parsedFuelLiters && parsedAmount !== null ? `قیمت تقریبی هر لیتر: ${formatMoney(Math.round(parsedAmount / parsedFuelLiters))}` : "برای محاسبهٔ مصرف، مقدار لیتر را ثبت کنید."}
            />
            <ChipRow>
              <ChoiceChip label="باک کامل شد" selected={form.fuelFull} onPress={() => setForm((current) => ({ ...current, fuelFull: true }))} />
              <ChoiceChip label="سوخت‌گیری ناقص" selected={!form.fuelFull} onPress={() => setForm((current) => ({ ...current, fuelFull: false }))} />
            </ChipRow>
          </>
        ) : null}
        <TextField label="تاریخ شمسی" value={form.date} onChangeText={(date) => setForm((current) => ({ ...current, date }))} placeholder="۱۴۰۵/۰۹/۲۸" helperText="سال/ماه/روز را با اسلش وارد کنید." />
        <TextField label="یادداشت (اختیاری)" value={form.note} onChangeText={(note) => setForm((current) => ({ ...current, note }))} placeholder="توضیح کوتاه" multiline />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <AppButton label="ذخیرهٔ سابقه" icon="check" onPress={saveEntry} />
      </Sheet>

      <ConfirmSheet
        visible={Boolean(deleting)}
        title="حذف سابقه؟"
        message={`«${deleting?.title ?? "این مورد"}» از گزارش‌های خودرو حذف می‌شود.`}
        onCancel={() => setDeleting(null)}
        onConfirm={removeEntry}
      />
    </ScreenShell>
  );
}

const createStyles = (palette: Palette) => StyleSheet.create({
  summaryRow: { flexDirection: "row-reverse", gap: 10 },
  summaryCard: { flex: 1, minWidth: 0, padding: 14, gap: 8, borderRadius: 19 },
  summaryCardMuted: { backgroundColor: palette.track },
  summaryLabel: { color: palette.muted, fontSize: 11, fontWeight: "600", textAlign: "right", writingDirection: "rtl" },
  summaryValue: { color: palette.ink, fontSize: 15, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  listBlock: { gap: 11 },
  entryList: { gap: 10 },
  entryCard: { padding: 14, gap: 11 },
  entryTop: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  entryIcon: { width: 41, height: 41, borderRadius: 15, backgroundColor: palette.greenSoft, alignItems: "center", justifyContent: "center" },
  entryInfo: { flex: 1, minWidth: 0, alignItems: "flex-start", gap: 4 },
  entryTitle: { color: palette.ink, fontSize: 14, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  entryMeta: { color: palette.muted, fontSize: 12, textAlign: "right", writingDirection: "rtl" },
  entryMetaRow: { flexDirection: "row-reverse", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 7 },
  entryBottom: { flexDirection: "row-reverse", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  detailText: { color: palette.muted, fontSize: 12, textAlign: "right", writingDirection: "rtl", fontVariant: ["tabular-nums"] },
  entryAmount: { color: palette.accent, fontSize: 12, fontWeight: "800", textAlign: "right", writingDirection: "rtl", fontVariant: ["tabular-nums"] },
  fuelMeta: { color: palette.muted, fontSize: 11, textAlign: "left", writingDirection: "rtl", fontVariant: ["tabular-nums"] },
  note: { color: palette.muted, fontSize: 11, lineHeight: 18, textAlign: "right", writingDirection: "rtl" },
  sampleNote: { color: palette.amberInk, fontSize: 12, textAlign: "right", writingDirection: "rtl" },
  formLabel: { color: palette.ink, fontSize: 13, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  twoFields: { flexDirection: "row-reverse", gap: 10 },
  flexField: { flex: 1 },
  error: { color: palette.coral, fontSize: 12, textAlign: "right", writingDirection: "rtl" },
});


function useStyles() {
  const palette = usePalette();
  return useMemo(() => createStyles(palette), [palette]);
}
