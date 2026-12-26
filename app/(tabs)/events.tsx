import { UpgradeSheet } from "@/components/khodroyar/paywall";
import { FREE_LIMITS, canAddWithin, countPhotos } from "@/lib/khodroyar/entitlement";
import { usePro } from "@/lib/khodroyar/pro";
import { Image } from "expo-image";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Text } from "@/components/khodroyar/text";
import { AppButton, AppIcon, Card, ChoiceChip, ChipRow, ConfirmSheet, EmptyState, IconButton, Notice, PageHeader, ScreenShell, Sheet, StatusBadge, TextField, usePalette, type KhodroyarIconName } from "@/components/khodroyar/ui";
import { EVENT_KINDS, eventKindInfo, flattenPlans, planProgress, planStatus, sortPlans } from "@/lib/khodroyar/events";
import { captureEventPhoto, pickEventPhoto, removeDocumentFile } from "@/lib/khodroyar/files";
import { formatJalaliDate, formatKilometers, formatMoney, jalaliInputForDate, localDateToIso, normalizeDigits, parseIntegerInput, parseJalaliDate } from "@/lib/khodroyar/format";
import { cancelLocalReminder, scheduleDateReminder } from "@/lib/khodroyar/notifications";
import type { Palette } from "@/lib/khodroyar/palette";
import { useGarageStore } from "@/lib/khodroyar/store";
import type { EventKind, EventPlan, VehicleEvent, VehicleReminder } from "@/lib/khodroyar/types";

const planId = () => `plan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

interface EventForm {
  kind: EventKind;
  vehicleId: string;
  title: string;
  date: string;
  odometer: string;
  cost: string;
  location: string;
  note: string;
  photoUri: string;
  recordCost: boolean;
}

function blankForm(vehicleId: string, odometer: number): EventForm {
  return { kind: "accident", vehicleId, title: "", date: jalaliInputForDate(localDateToIso()), odometer: String(odometer), cost: "", location: "", note: "", photoUri: "", recordCost: true };
}

export default function EventsScreen() {
  const palette = usePalette();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const { data, preferences, addEvent, updateEvent, deleteEvent, addEntry } = useGarageStore();
  const events = data.events ?? [];
  const today = localDateToIso();
  const { isPro } = usePro();
  const [photoLimit, setPhotoLimit] = useState(false);
  const [segment, setSegment] = useState<"events" | "plans">("events");
  const [vehicleFilter, setVehicleFilter] = useState("all");
  const [kindFilter, setKindFilter] = useState<EventKind | "all">("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<VehicleEvent | null>(null);
  const [form, setForm] = useState<EventForm>(() => blankForm(data.vehicles[0]?.id ?? "", data.vehicles[0]?.currentKm ?? 0));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<VehicleEvent | null>(null);
  const [planTitle, setPlanTitle] = useState("");
  const [planDate, setPlanDate] = useState("");
  const [planError, setPlanError] = useState("");
  const [viewPhoto, setViewPhoto] = useState<string | null>(null);

  const detail = events.find((event) => event.id === detailId) ?? null;
  const visible = useMemo(() => events
    .filter((event) => vehicleFilter === "all" || event.vehicleId === vehicleFilter)
    .filter((event) => kindFilter === "all" || event.kind === kindFilter)
    .sort((a, b) => b.date.localeCompare(a.date)), [events, vehicleFilter, kindFilter]);
  const allPlans = useMemo(() => sortPlans(flattenPlans(events.filter((event) => vehicleFilter === "all" || event.vehicleId === vehicleFilter)), today), [events, vehicleFilter, today]);
  const vehicleName = (id: string) => data.vehicles.find((vehicle) => vehicle.id === id)?.name ?? "خودروی حذف‌شده";

  if (data.vehicles.length === 0) {
    return (
      <ScreenShell scene="events">
        <PageHeader eyebrow="تصادف، خرابی، جریمه و ..." title="رویدادها" />
        <EmptyState icon="car-outline" title="اول خودرو ثبت کنید" message="رویدادها به یک خودرو وصل می‌شوند." />
      </ScreenShell>
    );
  }

  const openNew = () => {
    const vehicle = data.vehicles.find((item) => item.id === vehicleFilter) ?? data.vehicles[0];
    setEditing(null);
    setForm(blankForm(vehicle.id, vehicle.currentKm));
    setError("");
    setFormOpen(true);
  };
  const openEdit = (event: VehicleEvent) => {
    setEditing(event);
    setForm({ kind: event.kind, vehicleId: event.vehicleId, title: event.title, date: jalaliInputForDate(event.date), odometer: event.odometer !== undefined ? String(event.odometer) : "", cost: event.cost ? String(event.cost) : "", location: event.location ?? "", note: event.note ?? "", photoUri: event.photoUri ?? "", recordCost: false });
    setError("");
    setFormOpen(true);
  };
  const closeForm = () => {
    if (form.photoUri && form.photoUri !== editing?.photoUri) removeDocumentFile(form.photoUri);
    setFormOpen(false);
  };
  const attachPhoto = async (source: "camera" | "gallery") => {
    if (!form.photoUri && !canAddWithin(FREE_LIMITS.photos, countPhotos(data), isPro)) { setPhotoLimit(true); return; }
    try {
      const previous = form.photoUri && form.photoUri !== editing?.photoUri ? form.photoUri : undefined;
      const uri = await (source === "camera" ? captureEventPhoto(previous) : pickEventPhoto(previous));
      if (uri) setForm((current) => ({ ...current, photoUri: uri }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "انتخاب تصویر انجام نشد.");
    }
  };

  const save = () => {
    const date = parseJalaliDate(form.date);
    const odometer = form.odometer.trim() ? parseIntegerInput(form.odometer) : undefined;
    const cost = form.cost.trim() ? parseIntegerInput(form.cost) : undefined;
    if (!form.vehicleId) return setError("خودرو را انتخاب کنید.");
    if (!form.title.trim()) return setError("عنوان رویداد را بنویسید.");
    if (!date) return setError("تاریخ شمسی را به شکل ۱۴۰۵/۰۹/۲۸ وارد کنید.");
    if (odometer === null || (odometer !== undefined && odometer < 0)) return setError("کیلومتر را با عدد معتبر وارد کنید.");
    if (cost === null || (cost !== undefined && cost < 0)) return setError("هزینه را با عدد معتبر وارد کنید.");
    const payload = { vehicleId: form.vehicleId, kind: form.kind, title: form.title.trim(), date, odometer, cost: cost || undefined, location: form.location.trim() || undefined, note: form.note.trim() || undefined, photoUri: form.photoUri || undefined };
    if (editing) {
      if (editing.photoUri && editing.photoUri !== payload.photoUri) removeDocumentFile(editing.photoUri);
      updateEvent(editing.id, payload);
    } else {
      const id = addEvent(payload);
      if (payload.cost && form.recordCost) {
        addEntry({ vehicleId: payload.vehicleId, kind: "expense", title: payload.title, category: form.kind === "fine" ? "متفرقه" : "تعمیر", amount: payload.cost, date, odometer: odometer ?? data.vehicles.find((v) => v.id === payload.vehicleId)?.currentKm ?? 0 });
      }
      const suggestions = eventKindInfo(form.kind).plans;
      setNotice(suggestions.length ? "رویداد ثبت شد. برای افزودن برنامهٔ پیگیری، روی «برنامه‌ها» بزنید." : "رویداد ثبت شد.");
      setDetailId(suggestions.length ? id : null);
    }
    setFormOpen(false);
  };

  const addPlan = async (title: string, dateText: string) => {
    if (!detail) return;
    const dueDate = dateText.trim() ? parseJalaliDate(dateText) : undefined;
    if (!title.trim()) return setPlanError("عنوان برنامه را بنویسید.");
    if (dueDate === null) return setPlanError("تاریخ را به شکل ۱۴۰۵/۰۹/۲۸ وارد کنید.");
    const plan: EventPlan = { id: planId(), title: title.trim(), dueDate: dueDate ?? undefined, done: false };
    if (plan.dueDate) {
      const fake = { id: plan.id, vehicleId: detail.vehicleId, kind: "other", title: plan.title, dueDate: plan.dueDate, done: false } as VehicleReminder;
      const scheduled = await scheduleDateReminder(fake, vehicleName(detail.vehicleId), preferences.notificationsEnabled);
      plan.notificationId = scheduled.notificationId;
    }
    updateEvent(detail.id, { plans: [...detail.plans, plan] });
    setPlanTitle(""); setPlanDate(""); setPlanError("");
  };

  const togglePlan = async (event: VehicleEvent, plan: EventPlan) => {
    if (!plan.done) await cancelLocalReminder(plan.notificationId);
    updateEvent(event.id, { plans: event.plans.map((item) => item.id === plan.id ? { ...item, done: !item.done, notificationId: item.done ? item.notificationId : undefined } : item) });
  };
  const removePlan = async (event: VehicleEvent, plan: EventPlan) => {
    await cancelLocalReminder(plan.notificationId);
    updateEvent(event.id, { plans: event.plans.filter((item) => item.id !== plan.id) });
  };
  const confirmDelete = async () => {
    if (!deleting) return;
    for (const plan of deleting.plans) await cancelLocalReminder(plan.notificationId);
    if (deleting.photoUri) removeDocumentFile(deleting.photoUri);
    deleteEvent(deleting.id);
    setDeleting(null);
    if (detailId === deleting.id) setDetailId(null);
  };

  return (
    <ScreenShell scene="events">
      <UpgradeSheet visible={photoLimit} message="نسخهٔ رایگان تا ۵ عکس (فاکتور و رویداد) را نگه می‌دارد. با پرو نامحدود است." onClose={() => setPhotoLimit(false)} />
      <PageHeader eyebrow="تصادف، خرابی، جریمه و ..." title="رویدادها" subtitle={segment === "events" ? "هر اتفاقی که برای خودرو می‌افتد را ثبت و پیگیری کنید." : "همهٔ برنامه‌های پیگیری رویدادها، یک‌جا."}
        trailing={<AppButton label="رویداد تازه" icon="plus" compact onPress={openNew} />} />

      <ChipRow>
        <ChoiceChip label="رویدادها" icon="calendar-star" selected={segment === "events"} onPress={() => setSegment("events")} />
        <ChoiceChip label="برنامه‌های رویدادها" icon="timeline-check-outline" selected={segment === "plans"} onPress={() => setSegment("plans")} />
      </ChipRow>
      {data.vehicles.length > 1 ? (
        <ChipRow>
          <ChoiceChip label="همهٔ خودروها" selected={vehicleFilter === "all"} onPress={() => setVehicleFilter("all")} />
          {data.vehicles.map((vehicle) => <ChoiceChip key={vehicle.id} label={vehicle.name} icon="car-outline" selected={vehicleFilter === vehicle.id} onPress={() => setVehicleFilter(vehicle.id)} />)}
        </ChipRow>
      ) : null}
      {segment === "events" ? (
        <ChipRow>
          <ChoiceChip label="همهٔ انواع" selected={kindFilter === "all"} onPress={() => setKindFilter("all")} />
          {EVENT_KINDS.map((item) => <ChoiceChip key={item.kind} label={item.label} icon={item.icon as KhodroyarIconName} selected={kindFilter === item.kind} onPress={() => setKindFilter(item.kind)} />)}
        </ChipRow>
      ) : null}
      {notice ? <Notice text={notice} tone="success" /> : null}

      {segment === "events" ? (
        visible.length === 0 ? (
          <EmptyState icon="calendar-star" title="رویدادی ثبت نشده" message="تصادف، خرابی، جریمه، سفر یا هر اتفاق دیگری را ثبت کنید و برای آن برنامهٔ پیگیری بسازید." action={<AppButton label="ثبت رویداد" icon="plus" onPress={openNew} />} />
        ) : (
          <View style={styles.list}>
            {visible.map((event) => {
              const info = eventKindInfo(event.kind);
              const progress = planProgress(event);
              return (
                <Card key={event.id} style={styles.card}>
                  <View style={styles.head}>
                    <View style={styles.icon}><AppIcon name={info.icon as KhodroyarIconName} size={22} color={palette.accent} /></View>
                    <View style={styles.headText}>
                      <Text style={styles.title} numberOfLines={2}>{event.title}</Text>
                      <Text style={styles.sub}>{info.label} · {vehicleName(event.vehicleId)}</Text>
                    </View>
                    <IconButton icon="pencil-outline" label="ویرایش" onPress={() => openEdit(event)} />
                    <IconButton icon="delete-outline" label="حذف" tone="danger" onPress={() => setDeleting(event)} />
                  </View>
                  <View style={styles.meta}>
                    <Text style={styles.metaText}>{formatJalaliDate(event.date)}</Text>
                    {event.odometer !== undefined ? <Text style={styles.metaText}>{formatKilometers(event.odometer)}</Text> : null}
                    {event.cost ? <Text style={styles.metaText}>{formatMoney(event.cost)}</Text> : null}
                  </View>
                  {event.location ? <Text style={styles.sub}>محل: {event.location}</Text> : null}
                  {event.note ? <Text style={styles.sub}>{event.note}</Text> : null}
                  {event.photoUri ? (
                    <Pressable accessibilityRole="button" accessibilityLabel="دیدن عکس" onPress={() => setViewPhoto(event.photoUri ?? null)}>
                      <Image source={{ uri: event.photoUri }} style={styles.photo} contentFit="cover" />
                    </Pressable>
                  ) : null}
                  {progress.total > 0 ? (
                    <View style={{ gap: 6 }}>
                      <Text style={styles.sub}>{progress.done.toLocaleString("fa-IR")} از {progress.total.toLocaleString("fa-IR")} برنامه انجام شده</Text>
                      <View style={styles.track}><View style={[styles.fill, { width: `${Math.round((progress.done / progress.total) * 100)}%` }]} /></View>
                    </View>
                  ) : null}
                  <AppButton label={progress.total ? "برنامه‌های پیگیری" : "افزودن برنامهٔ پیگیری"} icon="timeline-plus-outline" tone="soft" compact onPress={() => { setDetailId(event.id); setPlanError(""); }} />
                </Card>
              );
            })}
          </View>
        )
      ) : allPlans.length === 0 ? (
        <EmptyState icon="timeline-check-outline" title="برنامه‌ای نیست" message="در هر رویداد می‌توانید برنامهٔ پیگیری با تاریخ و آلارم بسازید؛ مثلاً «گزارش به بیمه» برای تصادف." />
      ) : (
        <View style={styles.list}>
          {allPlans.map(({ plan, event }) => {
            const status = planStatus(plan, today);
            return (
              <Card key={plan.id} style={styles.card}>
                <View style={styles.head}>
                  <IconButton icon={plan.done ? "checkbox-marked-circle-outline" : "checkbox-blank-circle-outline"} label={plan.done ? "انجام‌شده" : "علامت انجام"} onPress={() => void togglePlan(event, plan)} />
                  <View style={styles.headText}>
                    <Text style={[styles.title, plan.done && { textDecorationLine: "line-through", color: palette.muted }]}>{plan.title}</Text>
                    <Text style={styles.sub}>{event.title} · {vehicleName(event.vehicleId)}</Text>
                  </View>
                  <StatusBadge label={status === "done" ? "انجام شد" : status === "overdue" ? "عقب‌افتاده" : status === "today" ? "امروز" : status === "upcoming" ? formatJalaliDate(plan.dueDate ?? "") : "بدون تاریخ"} tone={status === "overdue" ? "overdue" : status === "today" ? "soon" : status === "done" ? "done" : "neutral"} />
                </View>
              </Card>
            );
          })}
        </View>
      )}

      <Sheet visible={formOpen} title={editing ? "ویرایش رویداد" : "رویداد تازه"} subtitle="هر اتفاقی که برای خودرو افتاده را ثبت کنید." onClose={closeForm}>
        <Text style={styles.label}>نوع رویداد</Text>
        <ChipRow>
          {EVENT_KINDS.map((item) => <ChoiceChip key={item.kind} label={item.label} icon={item.icon as KhodroyarIconName} selected={form.kind === item.kind} onPress={() => setForm((c) => ({ ...c, kind: item.kind, title: c.title || item.label }))} />)}
        </ChipRow>
        <Text style={styles.label}>خودرو</Text>
        <ChipRow>
          {data.vehicles.map((vehicle) => <ChoiceChip key={vehicle.id} label={vehicle.name} selected={form.vehicleId === vehicle.id} onPress={() => setForm((c) => ({ ...c, vehicleId: vehicle.id }))} />)}
        </ChipRow>
        <TextField label="عنوان" value={form.title} onChangeText={(title) => setForm((c) => ({ ...c, title }))} placeholder="مثلاً تصادف در بزرگراه" />
        <TextField label="تاریخ (شمسی)" value={form.date} onChangeText={(date) => setForm((c) => ({ ...c, date }))} />
        <TextField label="کیلومتر (اختیاری)" value={form.odometer} onChangeText={(v) => setForm((c) => ({ ...c, odometer: normalizeDigits(v) }))} keyboardType="number-pad" />
        <TextField label="هزینه (تومان، اختیاری)" value={form.cost} onChangeText={(v) => setForm((c) => ({ ...c, cost: normalizeDigits(v) }))} keyboardType="number-pad" />
        {!editing && form.cost.trim() ? (
          <ChipRow>
            <ChoiceChip label="در سوابق هزینه هم ثبت شود" icon="notebook-outline" selected={form.recordCost} onPress={() => setForm((c) => ({ ...c, recordCost: !c.recordCost }))} />
          </ChipRow>
        ) : null}
        <TextField label="محل (اختیاری)" value={form.location} onChangeText={(location) => setForm((c) => ({ ...c, location }))} />
        <TextField label="توضیحات (اختیاری)" value={form.note} onChangeText={(note) => setForm((c) => ({ ...c, note }))} multiline />
        {form.photoUri ? <Image source={{ uri: form.photoUri }} style={styles.photo} contentFit="cover" /> : null}
        <View style={{ flexDirection: "row-reverse", gap: 8 }}>
          <AppButton label={form.photoUri ? "عکس جدید با دوربین" : "دوربین"} icon="camera-outline" tone="soft" compact onPress={() => void attachPhoto("camera")} style={{ flex: 1 }} />
          <AppButton label={form.photoUri ? "تغییر از بایگانی" : "بایگانی"} icon="image-outline" tone="soft" compact onPress={() => void attachPhoto("gallery")} style={{ flex: 1 }} />
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <AppButton label={editing ? "ذخیرهٔ تغییرات" : "ثبت رویداد"} icon="check" onPress={save} />
      </Sheet>

      <Sheet visible={detail !== null} title={detail ? `برنامه‌های «${detail.title}»` : ""} subtitle="کارهای پیگیری با تاریخ و آلارم" onClose={() => setDetailId(null)}>
        {detail ? (
          <>
            {detail.plans.length === 0 ? <Text style={styles.sub}>هنوز برنامه‌ای ندارد؛ از پیشنهادها یا کادر پایین اضافه کنید.</Text> : null}
            {detail.plans.map((plan) => (
              <View key={plan.id} style={styles.planRow}>
                <IconButton icon={plan.done ? "checkbox-marked-circle-outline" : "checkbox-blank-circle-outline"} label="تغییر وضعیت" onPress={() => void togglePlan(detail, plan)} />
                <View style={styles.headText}>
                  <Text style={[styles.title, plan.done && { textDecorationLine: "line-through", color: palette.muted }]}>{plan.title}</Text>
                  {plan.dueDate ? <Text style={styles.sub}>{formatJalaliDate(plan.dueDate)}</Text> : null}
                </View>
                <IconButton icon="delete-outline" label="حذف برنامه" tone="danger" onPress={() => void removePlan(detail, plan)} />
              </View>
            ))}
            {eventKindInfo(detail.kind).plans.filter((title) => !detail.plans.some((plan) => plan.title === title)).length ? <Text style={styles.label}>پیشنهادها (برای افزودن بزنید)</Text> : null}
            <ChipRow>
              {eventKindInfo(detail.kind).plans.filter((title) => !detail.plans.some((plan) => plan.title === title)).map((title) => (
                <ChoiceChip key={title} label={title} icon="plus" selected={false} onPress={() => void addPlan(title, "")} />
              ))}
            </ChipRow>
            <TextField label="برنامهٔ تازه" value={planTitle} onChangeText={setPlanTitle} placeholder="مثلاً مراجعه به شعبهٔ بیمه" />
            <TextField label="تاریخ انجام (شمسی، اختیاری)" value={planDate} onChangeText={setPlanDate} placeholder="۱۴۰۵/۰۹/۲۸" helperText="با تاریخ، آلارم هم تنظیم می‌شود." />
            {planError ? <Text style={styles.error}>{planError}</Text> : null}
            <AppButton label="افزودن برنامه" icon="plus" onPress={() => void addPlan(planTitle, planDate)} />
          </>
        ) : null}
      </Sheet>

      <Sheet visible={viewPhoto !== null} title="عکس رویداد" onClose={() => setViewPhoto(null)}>
        {viewPhoto ? <Image source={{ uri: viewPhoto }} style={{ width: "100%", height: 420, borderRadius: 14 }} contentFit="contain" /> : null}
      </Sheet>

      <ConfirmSheet visible={Boolean(deleting)} title="حذف رویداد؟" message={`«${deleting?.title ?? ""}» و برنامه‌های آن حذف می‌شود.`} onCancel={() => setDeleting(null)} onConfirm={() => void confirmDelete()} />
    </ScreenShell>
  );
}

const createStyles = (palette: Palette) => StyleSheet.create({
  list: { gap: 12 },
  card: { padding: 14, gap: 10 },
  head: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  icon: { width: 44, height: 44, borderRadius: 16, backgroundColor: palette.greenSoft, alignItems: "center", justifyContent: "center" },
  headText: { flex: 1, minWidth: 0, alignItems: "flex-start", gap: 3 },
  title: { color: palette.ink, fontSize: 14, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  sub: { color: palette.muted, fontSize: 12, lineHeight: 19, textAlign: "right", writingDirection: "rtl" },
  meta: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 12 },
  metaText: { color: palette.ink, fontSize: 12, fontWeight: "600", textAlign: "right", writingDirection: "rtl" },
  photo: { width: "100%", height: 150, borderRadius: 14 },
  track: { height: 7, borderRadius: 4, backgroundColor: palette.track, overflow: "hidden", alignItems: "flex-end" },
  fill: { height: "100%", borderRadius: 4, backgroundColor: palette.accent },
  label: { color: palette.ink, fontSize: 13, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  error: { color: palette.coral, fontSize: 12, textAlign: "right", writingDirection: "rtl" },
  planRow: { flexDirection: "row-reverse", alignItems: "center", gap: 6, backgroundColor: palette.surface, borderRadius: 16, padding: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: palette.line },
});
