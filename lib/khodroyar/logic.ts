import { getPersianMonthKey, localDateToIso, toPersianDigits } from "./format";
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
  intervalKm: number;
  intervalMonths: number;
  note: string;
}

/** Suggested generic intervals only; the vehicle's owner's manual takes precedence. */
export const SERVICE_TEMPLATES: ServiceTemplate[] = [
  { id: "engine-oil", title: "تعویض روغن و فیلتر روغن", intervalKm: 5_000, intervalMonths: 6, note: "بازهٔ پیشنهادی عمومی؛ با دفترچهٔ خودرو تطبیق دهید." },
  { id: "air-filter", title: "بازبینی فیلتر هوا", intervalKm: 10_000, intervalMonths: 12, note: "شرایط گردوغبار می‌تواند فاصله را کوتاه کند." },
  { id: "brake-check", title: "بازبینی لنت و ترمز", intervalKm: 10_000, intervalMonths: 12, note: "بازبینی دوره‌ای؛ تعویض با نظر متخصص." },
  { id: "timing-belt", title: "بازبینی تسمهٔ تایم", intervalKm: 60_000, intervalMonths: 36, note: "فاصلهٔ تعویض کاملاً وابسته به مدل و موتور است." },
];
