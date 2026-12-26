import { UpgradeSheet } from "@/components/khodroyar/paywall";
import { FREE_LIMITS, canAddWithin, countPhotos } from "@/lib/khodroyar/entitlement";
import { useEffect, useMemo, useState } from "react";
import { Image } from "expo-image";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/khodroyar/text";
import { useLocalSearchParams, useRouter } from "expo-router";

import { AppButton, AppIcon, Card, ChoiceChip, ChipRow, ConfirmSheet, EmptyState, IconButton, PageHeader, ScreenShell, SectionHeading, Sheet, TextField } from "@/components/khodroyar/ui";
import { usePalette } from "@/lib/khodroyar/appearance";
import type { Palette } from "@/lib/khodroyar/palette";
import { formatDecimal, formatJalaliDate, formatKilometers, formatMoney, jalaliInputForDate, localDateToIso, normalizeDigits, parseDecimalInput, parseIntegerInput, parseJalaliDate } from "@/lib/khodroyar/format";
import { sumEntries, sumPersianMonthEntries } from "@/lib/khodroyar/logic";
import { useGarageStore } from "@/lib/khodroyar/store";
import { usePro } from "@/lib/khodroyar/pro";
import { expenseCategories, serviceCategories } from "@/lib/khodroyar/categories";
import { filterEntries } from "@/lib/khodroyar/report";
import { captureReceiptPhoto, pickReceiptPhoto, removeDocumentFile } from "@/lib/khodroyar/files";
import { noteUserActionForAds } from "@/lib/khodroyar/ads";
import type { EntryKind, VehicleEntry } from "@/lib/khodroyar/types";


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
  receiptUri: string;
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
    receiptUri: "",
  };
}

export default function RecordsScreen() {
  const palette = usePalette();
  const styles = useStyles();
  const router = useRouter();
  const { quick, vehicle: quickVehicle } = useLocalSearchParams<{ quick?: string; vehicle?: string }>();
  const { data, addEntry, updateEntry, deleteEntry } = useGarageStore();
  const { adsFree, isPro } = usePro();
  const [filter, setFilter] = useState<Filter>("all");
  const [vehicleFilter, setVehicleFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [searchText, setSearchText] = useState("");
  const [compact, setCompact] = useState(false);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [form, setForm] = useState<RecordForm>(() => blankForm(data.vehicles[0]?.id, String(data.vehicles[0]?.currentKm ?? "")));
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState<VehicleEntry | null>(null);
  const [editing, setEditing] = useState<VehicleEntry | null>(null);
  const parsedFuelLiters = parseDecimalInput(form.fuelLiters);
  const parsedAmount = parseIntegerInput(form.amount);

  const filterCategories = useMemo(() => {
    const base = filter === "expense" ? expenseCategories : filter === "service" ? serviceCategories : [...expenseCategories, ...serviceCategories];
    const extra = data.entries.map((entry) => entry.category).filter((category) => !base.includes(category) && (filter === "all" || data.entries.some((e) => e.category === category && e.kind === filter)));
    return [...new Set([...base, ...extra])];
  }, [filter, data.entries]);
  const fromIso = fromDate.trim() ? parseJalaliDate(fromDate) : null;
  const toIso = toDate.trim() ? parseJalaliDate(toDate) : null;
  const visibleEntries = useMemo(() => filterEntries(data.entries, { vehicleId: vehicleFilter, kind: filter, category: categoryFilter, from: fromIso ?? undefined, to: toIso ?? undefined, query: searchText }), [data.entries, filter, vehicleFilter, categoryFilter, fromIso, toIso, searchText]);
  const activeFilters = (filter !== "all" ? 1 : 0) + (vehicleFilter !== "all" ? 1 : 0) + (categoryFilter !== "all" ? 1 : 0) + (fromIso ? 1 : 0) + (toIso ? 1 : 0) + (searchText.trim() ? 1 : 0);
  const filteredTotal = sumEntries(visibleEntries);
  const clearFilters = () => { setFilter("all"); setVehicleFilter("all"); setCategoryFilter("all"); setFromDate(""); setToDate(""); setSearchText(""); };
  const openReport = () => router.push({ pathname: "/reports", params: { vehicle: vehicleFilter, kind: filter, category: categoryFilter, from: fromDate, to: toDate } } as never);
  const thisMonth = sumPersianMonthEntries(data.entries);
  const totalSpend = sumEntries(data.entries);

  useEffect(() => {
    if ((quick !== "service" && quick !== "expense") || data.vehicles.length === 0) return;
    const timeout = setTimeout(() => {
      const vehicle = data.vehicles.find((item) => item.id === quickVehicle) ?? data.vehicles[0];
      setForm(quick === "service" ? { ...blankForm(vehicle.id, String(vehicle.currentKm)), kind: "service", category: serviceCategories[0] } : blankForm(vehicle.id, String(vehicle.currentKm)));
      setError("");
      setSheetVisible(true);
      router.setParams({ quick: undefined, vehicle: undefined });
    }, 0);
    return () => clearTimeout(timeout);
  }, [data.vehicles, quick, quickVehicle, router]);

  const [photoLimit, setPhotoLimit] = useState(false);
  const [viewReceipt, setViewReceipt] = useState<string | null>(null);
  const attachReceipt = async (source: "camera" | "gallery") => {
    if (!form.receiptUri && !canAddWithin(FREE_LIMITS.photos, countPhotos(data), isPro)) { setPhotoLimit(true); return; }
    try {
      // عکس اصلیِ سابقه در حال ویرایش تا زمان ذخیره پاک نمی‌شود.
      const previous = form.receiptUri && form.receiptUri !== editing?.receiptUri ? form.receiptUri : undefined;
      const uri = await (source === "camera" ? captureReceiptPhoto(previous) : pickReceiptPhoto(previous));
      if (uri) setForm((current) => ({ ...current, receiptUri: uri }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "انتخاب تصویر انجام نشد.");
    }
  };
  const closeSheet = () => {
    // عکسی که در همین ویرایش اضافه شده و ذخیره نشده پاک می‌شود؛ عکس قبلی سابقه دست‌نخورده می‌ماند.
    if (form.receiptUri && form.receiptUri !== editing?.receiptUri) removeDocumentFile(form.receiptUri);
    setForm((current) => ({ ...current, receiptUri: "" }));
    setEditing(null);
    setSheetVisible(false);
  };

  const openEdit = (entry: VehicleEntry) => {
    setEditing(entry);
    setForm({
      kind: entry.kind,
      vehicleId: entry.vehicleId,
      title: entry.title,
      category: entry.category,
      amount: String(entry.amount),
      date: jalaliInputForDate(entry.date),
      odometer: String(entry.odometer),
      fuelLiters: entry.fuelLiters !== undefined ? String(entry.fuelLiters) : "",
      fuelFull: entry.fuelFull ?? true,
      note: entry.note ?? "",
      receiptUri: entry.receiptUri ?? "",
    });
    setError("");
    setSheetVisible(true);
  };

  const openNew = () => {
    setEditing(null);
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

    const payload = {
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
      receiptUri: form.receiptUri || undefined,
    };
    if (editing) {
      if (editing.receiptUri && editing.receiptUri !== payload.receiptUri) removeDocumentFile(editing.receiptUri);
      updateEntry(editing.id, payload);
    } else {
      addEntry(payload);
      noteUserActionForAds(adsFree);
    }
    setEditing(null);
    setSheetVisible(false);
    setForm((current) => ({ ...current, receiptUri: "" }));
  };

  const removeEntry = () => {
    if (!deleting) return;
    if (deleting.receiptUri) removeDocumentFile(deleting.receiptUri);
    deleteEntry(deleting.id);
    setDeleting(null);
  };

  return (
    <ScreenShell scene="records">
      <UpgradeSheet visible={photoLimit} message="نسخهٔ رایگان تا ۵ عکس (فاکتور و رویداد) را نگه می‌دارد. با پرو نامحدود است." onClose={() => setPhotoLimit(false)} />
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

      <Card style={styles.filterCard}>
        <Pressable accessibilityRole="button" onPress={() => setFiltersOpen((open) => !open)} style={styles.filterHead}>
          <AppIcon name="filter-variant" size={20} color={palette.accent} />
          <Text style={styles.filterTitle}>فیلتر سوابق{activeFilters ? ` · ${activeFilters.toLocaleString("fa-IR")} فعال` : ""}</Text>
          <AppIcon name={filtersOpen ? "chevron-up" : "chevron-down"} size={20} color={palette.muted} />
        </Pressable>
        {filtersOpen ? (
          <View style={styles.filterBody}>
            <Text style={styles.formLabel}>نوع</Text>
            <ChipRow>
              <ChoiceChip label="همه" selected={filter === "all"} onPress={() => { setFilter("all"); setCategoryFilter("all"); }} />
              <ChoiceChip label="هزینه‌ها" selected={filter === "expense"} onPress={() => { setFilter("expense"); setCategoryFilter("all"); }} icon="receipt-text-outline" />
              <ChoiceChip label="سرویس‌ها" selected={filter === "service"} onPress={() => { setFilter("service"); setCategoryFilter("all"); }} icon="wrench-outline" />
            </ChipRow>
            <Text style={styles.formLabel}>خودرو</Text>
            <ChipRow>
              <ChoiceChip label="همهٔ خودروها" selected={vehicleFilter === "all"} onPress={() => setVehicleFilter("all")} />
              {data.vehicles.map((vehicle) => (
                <ChoiceChip key={vehicle.id} label={vehicle.name} icon="car-outline" selected={vehicleFilter === vehicle.id} onPress={() => setVehicleFilter(vehicle.id)} />
              ))}
            </ChipRow>
            <Text style={styles.formLabel}>خدمت یا دستهٔ هزینه</Text>
            <ChipRow>
              <ChoiceChip label="همه" selected={categoryFilter === "all"} onPress={() => setCategoryFilter("all")} />
              {filterCategories.map((category) => (
                <ChoiceChip key={category} label={category} selected={categoryFilter === category} onPress={() => setCategoryFilter(category)} />
              ))}
            </ChipRow>
            <View style={{ flexDirection: "row-reverse", gap: 10 }}>
              <View style={{ flex: 1 }}><TextField label="از تاریخ (شمسی)" value={fromDate} onChangeText={setFromDate} placeholder="۱۴۰۵/۰۱/۰۱" /></View>
              <View style={{ flex: 1 }}><TextField label="تا تاریخ (شمسی)" value={toDate} onChangeText={setToDate} placeholder="۱۴۰۵/۱۲/۲۹" /></View>
            </View>
            <TextField label="جست‌وجو در عنوان و یادداشت" value={searchText} onChangeText={setSearchText} placeholder="مثلاً لنت" />
            <Text style={styles.formLabel}>نحوهٔ نمایش</Text>
            <ChipRow>
              <ChoiceChip label="کارت‌ها" icon="view-agenda-outline" selected={!compact} onPress={() => setCompact(false)} />
              <ChoiceChip label="جدول فشرده" icon="table" selected={compact} onPress={() => setCompact(true)} />
            </ChipRow>
            <AppButton label="گزارش‌گیری از همین فهرست (PDF، Excel، Word)" icon="file-export-outline" tone="soft" compact onPress={openReport} />
          </View>
        ) : null}
        {activeFilters ? (
          <View style={styles.filterFoot}>
            <Text style={styles.filterResult}>{visibleEntries.length.toLocaleString("fa-IR")} مورد · جمع {formatMoney(filteredTotal)}</Text>
            <Pressable accessibilityRole="button" onPress={clearFilters}><Text style={styles.filterClear}>پاک‌کردن فیلترها</Text></Pressable>
          </View>
        ) : null}
      </Card>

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
            {compact ? (
              <Card style={{ padding: 10, gap: 0 }}>
                <View style={styles.tRow}>
                  <Text style={[styles.tCell, styles.tHead, { flex: 1.1 }]}>تاریخ</Text>
                  <Text style={[styles.tCell, styles.tHead, { flex: 1.6 }]}>عنوان</Text>
                  <Text style={[styles.tCell, styles.tHead, { flex: 1.2 }]}>خودرو</Text>
                  <Text style={[styles.tCell, styles.tHead, { flex: 1.2, textAlign: "left" }]}>مبلغ</Text>
                </View>
                {visibleEntries.map((entry) => (
                  <Pressable key={entry.id} accessibilityRole="button" onPress={() => openEdit(entry)} onLongPress={() => setDeleting(entry)} style={styles.tRow}>
                    <Text style={[styles.tCell, { flex: 1.1 }]}>{formatJalaliDate(entry.date)}</Text>
                    <Text style={[styles.tCell, { flex: 1.6 }]} numberOfLines={1}>{entry.title}</Text>
                    <Text style={[styles.tCell, { flex: 1.2 }]} numberOfLines={1}>{data.vehicles.find((v) => v.id === entry.vehicleId)?.name ?? "—"}</Text>
                    <Text style={[styles.tCell, { flex: 1.2, textAlign: "left" }]}>{formatMoney(entry.amount)}</Text>
                  </Pressable>
                ))}
                <Text style={styles.note}>برای ویرایش روی سطر بزنید و برای حذف نگه دارید.</Text>
              </Card>
            ) : visibleEntries.map((entry) => {
              const vehicle = data.vehicles.find((item) => item.id === entry.vehicleId);
              return (
                <Card key={entry.id} style={styles.entryCard}>
                  <View style={styles.entryTop}>
                    <View style={styles.entryIcon}><AppIcon name={entry.kind === "service" ? "wrench-outline" : "receipt-text-outline"} size={19} color={palette.accent} /></View>
                    <View style={styles.entryInfo}>
                      <Text style={styles.entryTitle} numberOfLines={1}>{entry.title}</Text>
                      <Text style={styles.entryMeta}>{entry.category}</Text>
                    </View>
                    <IconButton icon="pencil-outline" label="ویرایش سابقه" onPress={() => openEdit(entry)} />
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
                  {entry.receiptUri ? (
                    <Pressable accessibilityRole="button" accessibilityLabel="دیدن عکس فاکتور" onPress={() => setViewReceipt(entry.receiptUri ?? null)} style={{ flexDirection: "row-reverse", alignItems: "center", gap: 8 }}>
                      <Image source={{ uri: entry.receiptUri }} style={{ width: 44, height: 44, borderRadius: 10 }} contentFit="cover" />
                      <Text style={styles.filterClear}>عکس فاکتور</Text>
                    </Pressable>
                  ) : null}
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
            message={activeFilters ? "با این فیلترها سابقه‌ای پیدا نشد." : "هزینه یا سرویس تازه را ثبت کنید تا سابقهٔ خودرو مرتب بماند."}
            action={activeFilters ? <AppButton label="پاک‌کردن فیلترها" tone="soft" onPress={clearFilters} /> : <AppButton label="ثبت سابقه" icon="plus" onPress={openNew} />}
          />
        )}
      </View>

      <Sheet visible={viewReceipt !== null} title="عکس فاکتور" onClose={() => setViewReceipt(null)}>
        {viewReceipt ? <Image source={{ uri: viewReceipt }} style={{ width: "100%", height: 420, borderRadius: 14 }} contentFit="contain" accessibilityLabel="عکس فاکتور" /> : null}
      </Sheet>

      <Sheet visible={sheetVisible} title={editing ? "ویرایش سابقه" : "ثبت هزینه یا سرویس"} subtitle={editing ? "تغییرات پس از ذخیره روی همین دستگاه اعمال می‌شود." : "مورد به‌صورت آفلاین روی همین دستگاه ذخیره می‌شود."} onClose={closeSheet}>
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
        <View style={{ gap: 8 }}>
          {form.receiptUri ? <Image source={{ uri: form.receiptUri }} style={{ width: "100%", height: 150, borderRadius: 14 }} contentFit="cover" accessibilityLabel="عکس فاکتور" /> : null}
          <View style={{ flexDirection: "row-reverse", gap: 8 }}>
            <AppButton label={form.receiptUri ? "عکس جدید با دوربین" : "دوربین"} icon="camera-outline" tone="soft" compact onPress={() => void attachReceipt("camera")} style={{ flex: 1 }} />
            <AppButton label={form.receiptUri ? "تغییر از بایگانی" : "بایگانی"} icon="image-outline" tone="soft" compact onPress={() => void attachReceipt("gallery")} style={{ flex: 1 }} />
          </View>
        </View>
        <TextField label="یادداشت (اختیاری)" value={form.note} onChangeText={(note) => setForm((current) => ({ ...current, note }))} placeholder="توضیح کوتاه" multiline />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <AppButton label={editing ? "ذخیرهٔ تغییرات" : "ذخیرهٔ سابقه"} icon="check" onPress={saveEntry} />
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
  tRow: { flexDirection: "row-reverse", alignItems: "center", gap: 6, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.line },
  tCell: { color: palette.ink, fontSize: 11, textAlign: "right", writingDirection: "rtl" },
  tHead: { color: palette.muted, fontWeight: "700" },
  filterCard: { padding: 12, gap: 10 },
  filterHead: { flexDirection: "row-reverse", alignItems: "center", gap: 9, minHeight: 34 },
  filterTitle: { flex: 1, color: palette.ink, fontSize: 14, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  filterBody: { gap: 10 },
  filterFoot: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", gap: 8 },
  filterResult: { color: palette.muted, fontSize: 12, textAlign: "right", writingDirection: "rtl" },
  filterClear: { color: palette.accent, fontSize: 12, fontWeight: "800", textAlign: "left", writingDirection: "rtl" },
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
