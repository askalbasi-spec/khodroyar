import { describe, expect, it } from "vitest";

import { addMonthsToIsoDate, formatJalaliDate, normalizeDigits, parseDecimalInput, parseIntegerInput, parseJalaliDate } from "../lib/khodroyar/format";
import { getCurrentMonthCategoryTotals, getFleetCostPerKm, getFuelConsumption, getMonthlySpendSeries, getReminderState, getServiceProgress, sumPersianMonthEntries } from "../lib/khodroyar/logic";
import type { Vehicle, VehicleEntry, VehicleReminder } from "../lib/khodroyar/types";

const vehicle: Vehicle = {
  id: "car-1",
  name: "خودروی آزمون",
  currentKm: 49_300,
  createdAt: "2026-01-01T00:00:00.000Z",
};

const reminder: VehicleReminder = {
  id: "reminder-1",
  vehicleId: vehicle.id,
  kind: "service",
  title: "سرویس روغن",
  dueKm: 50_000,
  done: false,
};

describe("Khodroyar Persian input helpers", () => {
  it("normalizes Persian and Arabic digits and parses grouped amounts", () => {
    expect(normalizeDigits("۱۲۳۴٥٦" )).toBe("123456");
    expect(parseIntegerInput("۱٬۲۵۰٬۰۰۰ تومان")).toBe(1_250_000);
    expect(parseIntegerInput("  ")).toBeNull();
    expect(parseDecimalInput("۳۵٫۵")).toBe(35.5);
    expect(parseDecimalInput("۱,۲۵")).toBe(1.25);
  });

  it("round-trips a Jalali date through Gregorian storage", () => {
    const isoDate = parseJalaliDate("۱۴۰۵/۰۹/۲۸");
    expect(isoDate).toBe("2026-12-19");
    expect(formatJalaliDate(isoDate!)).toBe("۱۴۰۵/۰۹/۲۸");
    expect(addMonthsToIsoDate("2026-01-31", 1)).toBe("2026-02-28");
  });
});

describe("Khodroyar reminder and report rules", () => {
  it("marks a mileage reminder near when within 1000 kilometers", () => {
    expect(getReminderState(reminder, vehicle, "2026-12-19")).toBe("soon");
  });

  it("marks mileage and date reminders overdue when the threshold has passed", () => {
    expect(getReminderState({ ...reminder, dueKm: 48_000 }, vehicle, "2026-12-19")).toBe("overdue");
    expect(getReminderState({ ...reminder, dueKm: undefined, dueDate: "2026-12-18" }, vehicle, "2026-12-19")).toBe("overdue");
  });

  it("returns done before evaluating old deadlines", () => {
    expect(getReminderState({ ...reminder, done: true, dueKm: 10 }, vehicle, "2026-12-19")).toBe("done");
  });

  it("sums both service and expense entries for the active Persian month", () => {
    const entries: VehicleEntry[] = [
      { id: "a", vehicleId: vehicle.id, kind: "service", title: "سرویس", category: "سرویس", amount: 100, date: "2026-12-01", odometer: 10 },
      { id: "b", vehicleId: vehicle.id, kind: "expense", title: "سوخت", category: "سوخت", amount: 250, date: "2026-12-18", odometer: 20 },
      { id: "c", vehicleId: vehicle.id, kind: "expense", title: "قدیمی", category: "تعمیر", amount: 900, date: "2026-11-01", odometer: 30 },
    ];
    expect(sumPersianMonthEntries(entries, "2026-12-19")).toBe(350);
  });

  it("builds a six-month-compatible Persian spend series and current category shares", () => {
    const entries: VehicleEntry[] = [
      { id: "a", vehicleId: vehicle.id, kind: "service", title: "سرویس", category: "سرویس", amount: 100, date: "2026-12-01", odometer: 10 },
      { id: "b", vehicleId: vehicle.id, kind: "expense", title: "سوخت", category: "سوخت", amount: 250, date: "2026-12-18", odometer: 20 },
      { id: "c", vehicleId: vehicle.id, kind: "expense", title: "قدیمی", category: "تعمیر", amount: 900, date: "2026-11-01", odometer: 30 },
    ];
    const series = getMonthlySpendSeries(entries, "2026-12-19", 3);
    expect(series.map((item) => item.key)).toEqual(["1405-07", "1405-08", "1405-09"]);
    expect(series[2].total).toBe(350);
    expect(getCurrentMonthCategoryTotals(entries, "2026-12-19")).toEqual([
      { category: "سوخت", total: 250 },
      { category: "سرویس", total: 100 },
    ]);
  });

  it("calculates weighted fleet cost per kilometer from odometer spans", () => {
    const entries: VehicleEntry[] = [
      { id: "a", vehicleId: vehicle.id, kind: "expense", title: "سوخت", category: "سوخت", amount: 100, date: "2026-12-01", odometer: 10 },
      { id: "b", vehicleId: vehicle.id, kind: "service", title: "سرویس", category: "سرویس", amount: 300, date: "2026-12-18", odometer: 20 },
    ];
    expect(getFleetCostPerKm(entries)).toBe(40);
    expect(getFleetCostPerKm([entries[0]])).toBeNull();
  });

  it("calculates fuel consumption across full-tank anchors including partial fills", () => {
    const fills: VehicleEntry[] = [
      { id: "full-1", vehicleId: vehicle.id, kind: "expense", title: "باک کامل", category: "سوخت", amount: 1, date: "2026-10-01", odometer: 10_000, fuelLiters: 30, fuelFull: true },
      { id: "part", vehicleId: vehicle.id, kind: "expense", title: "نیمه‌پر", category: "سوخت", amount: 1, date: "2026-10-02", odometer: 10_300, fuelLiters: 15, fuelFull: false },
      { id: "full-2", vehicleId: vehicle.id, kind: "expense", title: "باک کامل", category: "سوخت", amount: 1, date: "2026-10-03", odometer: 10_500, fuelLiters: 20, fuelFull: true },
    ];
    expect(getFuelConsumption(fills, vehicle.id)).toBe(7);
    expect(getFuelConsumption(fills.slice(0, 2), vehicle.id)).toBeNull();
  });

  it("reports a clamped service progress percentage and remaining kilometers", () => {
    const progress = getServiceProgress({ ...reminder, baseKm: 48_000, dueKm: 50_000 }, vehicle);
    expect(progress).toEqual({ percent: 65, remainingKm: 700 });
  });
});
