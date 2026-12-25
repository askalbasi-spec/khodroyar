import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { AppButton, AppIcon, Card, ChoiceChip, ChipRow, ConfirmSheet, EmptyState, IconButton, Notice, SectionHeading, Sheet, StatusBadge, TextField, type KhodroyarIconName } from "./ui";
import { Text } from "./text";
import { usePalette } from "@/lib/khodroyar/appearance";
import { formatJalaliDate, formatKilometers, formatNumber, jalaliInputForDate, localDateToIso, normalizeDigits, parseIntegerInput, parseJalaliDate } from "@/lib/khodroyar/format";
import { buildNextPmReminder, computePmDue, getReminderState, getDailyKmRate, getReminderStateLabel, getServiceProgress, getServiceTemplate, getSortedReminders, isPmReminder, predictDueDateByUsage, SERVICE_TEMPLATES, summarizePm, type ServiceTemplate } from "@/lib/khodroyar/logic";
import { cancelLocalReminder, scheduleDateReminder } from "@/lib/khodroyar/notifications";
import type { Palette } from "@/lib/khodroyar/palette";
import { useGarageStore } from "@/lib/khodroyar/store";
import { usePro } from "@/lib/khodroyar/pro";
import type { VehicleReminder } from "@/lib/khodroyar/types";

const STARTER_PACK = ["engine-oil", "air-filter", "brake-pads", "timing-belt", "tires", "battery"];

const newId = () => `reminder-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

interface ItemForm {
  templateId?: string;
  title: string;
  km: string;
  months: string;
  lastKm: string;
  lastDate: string;
  editId?: string;
  dueKm?: string;
  dueDate?: string;
}

function intervalText(item: { intervalKm?: number; intervalMonths?: number }): string {
  const parts: string[] = [];
  if (item.intervalKm) parts.push(formatKilometers(item.intervalKm));
  if (item.intervalMonths) parts.push(`${formatNumber(item.intervalMonths)} ماه`);
  return parts.length ? `هر ${parts.join(" یا ")}` : "";
}

export function MaintenancePlan() {
  const { isPro } = usePro();
  const palette = usePalette();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const { data, addReminder, updateReminder, deleteReminder, addEntry, updateVehicle, preferences } = useGarageStore();
  const [vehicleId, setVehicleId] = useState(data.vehicles[0]?.id ?? "");
  const vehicle = data.vehicles.find((item) => item.id === vehicleId) ?? data.vehicles[0];
  const [notice, setNotice] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [itemForm, setItemForm] = useState<ItemForm | null>(null);
  const [formError, setFormError] = useState("");
  const [doneTarget, setDoneTarget] = useState<VehicleReminder | null>(null);
  const [doneKm, setDoneKm] = useState("");
  const [doneDate, setDoneDate] = useState("");
  const [doneCost, setDoneCost] = useState("");
  const [doneRecord, setDoneRecord] = useState(true);
  const [doneError, setDoneError] = useState("");
  const [deleting, setDeleting] = useState<VehicleReminder | null>(null);
  const [kmSheet, setKmSheet] = useState(false);
  const [kmValue, setKmValue] = useState("");
  const [kmError, setKmError] = useState("");

  const items = useMemo(() => vehicle
    ? getSortedReminders(data.reminders.filter((r) => r.vehicleId === vehicle.id && !r.done && isPmReminder(r)), data.vehicles)
    : [], [data.reminders, data.vehicles, vehicle]);
  const summary = useMemo(() => summarizePm(items, vehicle), [items, vehicle]);
  const kmPerDay = useMemo(() => (vehicle ? getDailyKmRate(data.entries, vehicle.id) : null), [data.entries, vehicle]);
  const usedTemplates = new Set(items.map((item) => item.templateId).filter(Boolean));
  const available = SERVICE_TEMPLATES.filter((template) => !usedTemplates.has(template.id));

  if (data.vehicles.length === 0 || !vehicle) {
    return <EmptyState icon="car-outline" title="اول خودرو را ثبت کنید" message="برنامهٔ نگهداری برای هر خودرو جداگانه ساخته می‌شود." />;
  }

  const openTemplate = (template: ServiceTemplate) => {
    setAddOpen(false);
    setFormError("");
    setItemForm({ templateId: template.id, title: template.title, km: template.intervalKm ? String(template.intervalKm) : "", months: template.intervalMonths ? String(template.intervalMonths) : "", lastKm: String(vehicle.currentKm), lastDate: jalaliInputForDate(localDateToIso()) });
  };
  const openEdit = (item: VehicleReminder) => {
    setFormError("");
    setItemForm({ editId: item.id, templateId: item.templateId, title: item.title, km: item.intervalKm ? String(item.intervalKm) : "", months: item.intervalMonths ? String(item.intervalMonths) : "", lastKm: "", lastDate: "", dueKm: item.dueKm !== undefined ? String(item.dueKm) : "", dueDate: item.dueDate ? jalaliInputForDate(item.dueDate) : "" });
  };
  const openCustom = () => {
    setAddOpen(false);
    setFormError("");
    setItemForm({ title: "", km: "", months: "", lastKm: String(vehicle.currentKm), lastDate: jalaliInputForDate(localDateToIso()) });
  };

  const createItem = async (params: { templateId?: string; title: string; intervalKm?: number; intervalMonths?: number; lastKm: number; lastDate: string }) => {
    const due = computePmDue(params.intervalKm, params.intervalMonths, params.lastKm, params.lastDate);
    const reminder: VehicleReminder = { id: newId(), vehicleId: vehicle.id, kind: "service", title: params.title, ...due, done: false, intervalKm: params.intervalKm, intervalMonths: params.intervalMonths, templateId: params.templateId };
    const scheduled = due.dueDate ? await scheduleDateReminder(reminder, vehicle.name, preferences.notificationsEnabled) : { notificationId: undefined };
    addReminder({ ...reminder, notificationId: scheduled.notificationId });
  };

  const saveItem = async () => {
    if (!itemForm) return;
    const km = itemForm.km.trim() ? parseIntegerInput(itemForm.km) : 0;
    const months = itemForm.months.trim() ? parseIntegerInput(itemForm.months) : 0;
    if (itemForm.editId) {
      const target = data.reminders.find((r) => r.id === itemForm.editId);
      if (!target) return setItemForm(null);
      const dueKm = itemForm.dueKm?.trim() ? parseIntegerInput(itemForm.dueKm) : undefined;
      const dueDate = itemForm.dueDate?.trim() ? parseJalaliDate(itemForm.dueDate) : undefined;
      if (!itemForm.title.trim()) return setFormError("عنوان کار را بنویسید.");
      if (km === null || months === null || km < 0 || months < 0) return setFormError("بازه‌ها را با عدد معتبر وارد کنید.");
      if (!km && !months) return setFormError("دست‌کم یکی از «هر چند کیلومتر» یا «هر چند ماه» را پر کنید.");
      if (dueKm === null || (dueKm !== undefined && dueKm < 0)) return setFormError("کیلومتر سررسید را بررسی کنید.");
      if (dueDate === null) return setFormError("تاریخ سررسید را به شکل ۱۴۰۵/۰۹/۲۸ وارد کنید.");
      if (dueKm === undefined && dueDate === undefined) return setFormError("دست‌کم یکی از کیلومتر یا تاریخ سررسید لازم است.");
      await cancelLocalReminder(target.notificationId);
      const patch: Partial<VehicleReminder> = {
        title: itemForm.title.trim(), intervalKm: km || undefined, intervalMonths: months || undefined,
        dueKm, dueDate, baseKm: dueKm !== undefined ? (km ? Math.max(0, dueKm - km) : target.baseKm ?? vehicle.currentKm) : undefined, notificationId: undefined,
      };
      if (dueDate) {
        const scheduled = await scheduleDateReminder({ ...target, ...patch } as VehicleReminder, vehicle.name, preferences.notificationsEnabled);
        patch.notificationId = scheduled.notificationId;
      }
      updateReminder(target.id, patch);
      setItemForm(null);
      setNotice("تغییرات ذخیره شد.");
      return;
    }
    const lastKm = parseIntegerInput(itemForm.lastKm);
    const lastDate = parseJalaliDate(itemForm.lastDate);
    if (!itemForm.title.trim()) return setFormError("عنوان کار را بنویسید.");
    if (km === null || months === null || km < 0 || months < 0) return setFormError("بازه‌ها را با عدد معتبر وارد کنید.");
    if (!km && !months) return setFormError("دست‌کم یکی از «هر چند کیلومتر» یا «هر چند ماه» را پر کنید.");
    if (lastKm === null || lastKm < 0) return setFormError("کیلومتر آخرین انجام را بررسی کنید.");
    if (!lastDate) return setFormError("تاریخ شمسی را به شکل ۱۴۰۵/۰۹/۲۸ وارد کنید.");
    await createItem({ templateId: itemForm.templateId, title: itemForm.title.trim(), intervalKm: km || undefined, intervalMonths: months || undefined, lastKm, lastDate });
    setItemForm(null);
    setNotice("به برنامهٔ نگهداری اضافه شد.");
  };

  const addStarterPack = async () => {
    setAddOpen(false);
    const today = localDateToIso();
    for (const id of STARTER_PACK) {
      const template = getServiceTemplate(id);
      if (!template || usedTemplates.has(id)) continue;
      await createItem({ templateId: id, title: template.title, intervalKm: template.intervalKm || undefined, intervalMonths: template.intervalMonths || undefined, lastKm: vehicle.currentKm, lastDate: today });
    }
    setNotice("بستهٔ پیشنهادی ساخته شد. شمارندهٔ همه از «همین حالا» شروع می‌شود؛ اگر کاری را قبلاً انجام داده‌اید، آن را حذف و با کیلومتر واقعی دوباره اضافه کنید.");
  };

  const openDone = (item: VehicleReminder) => {
    setDoneTarget(item);
    setDoneKm(String(vehicle.currentKm));
    setDoneDate(jalaliInputForDate(localDateToIso()));
    setDoneCost("");
    setDoneRecord(true);
    setDoneError("");
  };

  const confirmDone = async () => {
    if (!doneTarget) return;
    const km = parseIntegerInput(doneKm);
    const date = parseJalaliDate(doneDate);
    const cost = doneCost.trim() ? parseIntegerInput(doneCost) : 0;
    if (km === null || km < 0) return setDoneError("کیلومتر انجام کار را وارد کنید.");
    if (!date) return setDoneError("تاریخ شمسی را به شکل ۱۴۰۵/۰۹/۲۸ وارد کنید.");
    if (cost === null || cost < 0) return setDoneError("هزینه را با عدد معتبر وارد کنید.");
    await cancelLocalReminder(doneTarget.notificationId);
    updateReminder(doneTarget.id, { done: true, notificationId: undefined });
    const next = buildNextPmReminder(doneTarget, km, date, newId());
    if (next) {
      const scheduled = next.dueDate ? await scheduleDateReminder(next, vehicle.name, preferences.notificationsEnabled) : { notificationId: undefined };
      addReminder({ ...next, notificationId: scheduled.notificationId });
    }
    if (doneRecord) {
      addEntry({ vehicleId: vehicle.id, kind: "service", title: doneTarget.title, category: getServiceTemplate(doneTarget.templateId)?.category ?? "سرویس دوره‌ای", amount: cost, date, odometer: km });
    } else if (km > vehicle.currentKm) {
      updateVehicle(vehicle.id, { name: vehicle.name, year: vehicle.year, plate: vehicle.plate, currentKm: km });
    }
    setDoneTarget(null);
    setNotice(next ? `ثبت شد؛ نوبت بعدی «${doneTarget.title}» خودکار تنظیم شد.` : "ثبت شد.");
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    await cancelLocalReminder(deleting.notificationId);
    deleteReminder(deleting.id);
    setDeleting(null);
  };

  const saveKm = () => {
    const km = parseIntegerInput(kmValue);
    if (km === null || km < vehicle.currentKm) return setKmError("کیلومتر معتبر و مساوی یا بیشتر از مقدار ثبت‌شده وارد کنید.");
    updateVehicle(vehicle.id, { name: vehicle.name, year: vehicle.year, plate: vehicle.plate, currentKm: km });
    setKmSheet(false);
  };

  return (
    <View style={styles.root}>
      {data.vehicles.length > 1 ? (
        <ChipRow>
          {data.vehicles.map((item) => <ChoiceChip key={item.id} label={item.name} icon="car-outline" selected={vehicle.id === item.id} onPress={() => setVehicleId(item.id)} />)}
        </ChipRow>
      ) : null}

      <Card style={styles.kmCard}>
        <View style={styles.kmIcon}><AppIcon name="speedometer" size={24} color={palette.onPetrol} /></View>
        <View style={styles.kmText}>
          <Text style={styles.kmLabel}>کیلومتر فعلی {vehicle.name}</Text>
          <Text style={styles.kmValue}>{formatKilometers(vehicle.currentKm)}</Text>
        </View>
        <AppButton label="به‌روزرسانی" compact tone="soft" onPress={() => { setKmValue(String(vehicle.currentKm)); setKmError(""); setKmSheet(true); }} />
      </Card>

      <View style={styles.summaryRow}>
        <SummaryTile label="گذشته از موعد" value={summary.overdue} color={palette.coral} bg={palette.coralSoft} />
        <SummaryTile label="نزدیک موعد" value={summary.soon} color={palette.amberInk} bg={palette.amberSoft} />
        <SummaryTile label="در برنامه" value={summary.upcoming} color={palette.accent} bg={palette.greenSoft} />
      </View>

      {notice ? <Notice text={notice} tone="success" /> : null}

      <SectionHeading title="برنامهٔ نگهداری پیشگیرانه" actionLabel="افزودن کار" onAction={() => setAddOpen(true)} />

      {items.length === 0 ? (
        <EmptyState icon="wrench-clock" title="برنامه‌ای ساخته نشده" message="مثلاً تعویض روغن هر ۵٬۰۰۰ کیلومتر یا تسمهٔ تایم هر ۶۰٬۰۰۰ کیلومتر را تعریف کنید؛ اپ نوبت بعدی را خودکار حساب می‌کند."
          action={<AppButton label="ساخت بستهٔ پیشنهادی" icon="auto-fix" onPress={() => void addStarterPack()} />} />
      ) : (
        <View style={styles.list}>
          {items.map((item) => {
            const state = getReminderState(item, vehicle);
            const progress = getServiceProgress(item, vehicle);
            const template = getServiceTemplate(item.templateId);
            const predicted = isPro ? predictDueDateByUsage(item, vehicle, kmPerDay) : null;
            const tone = state === "overdue" ? "overdue" : state === "soon" ? "soon" : "neutral";
            return (
              <Card key={item.id} style={styles.itemCard}>
                <View style={styles.itemHead}>
                  <View style={styles.itemIcon}><AppIcon name={(template?.icon ?? "wrench-outline") as KhodroyarIconName} size={20} color={palette.accent} /></View>
                  <View style={styles.itemInfo}>
                    <Text style={styles.itemTitle} numberOfLines={2}>{item.title}</Text>
                    <Text style={styles.itemSub}>{intervalText(item)}</Text>
                  </View>
                  <IconButton icon="pencil-outline" label="ویرایش" onPress={() => openEdit(item)} />
                  <IconButton icon="delete-outline" label="حذف از برنامه" tone="danger" onPress={() => setDeleting(item)} />
                </View>
                <StatusBadge label={getReminderStateLabel(state)} tone={tone} />
                {progress ? (
                  <View style={{ gap: 6 }}>
                    <View style={styles.progressHead}>
                      <Text style={styles.progressLabel}>{progress.remainingKm < 0 ? `${formatKilometers(Math.abs(progress.remainingKm))} گذشته` : `${formatKilometers(progress.remainingKm)} مانده`}</Text>
                      <Text style={styles.progressDue}>تا {formatKilometers(item.dueKm ?? 0)}</Text>
                    </View>
                    <View style={styles.track}><View style={[styles.fill, { width: `${progress.percent}%`, backgroundColor: progress.percent >= 100 ? palette.coral : progress.percent >= 80 ? palette.amber : palette.accent }]} /></View>
                  </View>
                ) : null}
                {predicted ? (
                  <View style={styles.dateRow}><AppIcon name="chart-timeline-variant" size={15} color={palette.accent} /><Text style={styles.itemSub}>با روند رانندگی شما (حدود {formatNumber(Math.round((kmPerDay ?? 0) * 30))} کیلومتر در ماه) حدود {formatJalaliDate(predicted)}</Text></View>
                ) : null}
                {item.dueDate ? (
                  <View style={styles.dateRow}><AppIcon name="calendar-outline" size={15} color={palette.muted} /><Text style={styles.itemSub}>سررسید زمانی: {formatJalaliDate(item.dueDate)}</Text></View>
                ) : null}
                <AppButton label="انجام شد؛ نوبت بعد را بساز" icon="check" compact tone="soft" onPress={() => openDone(item)} />
              </Card>
            );
          })}
        </View>
      )}

      <Text style={styles.footnote}>بازه‌ها عمومی و پیشنهادی‌اند؛ دفترچهٔ راهنمای همان خودرو و نظر متخصص اولویت دارد. هر کار هر کدام از کیلومتر یا زمان زودتر برسد، سررسید می‌شود.</Text>

      <Sheet visible={addOpen} title="افزودن به برنامهٔ نگهداری" subtitle={`برای ${vehicle.name}`} onClose={() => setAddOpen(false)}>
        {STARTER_PACK.some((id) => !usedTemplates.has(id)) ? <AppButton label="بستهٔ پیشنهادی (روغن، فیلتر، لنت، تسمه، لاستیک، باتری)" icon="auto-fix" tone="soft" onPress={() => void addStarterPack()} /> : null}
        {available.map((template) => (
          <Pressable key={template.id} accessibilityRole="button" onPress={() => openTemplate(template)} style={({ pressed }) => [styles.templateRow, pressed && { opacity: 0.7 }]}>
            <AppIcon name={template.icon as KhodroyarIconName} size={21} color={palette.accent} />
            <View style={styles.itemInfo}>
              <Text style={styles.templateName}>{template.title}</Text>
              <Text style={styles.itemSub}>{intervalText({ intervalKm: template.intervalKm, intervalMonths: template.intervalMonths })}</Text>
            </View>
            <AppIcon name="plus-circle-outline" size={21} color={palette.accent} />
          </Pressable>
        ))}
        <AppButton label="کار دلخواه" icon="pencil-outline" tone="outline" onPress={openCustom} />
      </Sheet>

      <Sheet visible={itemForm !== null} title={itemForm?.editId ? "ویرایش کار نگهداری" : "تنظیم کار نگهداری"} subtitle="بازه را با دفترچهٔ خودروی خود تطبیق دهید." onClose={() => setItemForm(null)}>
        {itemForm ? (
          <>
            <TextField label="عنوان" value={itemForm.title} onChangeText={(title) => setItemForm({ ...itemForm, title })} placeholder="مثلاً تعویض روغن موتور" />
            <View style={styles.twoFields}>
              <View style={{ flex: 1 }}><TextField label="هر چند کیلومتر" value={itemForm.km} onChangeText={(km) => setItemForm({ ...itemForm, km: normalizeDigits(km) })} keyboardType="number-pad" placeholder="۵۰۰۰" /></View>
              <View style={{ flex: 1 }}><TextField label="یا هر چند ماه" value={itemForm.months} onChangeText={(months) => setItemForm({ ...itemForm, months: normalizeDigits(months) })} keyboardType="number-pad" placeholder="۶" /></View>
            </View>
            {itemForm.editId ? (
              <>
                <TextField label="سررسید بعدی (کیلومتر)" value={itemForm.dueKm ?? ""} onChangeText={(dueKm) => setItemForm({ ...itemForm, dueKm: normalizeDigits(dueKm) })} keyboardType="number-pad" />
                <TextField label="سررسید بعدی (تاریخ شمسی)" value={itemForm.dueDate ?? ""} onChangeText={(dueDate) => setItemForm({ ...itemForm, dueDate })} placeholder="۱۴۰۵/۰۹/۲۸" />
              </>
            ) : null}
            {!itemForm.editId ? <TextField label="آخرین بار در چه کیلومتری انجام شد؟" value={itemForm.lastKm} onChangeText={(lastKm) => setItemForm({ ...itemForm, lastKm: normalizeDigits(lastKm) })} keyboardType="number-pad" helperText="اگر نمی‌دانید، کیلومتر فعلی بماند تا از همین حالا شمرده شود." /> : null}
            {!itemForm.editId ? <TextField label="تاریخ آخرین انجام (شمسی)" value={itemForm.lastDate} onChangeText={(lastDate) => setItemForm({ ...itemForm, lastDate })} placeholder="۱۴۰۵/۰۹/۲۸" /> : null}
            {formError ? <Text style={styles.error}>{formError}</Text> : null}
            <AppButton label={itemForm.editId ? "ذخیرهٔ تغییرات" : "افزودن به برنامه"} icon="check" onPress={() => void saveItem()} />
          </>
        ) : null}
      </Sheet>

      <Sheet visible={doneTarget !== null} title="ثبت انجام کار" subtitle={doneTarget?.title} onClose={() => setDoneTarget(null)}>
        <TextField label="کیلومتر هنگام انجام" value={doneKm} onChangeText={(v) => setDoneKm(normalizeDigits(v))} keyboardType="number-pad" />
        <TextField label="تاریخ انجام (شمسی)" value={doneDate} onChangeText={setDoneDate} />
        <TextField label="هزینه (تومان، اختیاری)" value={doneCost} onChangeText={(v) => setDoneCost(normalizeDigits(v))} keyboardType="number-pad" placeholder="۰" />
        <ChipRow>
          <ChoiceChip label="در سوابق هم ثبت شود" icon="notebook-outline" selected={doneRecord} onPress={() => setDoneRecord(true)} />
          <ChoiceChip label="فقط برنامه" selected={!doneRecord} onPress={() => setDoneRecord(false)} />
        </ChipRow>
        {doneError ? <Text style={styles.error}>{doneError}</Text> : null}
        <AppButton label="ثبت و ساخت نوبت بعد" icon="check" onPress={() => void confirmDone()} />
      </Sheet>

      <Sheet visible={kmSheet} title="به‌روزرسانی کیلومتر" subtitle="وضعیت همهٔ کارهای کیلومتری هم به‌روز می‌شود." onClose={() => setKmSheet(false)}>
        <TextField label="کیلومترشمار فعلی" value={kmValue} onChangeText={(v) => setKmValue(normalizeDigits(v))} keyboardType="number-pad" />
        {kmError ? <Text style={styles.error}>{kmError}</Text> : null}
        <AppButton label="ذخیره" icon="check" onPress={saveKm} />
      </Sheet>

      <ConfirmSheet visible={Boolean(deleting)} title="حذف از برنامه؟" message={`«${deleting?.title ?? ""}» از برنامهٔ نگهداری حذف می‌شود.`} onCancel={() => setDeleting(null)} onConfirm={() => void confirmDelete()} />
    </View>
  );
}

function SummaryTile({ label, value, color, bg }: { label: string; value: number; color: string; bg: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: bg, borderRadius: 18, paddingVertical: 12, alignItems: "center", gap: 2 }}>
      <Text style={{ color, fontSize: 22, fontWeight: "800" }}>{formatNumber(value)}</Text>
      <Text style={{ color, fontSize: 11, fontWeight: "700", textAlign: "center", writingDirection: "rtl" }}>{label}</Text>
    </View>
  );
}

const createStyles = (palette: Palette) => StyleSheet.create({
  root: { gap: 14 },
  kmCard: { flexDirection: "row-reverse", alignItems: "center", gap: 12, padding: 14 },
  kmIcon: { width: 46, height: 46, borderRadius: 16, backgroundColor: palette.petrol, alignItems: "center", justifyContent: "center" },
  kmText: { flex: 1, alignItems: "flex-start", gap: 2 },
  kmLabel: { color: palette.muted, fontSize: 12, textAlign: "right", writingDirection: "rtl" },
  kmValue: { color: palette.ink, fontSize: 17, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  summaryRow: { flexDirection: "row-reverse", gap: 9 },
  list: { gap: 10 },
  itemCard: { padding: 14, gap: 11 },
  itemHead: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  itemIcon: { width: 42, height: 42, borderRadius: 15, backgroundColor: palette.greenSoft, alignItems: "center", justifyContent: "center" },
  itemInfo: { flex: 1, minWidth: 0, alignItems: "flex-start", gap: 3 },
  itemTitle: { color: palette.ink, fontSize: 14, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  itemSub: { color: palette.muted, fontSize: 12, textAlign: "right", writingDirection: "rtl" },
  progressHead: { flexDirection: "row-reverse", justifyContent: "space-between" },
  progressLabel: { color: palette.ink, fontSize: 12, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  progressDue: { color: palette.muted, fontSize: 11, textAlign: "left", writingDirection: "rtl" },
  track: { height: 8, borderRadius: 4, overflow: "hidden", backgroundColor: palette.track, alignItems: "flex-end" },
  fill: { height: "100%", borderRadius: 4 },
  dateRow: { flexDirection: "row-reverse", alignItems: "center", gap: 5 },
  footnote: { color: palette.muted, fontSize: 11, lineHeight: 18, textAlign: "right", writingDirection: "rtl" },
  templateRow: { flexDirection: "row-reverse", alignItems: "center", gap: 11, minHeight: 56, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: palette.surface, borderRadius: 15, borderWidth: 1, borderColor: palette.line },
  templateName: { color: palette.ink, fontSize: 13, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  twoFields: { flexDirection: "row-reverse", gap: 10 },
  error: { color: palette.coral, fontSize: 12, textAlign: "right", writingDirection: "rtl" },
});
