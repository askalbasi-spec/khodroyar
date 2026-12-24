import { addMonthsToIsoDate, getPersianMonthKey, localDateToIso, toPersianDigits } from "./format";
import type { LocalGarageData, ReminderState, Vehicle, VehicleEntry, VehicleReminder } from "./types";

const DAY_MS = 86_400_000;

function isoDayNumber(isoDate: string): number | null {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  return Math.floor(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / DAY_MS);
}

export function daysUntil(targetDate: string, today = localDateToIso()): number | null {
  const target = isoDayNumber(targetDate);
  const current = isoDayNumber(today);
  if (target === null || current === null) return null;
  return target - current;
}

export function getReminderState(
  reminder: VehicleReminder,
  vehicle: Vehicle | undefined,
  today = localDateToIso(),
): ReminderState {
  if (reminder.done) return "done";

  const dateDays = reminder.dueDate ? daysUntil(reminder.dueDate, today) : null;
  const kmRemaining = reminder.dueKm !== undefined && vehicle
    ? reminder.dueKm - vehicle.currentKm
    : null;

  const overdueByDate = dateDays !== null && dateDays < 0;
  const overdueByKm = kmRemaining !== null && kmRemaining < 0;
  if (overdueByDate || overdueByKm) return "overdue";

  const dueSoonByDate = dateDays !== null && dateDays <= 30;
  const dueSoonByKm = kmRemaining !== null && kmRemaining <= 1_000;
  if (dueSoonByDate || dueSoonByKm) return "soon";

  return "upcoming";
}

export function getReminderStateLabel(state: ReminderState): string {
  switch (state) {
    case "overdue":
      return "سررسید گذشته";
    case "soon":
      return "نزدیک موعد";
    case "upcoming":
      return "بعداً";
    case "done":
      return "انجام‌شده";
  }
}

export function getVehicleById(data: LocalGarageData, vehicleId: string): Vehicle | undefined {
  return data.vehicles.find((vehicle) => vehicle.id === vehicleId);
}

export function getSortedReminders(
  reminders: VehicleReminder[],
  vehicles: Vehicle[],
  today = localDateToIso(),
): VehicleReminder[] {
  const vehicleById = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle]));
  const priority: Record<ReminderState, number> = { overdue: 0, soon: 1, upcoming: 2, done: 3 };
  return [...reminders].sort((a, b) => {
    const stateA = getReminderState(a, vehicleById.get(a.vehicleId), today);
    const stateB = getReminderState(b, vehicleById.get(b.vehicleId), today);
    if (priority[stateA] !== priority[stateB]) return priority[stateA] - priority[stateB];
    if (stateA === "done") return (b.dueDate ?? "").localeCompare(a.dueDate ?? "");
    return (a.dueDate ?? "9999-12-31").localeCompare(b.dueDate ?? "9999-12-31") ||
      (a.dueKm ?? Number.MAX_SAFE_INTEGER) - (b.dueKm ?? Number.MAX_SAFE_INTEGER);
  });
}

export function sumPersianMonthEntries(
  entries: VehicleEntry[],
  referenceDate = localDateToIso(),
): number {
  const currentMonth = getPersianMonthKey(referenceDate);
  if (!currentMonth) return 0;
  return entries.reduce((sum, entry) => (
    getPersianMonthKey(entry.date) === currentMonth ? sum + entry.amount : sum
  ), 0);
}

export function sumEntries(entries: VehicleEntry[]): number {
  return entries.reduce((sum, entry) => sum + entry.amount, 0);
}

export interface MonthSpendPoint {
  key: string;
  label: string;
  total: number;
}

export function getMonthlySpendSeries(
  entries: VehicleEntry[],
  referenceDate = localDateToIso(),
  months = 6,
): MonthSpendPoint[] {
  const current = getPersianMonthKey(referenceDate);
  if (!current || months < 1) return [];
  let [year, month] = current.split("-").map(Number);
  const keys: string[] = [];
  for (let index = 0; index < months; index += 1) {
    keys.push(`${year}-${String(month).padStart(2, "0")}`);
    month -= 1;
    if (month === 0) { month = 12; year -= 1; }
  }
  return keys.reverse().map((key) => {
    const [, monthText] = key.split("-");
    const total = entries.reduce((sum, entry) => (
      getPersianMonthKey(entry.date) === key ? sum + entry.amount : sum
    ), 0);
    return { key, label: toPersianDigits(String(Number(monthText))), total };
  });
}

export function getCurrentMonthCategoryTotals(
  entries: VehicleEntry[],
  referenceDate = localDateToIso(),
): { category: string; total: number }[] {
  const current = getPersianMonthKey(referenceDate);
  if (!current) return [];
  const totals = new Map<string, number>();
  for (const entry of entries) {
    if (getPersianMonthKey(entry.date) === current) {
      totals.set(entry.category, (totals.get(entry.category) ?? 0) + entry.amount);
    }
  }
  return [...totals.entries()]
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total);
}

export function getFleetCostPerKm(entries: VehicleEntry[]): number | null {
  const byVehicle = new Map<string, VehicleEntry[]>();
  for (const entry of entries) {
    if (entry.amount <= 0) continue;
    const list = byVehicle.get(entry.vehicleId) ?? [];
    list.push(entry);
    byVehicle.set(entry.vehicleId, list);
  }
  let amount = 0;
  let distance = 0;
  for (const list of byVehicle.values()) {
    const readings = list.map((entry) => entry.odometer);
    const span = Math.max(...readings) - Math.min(...readings);
    if (span <= 0) continue;
    amount += sumEntries(list);
    distance += span;
  }
  return distance > 0 ? Math.round(amount / distance) : null;
}

export function getFuelConsumption(
  entries: VehicleEntry[],
  vehicleId: string,
): number | null {
  const fuelEntries = entries
    .filter((entry) => entry.vehicleId === vehicleId && entry.category === "سوخت" &&
      Number.isFinite(entry.fuelLiters) && (entry.fuelLiters ?? 0) > 0)
    .sort((a, b) => a.odometer - b.odometer);
  const fullTanks = fuelEntries.filter((entry) => entry.fuelFull === true);
  if (fullTanks.length < 2) return null;
  let totalDistance = 0;
  let totalLiters = 0;
  for (let index = 1; index < fullTanks.length; index += 1) {
    const startKm = fullTanks[index - 1].odometer;
    const endKm = fullTanks[index].odometer;
    if (endKm <= startKm) continue;
    totalDistance += endKm - startKm;
    totalLiters += fuelEntries
      .filter((entry) => entry.odometer > startKm && entry.odometer <= endKm)
      .reduce((sum, entry) => sum + (entry.fuelLiters ?? 0), 0);
  }
  return totalDistance > 0 ? Math.round((totalLiters / totalDistance) * 1_000) / 10 : null;
}

export function getServiceProgress(
  reminder: VehicleReminder,
  vehicle: Vehicle | undefined,
): { percent: number; remainingKm: number } | null {
  if (reminder.dueKm === undefined || !vehicle) return null;
  const baseKm = reminder.baseKm ?? vehicle.currentKm;
  const interval = reminder.dueKm - baseKm;
  const remainingKm = reminder.dueKm - vehicle.currentKm;
  if (interval <= 0) return { percent: remainingKm <= 0 ? 100 : 0, remainingKm };
  const traveled = vehicle.currentKm - baseKm;
  return { percent: Math.max(0, Math.min(100, Math.round((traveled / interval) * 100))), remainingKm };
}

export function getNearestActiveReminder(
  reminders: VehicleReminder[],
  vehicles: Vehicle[],
  today = localDateToIso(),
): VehicleReminder | undefined {
  return getSortedReminders(reminders.filter((reminder) => !reminder.done), vehicles, today)[0];
}

export interface ServiceTemplate {
  id: string;
  title: string;
  /** 0 یعنی فقط زمانی (ماه) */
  intervalKm: number;
  /** 0 یعنی فقط کیلومتری */
  intervalMonths: number;
  icon: string;
  /** دستهٔ سابقه هنگام ثبت انجام کار */
  category: string;
  note: string;
}

/** بازه‌های عمومی و پیشنهادی؛ دفترچهٔ راهنمای همان خودرو و نظر متخصص اولویت دارد. */
export const SERVICE_TEMPLATES: ServiceTemplate[] = [
  { id: "engine-oil", title: "تعویض روغن موتور و فیلتر روغن", intervalKm: 5_000, intervalMonths: 6, icon: "oil", category: "روغن و فیلتر", note: "بسته به نوع روغن ۵ تا ۱۰ هزار کیلومتر؛ با دفترچه تطبیق دهید." },
  { id: "gearbox-oil", title: "تعویض روغن گیربکس", intervalKm: 40_000, intervalMonths: 36, icon: "cog-outline", category: "سرویس دوره‌ای", note: "دستی و اتوماتیک فرق دارد؛ مدل خودرو را در نظر بگیرید." },
  { id: "timing-belt", title: "تعویض تسمهٔ تایم", intervalKm: 60_000, intervalMonths: 48, icon: "cog-clockwise", category: "سرویس دوره‌ای", note: "پارگی تسمهٔ تایم می‌تواند به موتور آسیب جدی بزند؛ دقیق رعایت کنید." },
  { id: "belts", title: "تعویض تسمهٔ دینام و ملحقات", intervalKm: 60_000, intervalMonths: 48, icon: "engine-outline", category: "سرویس دوره‌ای", note: "همراه تسمهٔ تایم بازدید شود." },
  { id: "brake-pads", title: "تعویض لنت ترمز", intervalKm: 30_000, intervalMonths: 24, icon: "car-brake-alert", category: "ترمز", note: "عمر لنت به سبک رانندگی وابسته است؛ صدای ساییدگی را جدی بگیرید." },
  { id: "brake-fluid", title: "تعویض روغن ترمز", intervalKm: 40_000, intervalMonths: 24, icon: "water-outline", category: "ترمز", note: "روغن ترمز رطوبت جذب می‌کند؛ زمان‌محور هم هست." },
  { id: "tires", title: "تعویض لاستیک‌ها", intervalKm: 50_000, intervalMonths: 60, icon: "tire", category: "لاستیک", note: "عمق آج و تاریخ تولید لاستیک را هم بازرسی کنید." },
  { id: "tire-rotate", title: "جابه‌جایی و بادِ لاستیک‌ها", intervalKm: 10_000, intervalMonths: 6, icon: "rotate-3d-variant", category: "لاستیک", note: "برای فرسایش یکنواخت." },
  { id: "alignment", title: "بالانس و تنظیم زاویهٔ چرخ‌ها", intervalKm: 15_000, intervalMonths: 12, icon: "axis-arrow", category: "لاستیک", note: "بعد از برخورد با دست‌انداز شدید زودتر انجام شود." },
  { id: "spark-plugs", title: "تعویض شمع‌ها", intervalKm: 30_000, intervalMonths: 24, icon: "flash-outline", category: "سرویس دوره‌ای", note: "شمع پلاتینیومی/ایریدیومی عمر بیشتری دارد." },
  { id: "air-filter", title: "تعویض فیلتر هوا", intervalKm: 10_000, intervalMonths: 12, icon: "air-filter", category: "روغن و فیلتر", note: "در مسیرهای خاکی کوتاه‌تر کنید." },
  { id: "fuel-filter", title: "تعویض فیلتر بنزین", intervalKm: 20_000, intervalMonths: 24, icon: "gas-station-outline", category: "روغن و فیلتر", note: "" },
  { id: "cabin-filter", title: "تعویض فیلتر کابین (کولر)", intervalKm: 15_000, intervalMonths: 12, icon: "fan", category: "روغن و فیلتر", note: "" },
  { id: "coolant", title: "تعویض ضدیخ و مایع خنک‌کننده", intervalKm: 40_000, intervalMonths: 24, icon: "thermometer-water", category: "سرویس دوره‌ای", note: "" },
  { id: "battery", title: "تعویض باتری", intervalKm: 0, intervalMonths: 36, icon: "car-battery", category: "باتری", note: "عمر معمول ۳ تا ۴ سال؛ پیش از زمستان تست شود." },
  { id: "wipers", title: "تعویض تیغهٔ برف‌پاک‌کن", intervalKm: 0, intervalMonths: 12, icon: "wiper", category: "سایر سرویس", note: "" },
  { id: "shocks", title: "بازبینی/تعویض کمک‌فنرها", intervalKm: 80_000, intervalMonths: 60, icon: "car-traction-control", category: "سایر سرویس", note: "" },
];

export function getServiceTemplate(id: string | undefined): ServiceTemplate | undefined {
  return SERVICE_TEMPLATES.find((template) => template.id === id);
}

export function isPmReminder(reminder: VehicleReminder): boolean {
  return reminder.kind === "service" && (Boolean(reminder.intervalKm) || Boolean(reminder.intervalMonths));
}

/** سررسید یک آیتم PM از آخرین انجام (کیلومتر و تاریخ). */
export function computePmDue(
  intervalKm: number | undefined,
  intervalMonths: number | undefined,
  lastDoneKm: number,
  lastDoneDate: string,
): { dueKm?: number; dueDate?: string; baseKm?: number } {
  const dueKm = intervalKm && intervalKm > 0 ? lastDoneKm + intervalKm : undefined;
  const dueDate = intervalMonths && intervalMonths > 0 ? addMonthsToIsoDate(lastDoneDate, intervalMonths) ?? undefined : undefined;
  return { dueKm, dueDate, baseKm: dueKm !== undefined ? lastDoneKm : undefined };
}

/** دورهٔ بعدیِ آیتم PM پس از انجام‌شدن (در کیلومتر و تاریخ انجام واقعی). */
export function buildNextPmReminder(
  done: VehicleReminder,
  doneAtKm: number,
  doneDate: string,
  newId: string,
): VehicleReminder | null {
  if (!isPmReminder(done)) return null;
  const due = computePmDue(done.intervalKm, done.intervalMonths, doneAtKm, doneDate);
  if (due.dueKm === undefined && due.dueDate === undefined) return null;
  return {
    id: newId,
    vehicleId: done.vehicleId,
    kind: "service",
    title: done.title,
    ...due,
    done: false,
    intervalKm: done.intervalKm,
    intervalMonths: done.intervalMonths,
    templateId: done.templateId,
  };
}

export interface PmSummary {
  overdue: number;
  soon: number;
  upcoming: number;
}

export function summarizePm(reminders: VehicleReminder[], vehicle: Vehicle | undefined, today = localDateToIso()): PmSummary {
  const summary: PmSummary = { overdue: 0, soon: 0, upcoming: 0 };
  for (const reminder of reminders) {
    if (reminder.done || !isPmReminder(reminder)) continue;
    const state = getReminderState(reminder, vehicle, today);
    if (state === "overdue") summary.overdue += 1;
    else if (state === "soon") summary.soon += 1;
    else summary.upcoming += 1;
  }
  return summary;
}

const isoToDays = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / DAY_MS);
const daysToIso = (days: number) => new Date(days * DAY_MS).toISOString().slice(0, 10);

/**
 * میانگین کیلومتر در روز از ثبت‌های کیلومترشمار خودرو (۱۸۰ روز اخیر در صورت کافی بودن داده).
 * با دادهٔ ناکافی (کمتر از ۱۴ روز یا ۵۰ کیلومتر) null برمی‌گرداند تا پیش‌بینی گمراه‌کننده نباشد.
 */
export function getDailyKmRate(entries: VehicleEntry[], vehicleId: string, today = localDateToIso()): number | null {
  const points = entries
    .filter((entry) => entry.vehicleId === vehicleId && Number.isFinite(entry.odometer) && entry.odometer > 0 && entry.date <= today)
    .map((entry) => ({ day: isoToDays(entry.date), km: entry.odometer }));
  if (points.length < 2) return null;
  const recent = points.filter((point) => point.day >= isoToDays(today) - 180);
  const used = recent.length >= 2 ? recent : points;
  const first = used.reduce((a, b) => (b.day < a.day ? b : a));
  const last = used.reduce((a, b) => (b.day > a.day ? b : a));
  const days = last.day - first.day;
  const km = Math.max(...used.map((p) => p.km)) - Math.min(...used.map((p) => p.km));
  if (days < 14 || km < 50) return null;
  return km / days;
}

/** تاریخ تقریبی رسیدن به سررسید کیلومتری با نرخ مصرف فعلی (میلادی ISO) یا null. */
export function predictDueDateByUsage(reminder: VehicleReminder, vehicle: Vehicle | undefined, kmPerDay: number | null, today = localDateToIso()): string | null {
  if (!vehicle || reminder.dueKm === undefined || !kmPerDay || kmPerDay <= 0) return null;
  const remaining = reminder.dueKm - vehicle.currentKm;
  if (remaining <= 0) return today;
  const days = Math.ceil(remaining / kmPerDay);
  return days > 3650 ? null : daysToIso(isoToDays(today) + days);
}

export interface VehicleCostReport {
  total: number;
  fuel: number;
  service: number;
  other: number;
  distance: number;
  costPerKm: number | null;
  litersPer100Km: number | null;
  topCategories: { category: string; amount: number }[];
  count: number;
}

export function getVehicleCostReport(entries: VehicleEntry[], vehicleId: string): VehicleCostReport {
  const list = entries.filter((entry) => entry.vehicleId === vehicleId);
  const priced = list.filter((entry) => entry.amount > 0);
  const total = sumEntries(list);
  const fuel = sumEntries(list.filter((entry) => entry.category === "سوخت"));
  const service = sumEntries(list.filter((entry) => entry.kind === "service"));
  const readings = priced.map((entry) => entry.odometer);
  const distance = readings.length >= 2 ? Math.max(...readings) - Math.min(...readings) : 0;
  const byCategory = new Map<string, number>();
  for (const entry of list) byCategory.set(entry.category, (byCategory.get(entry.category) ?? 0) + entry.amount);
  return {
    total, fuel, service, other: Math.max(0, total - fuel - service), distance,
    costPerKm: distance > 0 ? Math.round(total / distance) : null,
    litersPer100Km: getFuelConsumption(entries, vehicleId),
    topCategories: [...byCategory.entries()].filter(([, amount]) => amount > 0).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([category, amount]) => ({ category, amount })),
    count: list.length,
  };
}
