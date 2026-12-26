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

import { buildNextPmReminder, computePmDue, getServiceTemplate, isPmReminder, summarizePm, SERVICE_TEMPLATES } from "../lib/khodroyar/logic";

describe("PM maintenance plan", () => {
  const pm = { id: "r1", vehicleId: "v1", kind: "service" as const, title: "روغن", done: false, intervalKm: 5000, intervalMonths: 6, templateId: "engine-oil", dueKm: 15000, baseKm: 10000 };

  it("computes next due km and date from last service", () => {
    expect(computePmDue(5000, 6, 40_000, "2026-01-31")).toEqual({ dueKm: 45_000, dueDate: "2026-07-31", baseKm: 40_000 });
    expect(computePmDue(0, 12, 1000, "2026-03-10")).toEqual({ dueKm: undefined, dueDate: "2027-03-10", baseKm: undefined });
    expect(computePmDue(undefined, undefined, 1000, "2026-03-10")).toEqual({ dueKm: undefined, dueDate: undefined, baseKm: undefined });
  });

  it("renews from the actual done km, not the planned one", () => {
    const next = buildNextPmReminder(pm, 16_200, "2026-05-01", "r2");
    expect(next).toMatchObject({ id: "r2", dueKm: 21_200, baseKm: 16_200, dueDate: "2026-11-01", done: false, templateId: "engine-oil", intervalKm: 5000 });
  });

  it("does not renew a non-PM reminder", () => {
    expect(isPmReminder({ ...pm, intervalKm: undefined, intervalMonths: undefined })).toBe(false);
    expect(buildNextPmReminder({ ...pm, intervalKm: undefined, intervalMonths: undefined }, 1, "2026-01-01", "x")).toBeNull();
    expect(isPmReminder({ ...pm, kind: "insurance" })).toBe(false);
  });

  it("summarises overdue and soon items", () => {
    const vehicle = { id: "v1", name: "پراید", currentKm: 15_500, createdAt: "2026-01-01" };
    const soon = { ...pm, id: "r3", dueKm: 16_200 };
    const later = { ...pm, id: "r4", dueKm: 30_000, dueDate: undefined };
    expect(summarizePm([pm, soon, later, { ...pm, id: "r5", done: true }], vehicle, "2026-02-01")).toEqual({ overdue: 1, soon: 1, upcoming: 1 });
  });

  it("template ids are unique and have an interval", () => {
    expect(new Set(SERVICE_TEMPLATES.map((t) => t.id)).size).toBe(SERVICE_TEMPLATES.length);
    SERVICE_TEMPLATES.forEach((t) => expect(t.intervalKm > 0 || t.intervalMonths > 0).toBe(true));
    expect(getServiceTemplate("timing-belt")?.intervalKm).toBe(60_000);
  });
});

import { getDailyKmRate, getVehicleCostReport, predictDueDateByUsage } from "../lib/khodroyar/logic";

describe("usage prediction and cost report", () => {
  const e = (id: string, date: string, odometer: number, amount = 100, category = "سوخت", kind: "expense" | "service" = "expense") =>
    ({ id, vehicleId: "v1", kind, title: id, category, amount, date, odometer }) as VehicleEntry;
  const entries = [e("a", "2026-11-01", 10_000), e("b", "2026-12-01", 11_500, 200, "تعمیر", "service")];

  it("estimates km per day and needs enough data", () => {
    expect(getDailyKmRate(entries, "v1", "2026-12-10")).toBeCloseTo(50, 1);
    expect(getDailyKmRate([e("a", "2026-12-01", 100), e("b", "2026-12-05", 400)], "v1", "2026-12-10")).toBeNull();
    expect(getDailyKmRate([e("a", "2026-11-01", 100)], "v1", "2026-12-10")).toBeNull();
  });

  it("predicts the due date from the rate", () => {
    const vehicle = { id: "v1", name: "x", currentKm: 11_500, createdAt: "2026-01-01" } as Vehicle;
    const r = { id: "r", vehicleId: "v1", kind: "service", title: "t", done: false, dueKm: 12_000 } as VehicleReminder;
    expect(predictDueDateByUsage(r, vehicle, 50, "2026-12-10")).toBe("2026-12-20");
    expect(predictDueDateByUsage({ ...r, dueKm: 11_000 }, vehicle, 50, "2026-12-10")).toBe("2026-12-10");
    expect(predictDueDateByUsage(r, vehicle, null, "2026-12-10")).toBeNull();
    expect(predictDueDateByUsage({ ...r, dueKm: undefined }, vehicle, 50, "2026-12-10")).toBeNull();
  });

  it("builds a per-vehicle cost report", () => {
    const report = getVehicleCostReport(entries, "v1");
    expect(report).toMatchObject({ total: 300, fuel: 100, service: 200, other: 0, distance: 1500, count: 2 });
    expect(report.topCategories[0]).toEqual({ category: "تعمیر", amount: 200 });
    expect(getVehicleCostReport(entries, "none")).toMatchObject({ total: 0, costPerKm: null, count: 0 });
  });
});

import { planAlarmTimes } from "../lib/khodroyar/alarm-plan";

describe("alarm plan", () => {
  const now = new Date(2026, 11, 20, 12, 0).getTime();
  it("schedules the due day and the lead day at the chosen hour", () => {
    const plans = planAlarmTimes("2026-12-30", { hour: 9, leadDays: 3 }, now);
    expect(plans.map((p) => [p.lead, p.date.getDate(), p.date.getHours()])).toEqual([[0, 30, 9], [3, 27, 9]]);
  });
  it("drops times already in the past and handles no lead", () => {
    expect(planAlarmTimes("2026-12-21", { hour: 9, leadDays: 3 }, now).map((p) => p.lead)).toEqual([0]);
    expect(planAlarmTimes("2026-12-20", { hour: 9, leadDays: 0 }, now)).toEqual([]);
    expect(planAlarmTimes("bad", { hour: 9, leadDays: 1 }, now)).toEqual([]);
  });
});

import { eventKindInfo, flattenPlans, planProgress, planStatus, sortPlans } from "../lib/khodroyar/events";
import { migrateLocalGarageData } from "../lib/khodroyar/types";

describe("events and plans", () => {
  const event = { id: "e1", vehicleId: "v1", kind: "accident", title: "تصادف", date: "2026-12-01", createdAt: "", plans: [
    { id: "p1", title: "الف", dueDate: "2026-12-25", done: false }, { id: "p2", title: "ب", dueDate: "2026-12-20", done: false },
    { id: "p3", title: "ج", done: false }, { id: "p4", title: "د", dueDate: "2026-12-10", done: true }, { id: "p5", title: "ه", dueDate: "2026-12-30", done: false },
  ] } as never;
  it("classifies and sorts plans", () => {
    const today = "2026-12-25";
    expect(planStatus((event as { plans: never[] }).plans[0], today)).toBe("today");
    const order = sortPlans(flattenPlans([event]), today).map((x) => x.plan.id);
    expect(order).toEqual(["p2", "p1", "p5", "p3", "p4"]);
    expect(planProgress(event)).toEqual({ done: 1, total: 5 });
  });
  it("knows kinds and migrates old data without events", () => {
    expect(eventKindInfo("accident").plans.length).toBeGreaterThan(0);
    expect(eventKindInfo("zzz" as never).kind).toBe("other");
    expect(migrateLocalGarageData({ schemaVersion: 3, vehicles: [], entries: [], reminders: [] })?.events).toEqual([]);
  });
});

import { FREE_LIMITS, canAddWithin, computeUnlocks, countPhotos } from "../lib/khodroyar/entitlement";

describe("store entitlements", () => {
  const skus = { noAds: "remove_ads", themePack: "theme_pack", lifetime: "pro_lifetime" };
  const now = Date.parse("2026-12-26T10:00:00Z");
  const fresh = new Date(now - 60_000).toISOString();
  it("limits for free users", () => {
    expect(canAddWithin(FREE_LIMITS.vehicles, 1, false)).toBe(false);
    expect(canAddWithin(FREE_LIMITS.vehicles, 5, true)).toBe(true);
    expect(canAddWithin(FREE_LIMITS.documents, 4, false)).toBe(true);
  });
  it("one-time purchases unlock only their part", () => {
    const noAds = computeUnlocks({ active: false, owned: ["remove_ads"], verifiedAt: fresh }, skus, now);
    expect(noAds).toEqual({ pro: false, adsFree: true, themes: false });
    const themes = computeUnlocks({ active: false, owned: ["theme_pack"], verifiedAt: fresh }, skus, now);
    expect(themes).toEqual({ pro: false, adsFree: false, themes: true });
  });
  it("lifetime and subscription unlock everything", () => {
    expect(computeUnlocks({ active: false, owned: ["pro_lifetime"], verifiedAt: fresh }, skus, now)).toEqual({ pro: true, adsFree: true, themes: true });
    expect(computeUnlocks({ active: true, owned: [], verifiedAt: fresh }, skus, now).pro).toBe(true);
  });
  it("expires after offline grace and with no cache", () => {
    const old = new Date(now - 30 * 86_400_000).toISOString();
    expect(computeUnlocks({ active: false, owned: ["pro_lifetime"], verifiedAt: old }, skus, now).pro).toBe(false);
    expect(computeUnlocks(null, skus, now)).toEqual({ pro: false, adsFree: false, themes: false });
  });
  it("counts photos", () => {
    expect(countPhotos({ entries: [{ receiptUri: "a" }, {}], events: [{ photoUri: "b" }, {}] })).toBe(2);
  });
});

import { isCriticalReminder, planAlarmTimes as planTimes } from "../lib/khodroyar/alarm-plan";
import { buildReportItems, reportItemRows, reportItemsTotal } from "../lib/khodroyar/report";

describe("emergency alarms and unified report", () => {
  it("detects critical reminders", () => {
    expect(isCriticalReminder({ title: "تمدید بیمه شخص ثالث" })).toBe(true);
    expect(isCriticalReminder({ title: "معاینه فنی" })).toBe(true);
    expect(isCriticalReminder({ title: "تعویض تسمهٔ تایم", templateId: "timing-belt" })).toBe(true);
    expect(isCriticalReminder({ title: "تعویض فیلتر هوا", templateId: "air-filter" })).toBe(false);
  });
  it("critical plan has many leads and overdue follow-ups", () => {
    const now = Date.parse("2026-01-01T00:00:00");
    const normal = planTimes("2026-03-01", { hour: 9, leadDays: 1 }, now, false);
    const critical = planTimes("2026-03-01", { hour: 9, leadDays: 1 }, now, true);
    expect(normal).toHaveLength(2);
    expect(critical.length).toBe(10);
    expect(critical.some((p) => p.lead === -1)).toBe(true);
  });
  it("merges entries, events and reminders with filters", () => {
    const data = {
      entries: [{ id: "e1", vehicleId: "v1", kind: "expense" as const, title: "بنزین", category: "سوخت", amount: 100, date: "2026-02-01", odometer: 10 }],
      events: [{ id: "ev1", vehicleId: "v2", kind: "accident" as const, title: "تصادف", date: "2026-02-05", cost: 500, plans: [], createdAt: "x" }],
      reminders: [{ id: "r1", vehicleId: "v1", kind: "date" as never, title: "معاینه فنی", dueDate: "2026-03-01", done: false }],
    };
    expect(buildReportItems(data, {})).toHaveLength(3);
    expect(buildReportItems(data, { vehicleId: "v1" })).toHaveLength(2);
    expect(buildReportItems(data, { sources: ["event"] })).toHaveLength(1);
    const items = buildReportItems(data, { vehicleId: "all" });
    expect(reportItemsTotal(items)).toBe(600);
    expect(reportItemRows(items, [{ id: "v1", name: "پراید" } as never])[0]).toHaveLength(8);
  });
});
