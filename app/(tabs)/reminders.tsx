import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/components/khodroyar/text";
import { useRouter } from "expo-router";

import { AppButton, AppIcon, Card, ChoiceChip, ChipRow, ConfirmSheet, EmptyState, IconButton, Notice, PageHeader, ScreenShell, SectionHeading, Sheet, StatusBadge, TextField } from "@/components/khodroyar/ui";
import { usePalette } from "@/lib/khodroyar/appearance";
import type { Palette } from "@/lib/khodroyar/palette";
import { addMonthsToIsoDate, formatJalaliDate, formatKilometers, formatNumber, localDateToIso, normalizeDigits, parseIntegerInput, parseJalaliDate } from "@/lib/khodroyar/format";
import { cancelLocalReminder, scheduleDateReminder } from "@/lib/khodroyar/notifications";
import { getReminderState, getReminderStateLabel, getServiceProgress, getSortedReminders, SERVICE_TEMPLATES, type ServiceTemplate } from "@/lib/khodroyar/logic";
import { useGarageStore } from "@/lib/khodroyar/store";
import { usePro } from "@/lib/khodroyar/pro";
import { noteUserActionForAds } from "@/lib/khodroyar/ads";
import type { ReminderKind, VehicleReminder } from "@/lib/khodroyar/types";

const reminderTypes: { kind: ReminderKind; label: string; icon: "wrench-outline" | "shield-check-outline" | "file-check-outline" | "bell-outline" }[] = [
  { kind: "service", label: "سرویس", icon: "wrench-outline" },
  { kind: "insurance", label: "بیمه", icon: "shield-check-outline" },
  { kind: "inspection", label: "معاینهٔ فنی", icon: "file-check-outline" },
  { kind: "other", label: "متفرقه", icon: "bell-outline" },
];

type ReminderFilter = "active" | "done";
interface ReminderForm {
  vehicleId: string;
  kind: ReminderKind;
  title: string;
  date: string;
  km: string;
}

function newReminderForm(vehicleId = ""): ReminderForm {
  return { vehicleId, kind: "service", title: "", date: "", km: "" };
}

function createId(): string {
  return `reminder-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function RemindersScreen() {
  const palette = usePalette();
  const styles = useStyles();
  const router = useRouter();
  const { data, addReminder, updateReminder, deleteReminder, preferences } = useGarageStore();
  const { isPro } = usePro();
  const [filter, setFilter] = useState<ReminderFilter>("active");
  const [sheetVisible, setSheetVisible] = useState(false);
  const [form, setForm] = useState<ReminderForm>(() => newReminderForm(data.vehicles[0]?.id));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deleting, setDeleting] = useState<VehicleReminder | null>(null);
  const [templateVehicleId, setTemplateVehicleId] = useState(data.vehicles[0]?.id ?? "");

  const sorted = useMemo(() => getSortedReminders(data.reminders, data.vehicles), [data.reminders, data.vehicles]);
  const visible = sorted.filter((reminder) => filter === "done" ? reminder.done : !reminder.done);

  const openNew = () => {
    setForm(newReminderForm(data.vehicles[0]?.id));
    setError("");
    setNotice("");
    setSheetVisible(true);
  };

  const setKind = (kind: ReminderKind) => {
    setForm((current) => ({
      ...current,
      kind,
      title: current.title || reminderTypes.find((item) => item.kind === kind)?.label || "",
    }));
  };

  const saveReminder = async () => {
    const parsedDate = form.date.trim() ? parseJalaliDate(form.date) : null;
    const parsedKm = form.km.trim() ? parseIntegerInput(form.km) : null;
    if (!form.vehicleId) return setError("ابتدا یک خودرو انتخاب کنید.");
    if (!form.title.trim()) return setError("عنوان یادآوری را وارد کنید.");
    if (form.date.trim() && !parsedDate) return setError("تاریخ شمسی را به شکل ۱۴۰۵/۰۹/۲۸ بررسی کنید.");
    if (form.km.trim() && (parsedKm === null || parsedKm < 0)) return setError("کیلومتر را با عدد معتبر وارد کنید.");
    const dueDate = parsedDate ?? undefined;
    const dueKm = parsedKm ?? undefined;
    if (!dueDate && dueKm === undefined) return setError("دست‌کم تاریخ یا کیلومتر سررسید را وارد کنید.");

    const id = createId();
    const selectedVehicle = data.vehicles.find((item) => item.id === form.vehicleId);
    const reminder: VehicleReminder = {
      id,
      vehicleId: form.vehicleId,
      kind: form.kind,
      title: form.title.trim(),
      dueDate,
      dueKm: dueKm ?? undefined,
      baseKm: dueKm !== undefined ? selectedVehicle?.currentKm : undefined,
      done: false,
    };
    const scheduled = dueDate && selectedVehicle
      ? await scheduleDateReminder(reminder, selectedVehicle.name, preferences.notificationsEnabled)
      : { notificationId: undefined, permissionGranted: false };
    addReminder({ ...reminder, notificationId: scheduled.notificationId });
    noteUserActionForAds(isPro);
    setSheetVisible(false);
    setNotice(scheduled.permissionGranted
      ? "یادآوری ثبت شد؛ اعلان محلی برای ساعت ۹ صبح روز سررسید تنظیم شد."
      : preferences.notificationsEnabled ? "یادآوری ثبت شد؛ اگر اعلان در این دستگاه فعال نباشد، موعد را در همین فهرست می‌بینید." : "یادآوری ثبت شد (اعلان‌ها در تنظیمات خاموش است؛ موعد را در همین فهرست می‌بینید).");
  };

  const addTemplateReminder = async (template: ServiceTemplate) => {
    const vehicle = data.vehicles.find((item) => item.id === templateVehicleId);
    if (!vehicle) {
      setNotice("ابتدا یک خودرو ثبت کنید تا الگوی سرویس به آن متصل شود.");
      return;
    }
    const dueDate = addMonthsToIsoDate(localDateToIso(), template.intervalMonths);
    const reminder: VehicleReminder = {
      id: createId(),
      vehicleId: vehicle.id,
      kind: "service",
      title: template.title,
      dueDate: dueDate ?? undefined,
      dueKm: vehicle.currentKm + template.intervalKm,
      baseKm: vehicle.currentKm,
      done: false,
    };
    const scheduled = dueDate
      ? await scheduleDateReminder(reminder, vehicle.name, preferences.notificationsEnabled)
      : { notificationId: undefined, permissionGranted: false };
    addReminder({ ...reminder, notificationId: scheduled.notificationId });
    setNotice(`${template.title} برای «${vehicle.name}» با سررسید تاریخ و کیلومتر ثبت شد.`);
  };

  const markDone = async (reminder: VehicleReminder) => {
    await cancelLocalReminder(reminder.notificationId);
    updateReminder(reminder.id, { done: true, notificationId: undefined });
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    await cancelLocalReminder(deleting.notificationId);
    deleteReminder(deleting.id);
    setDeleting(null);
  };

  return (
    <ScreenShell>
      <PageHeader
        eyebrow="یادآوری‌های مهم"
        title="موعدها"
        subtitle="سرویس، بیمه و معاینهٔ فنی را از قلم نیندازید."
        trailing={<AppButton label="یادآور تازه" icon="plus" compact onPress={openNew} />}
      />

      {notice ? <Notice text={notice} tone="success" /> : null}

      <Card style={styles.infoCard}>
        <View style={styles.infoIcon}><AppIcon name="bell-ring-outline" size={21} color={palette.accent} /></View>
        <View style={styles.infoText}>
          <Text style={styles.infoTitle}>دو جور یادآوری</Text>
          <Text style={styles.infoCaption}>موعد تاریخ‌محور می‌تواند اعلان Android بگیرد؛ موعد کیلومتری با به‌روزرسانی کیلومتر خودرو بررسی می‌شود.</Text>
        </View>
      </Card>

      <ChipRow>
        <ChoiceChip label={`فعال · ${data.reminders.filter((item) => !item.done).length.toLocaleString("fa-IR")}`} selected={filter === "active"} onPress={() => setFilter("active")} icon="bell-outline" />
        <ChoiceChip label={`انجام‌شده · ${data.reminders.filter((item) => item.done).length.toLocaleString("fa-IR")}`} selected={filter === "done"} onPress={() => setFilter("done")} icon="check-circle-outline" />
      </ChipRow>

      <View style={styles.listBlock}>
        <SectionHeading title={filter === "active" ? "موعدهای در پیش" : "موعدهای انجام‌شده"} />
        {data.vehicles.length === 0 ? (
          <EmptyState
            icon="car-outline"
            title="اول خودرو را ثبت کنید"
            message="هر موعد به یکی از خودروهای خانواده وصل می‌شود."
            action={<AppButton label="رفتن به خودروها" icon="arrow-left" onPress={() => router.push("/cars")} />}
          />
        ) : visible.length ? (
          <View style={styles.reminderList}>
            {visible.map((reminder) => {
              const vehicle = data.vehicles.find((item) => item.id === reminder.vehicleId);
              const state = getReminderState(reminder, vehicle);
              const progress = getServiceProgress(reminder, vehicle);
              const type = reminderTypes.find((item) => item.kind === reminder.kind);
              const statusTone = state === "overdue" ? "overdue" : state === "soon" ? "soon" : state === "done" ? "done" : "neutral";
              return (
                <Card key={reminder.id} style={styles.reminderCard}>
                  <View style={styles.reminderHeader}>
                    <View style={styles.reminderIcon}><AppIcon name={type?.icon ?? "bell-outline"} size={19} color={palette.accent} /></View>
                    <View style={styles.reminderInfo}>
                      <View style={styles.titleLine}>
                        <Text style={styles.reminderTitle} numberOfLines={1}>{reminder.title}</Text>
                        {reminder.sample ? <Text style={styles.sampleTag}>نمونه</Text> : null}
                      </View>
                      <Text style={styles.reminderVehicle}>{vehicle?.name ?? "خودروی حذف‌شده"} · {type?.label}</Text>
                    </View>
                    <IconButton icon="delete-outline" label="حذف یادآوری" tone="danger" onPress={() => setDeleting(reminder)} />
                  </View>
                  <StatusBadge label={getReminderStateLabel(state)} tone={statusTone} />
                  <View style={styles.details}>
                    {reminder.dueDate ? <Detail icon="calendar-outline" text={formatJalaliDate(reminder.dueDate)} /> : null}
                    {reminder.dueKm !== undefined ? <Detail icon="speedometer" text={`تا ${formatKilometers(reminder.dueKm)}`} /> : null}
                  </View>
                  {progress ? (
                    <View style={styles.progressBlock}>
                      <View style={styles.progressHeader}>
                        <Text style={styles.progressLabel}>پیشرفت تا موعد کیلومتری</Text>
                        <Text style={styles.progressValue}>
                          {progress.remainingKm < 0
                            ? `گذشته از موعد · ${formatKilometers(Math.abs(progress.remainingKm))}`
                            : `باقی‌مانده ${formatKilometers(progress.remainingKm)}`}
                        </Text>
                      </View>
                      <View style={styles.progressTrack}>
                        <View style={[styles.progressFill, { width: `${progress.percent}%`, backgroundColor: progress.percent >= 100 ? palette.coral : progress.percent >= 80 ? palette.amber : palette.accent }]} />
                      </View>
                    </View>
                  ) : null}
                  {!reminder.done ? <AppButton label="علامت‌گذاری به‌عنوان انجام‌شده" icon="check" compact tone="soft" onPress={() => markDone(reminder)} /> : null}
                </Card>
              );
            })}
          </View>
        ) : (
          <EmptyState
            icon={filter === "active" ? "calendar-check-outline" : "check-circle-outline"}
            title={filter === "active" ? "موعد فعالی ندارید" : "هنوز موردی انجام نشده"}
            message={filter === "active" ? "برای سرویس بعدی، بیمه یا معاینهٔ فنی یک یادآور بسازید." : "وقتی یادآوری را انجام‌شده علامت بزنید، سابقه‌اش اینجا می‌ماند."}
            action={filter === "active" ? <AppButton label="ساخت یادآور" icon="plus" onPress={openNew} /> : undefined}
          />
        )}
      </View>

      <Card style={styles.templateCard}>
        <View style={styles.templateHeading}>
          <Text style={styles.templateTitle}>الگوهای آمادهٔ سرویس</Text>
          <Text style={styles.templateCaption}>یک الگو را لمس کنید تا یادآور تاریخ و کیلومتر ساخته شود.</Text>
        </View>
        {data.vehicles.length ? (
          <>
            <Text style={styles.formLabel}>خودرو</Text>
            <ChipRow>
              {data.vehicles.map((vehicle) => (
                <ChoiceChip key={vehicle.id} label={vehicle.name} selected={templateVehicleId === vehicle.id} onPress={() => setTemplateVehicleId(vehicle.id)} />
              ))}
            </ChipRow>
            <View style={styles.templateList}>
              {SERVICE_TEMPLATES.map((template) => (
                <Pressable key={template.id} onPress={() => { void addTemplateReminder(template); }} accessibilityRole="button" style={({ pressed }) => [styles.templateRow, pressed && styles.templatePressed]}>
                  <View style={styles.templateText}>
                    <Text style={styles.templateName}>{template.title}</Text>
                    <Text style={styles.templateInterval}>هر {formatKilometers(template.intervalKm)} یا {formatNumber(template.intervalMonths)} ماه</Text>
                  </View>
                  <AppIcon name="plus-circle-outline" size={21} color={palette.accent} />
                </Pressable>
              ))}
            </View>
            <Text style={styles.templateFootnote}>فاصله‌ها عمومی و پیشنهادی‌اند؛ دفترچهٔ راهنمای همان مدل و نظر متخصص اولویت دارد.</Text>
          </>
        ) : (
          <Text style={styles.templateCaption}>برای استفاده از الگوها ابتدا خودرو اضافه کنید.</Text>
        )}
      </Card>

      <Sheet visible={sheetVisible} title="یادآور تازه" subtitle="تاریخ یا کیلومتر کافی است؛ می‌توانید هر دو را ثبت کنید." onClose={() => setSheetVisible(false)}>
        <Text style={styles.formLabel}>نوع یادآوری</Text>
        <ChipRow>
          {reminderTypes.map((type) => (
            <ChoiceChip key={type.kind} label={type.label} icon={type.icon} selected={form.kind === type.kind} onPress={() => setKind(type.kind)} />
          ))}
        </ChipRow>
        <Text style={styles.formLabel}>خودرو</Text>
        <ChipRow>
          {data.vehicles.map((vehicle) => (
            <ChoiceChip key={vehicle.id} label={vehicle.name} selected={form.vehicleId === vehicle.id} onPress={() => setForm((current) => ({ ...current, vehicleId: vehicle.id }))} />
          ))}
        </ChipRow>
        <TextField label="عنوان" value={form.title} onChangeText={(title) => setForm((current) => ({ ...current, title }))} placeholder="مثلاً تمدید بیمهٔ شخص ثالث" />
        <TextField label="تاریخ شمسی (اختیاری)" value={form.date} onChangeText={(date) => setForm((current) => ({ ...current, date }))} placeholder="۱۴۰۵/۰۹/۲۸" helperText="در صورت مجوز، اعلان Android ساعت ۹ صبح روز سررسید می‌آید." />
        <TextField label="کیلومتر سررسید (اختیاری)" value={form.km} onChangeText={(km) => setForm((current) => ({ ...current, km: normalizeDigits(km) }))} placeholder="۵۰۰۰۰" keyboardType="number-pad" helperText="موعد کیلومتری با آخرین کیلومتر ثبت‌شده مقایسه می‌شود." />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <AppButton label="ذخیرهٔ یادآور" icon="check" onPress={saveReminder} />
      </Sheet>

      <ConfirmSheet
        visible={Boolean(deleting)}
        title="حذف یادآوری؟"
        message={`«${deleting?.title ?? "این موعد"}» و اعلان زمان‌بندی‌شدهٔ آن حذف می‌شود.`}
        onCancel={() => setDeleting(null)}
        onConfirm={confirmDelete}
      />
    </ScreenShell>
  );
}

function Detail({ icon, text }: { icon: "calendar-outline" | "speedometer"; text: string }) {
  const palette = usePalette();
  const styles = useStyles();
  return (
    <View style={styles.detail}>
      <AppIcon name={icon} size={15} color={palette.muted} />
      <Text style={styles.detailText}>{text}</Text>
    </View>
  );
}

const createStyles = (palette: Palette) => StyleSheet.create({
  infoCard: { flexDirection: "row-reverse", alignItems: "center", gap: 11, backgroundColor: palette.infoBg, borderColor: palette.infoBorder, padding: 13 },
  infoIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: palette.surface, alignItems: "center", justifyContent: "center" },
  infoText: { flex: 1, alignItems: "flex-start", gap: 4 },
  infoTitle: { color: palette.ink, fontSize: 12, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  infoCaption: { color: palette.muted, fontSize: 12, lineHeight: 17, textAlign: "right", writingDirection: "rtl" },
  listBlock: { gap: 11 },
  reminderList: { gap: 10 },
  reminderCard: { gap: 12, padding: 14 },
  reminderHeader: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  reminderIcon: { width: 41, height: 41, borderRadius: 15, backgroundColor: palette.greenSoft, alignItems: "center", justifyContent: "center" },
  reminderInfo: { flex: 1, minWidth: 0, alignItems: "flex-start", gap: 4 },
  titleLine: { flexDirection: "row-reverse", alignItems: "center", gap: 6, maxWidth: "100%" },
  reminderTitle: { color: palette.ink, fontSize: 14, fontWeight: "800", textAlign: "right", writingDirection: "rtl", flexShrink: 1 },
  reminderVehicle: { color: palette.muted, fontSize: 12, textAlign: "right", writingDirection: "rtl" },
  sampleTag: { color: palette.amberInk, backgroundColor: palette.amberSoft, fontSize: 11, fontWeight: "700", borderRadius: 7, paddingHorizontal: 6, paddingVertical: 3 },
  details: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 12 },
  detail: { flexDirection: "row-reverse", alignItems: "center", gap: 4 },
  detailText: { color: palette.muted, fontSize: 11, textAlign: "right", writingDirection: "rtl" },
  progressBlock: { gap: 7 },
  progressHeader: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center", gap: 8 },
  progressLabel: { color: palette.ink, fontSize: 12, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  progressValue: { color: palette.muted, fontSize: 11, textAlign: "left", writingDirection: "rtl", fontVariant: ["tabular-nums"] },
  progressTrack: { height: 7, borderRadius: 4, overflow: "hidden", backgroundColor: palette.track, alignItems: "flex-end" },
  progressFill: { height: "100%", borderRadius: 4 },
  templateCard: { gap: 13 },
  templateHeading: { alignItems: "flex-start", gap: 4 },
  templateTitle: { color: palette.ink, fontSize: 15, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  templateCaption: { color: palette.muted, fontSize: 12, lineHeight: 16, textAlign: "right", writingDirection: "rtl" },
  templateList: { gap: 7 },
  templateRow: { flexDirection: "row-reverse", alignItems: "center", gap: 10, minHeight: 52, paddingHorizontal: 11, paddingVertical: 8, backgroundColor: palette.surfaceAlt, borderRadius: 14 },
  templatePressed: { opacity: 0.7 },
  templateText: { flex: 1, alignItems: "flex-start", gap: 3 },
  templateName: { color: palette.ink, fontSize: 11, fontWeight: "800", textAlign: "right", writingDirection: "rtl" },
  templateInterval: { color: palette.muted, fontSize: 11, textAlign: "right", writingDirection: "rtl", fontVariant: ["tabular-nums"] },
  templateFootnote: { color: palette.muted, fontSize: 11, lineHeight: 15, textAlign: "right", writingDirection: "rtl" },
  formLabel: { color: palette.ink, fontSize: 13, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  error: { color: palette.coral, fontSize: 12, textAlign: "right", writingDirection: "rtl" },
});


function useStyles() {
  const palette = usePalette();
  return useMemo(() => createStyles(palette), [palette]);
}
