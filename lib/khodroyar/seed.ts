import type { LocalGarageData } from "./types";

function shiftDate(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export const SAMPLE_DATA: LocalGarageData = {
  schemaVersion: 3,
  vehicles: [
    {
      id: "sample-car-1",
      name: "دنا پلاس توربو",
      year: 1403,
      plate: "۲۱ ب ۳۴۵ ایران ۵۵",
      currentKm: 48_500,
      createdAt: new Date().toISOString(),
      sample: true,
    },
    {
      id: "sample-car-2",
      name: "پژو ۲۰۶ تیپ ۵",
      year: 1400,
      plate: "۴۴ الف ۲۲۱ ایران ۶۸",
      currentKm: 72_150,
      createdAt: new Date().toISOString(),
      sample: true,
    },
  ],
  entries: [
    {
      id: "sample-entry-1",
      vehicleId: "sample-car-1",
      kind: "service",
      title: "تعویض روغن و فیلتر",
      category: "سرویس دوره‌ای",
      amount: 2_450_000,
      date: shiftDate(-12),
      odometer: 47_300,
      note: "روغن ۵W-30 و فیلتر روغن",
      sample: true,
    },
    {
      id: "sample-entry-2",
      vehicleId: "sample-car-2",
      kind: "expense",
      title: "سوخت‌گیری",
      category: "سوخت",
      amount: 850_000,
      date: shiftDate(-4),
      odometer: 71_800,
      fuelLiters: 42,
      fuelFull: true,
      sample: true,
    },
    {
      id: "sample-entry-fuel-previous",
      vehicleId: "sample-car-2",
      kind: "expense",
      title: "سوخت‌گیری با باک کامل",
      category: "سوخت",
      amount: 820_000,
      date: shiftDate(-18),
      odometer: 71_000,
      fuelLiters: 40,
      fuelFull: true,
      sample: true,
    },
    {
      id: "sample-entry-3",
      vehicleId: "sample-car-1",
      kind: "expense",
      title: "بازدید و تنظیم ترمز",
      category: "تعمیر",
      amount: 1_200_000,
      date: shiftDate(-2),
      odometer: 48_100,
      sample: true,
    },
  ],
  reminders: [
    {
      id: "sample-reminder-1",
      vehicleId: "sample-car-1",
      kind: "service",
      title: "سرویس بعدی موتور",
      dueDate: shiftDate(24),
      dueKm: 50_000,
      baseKm: 47_300,
      done: false,
      sample: true,
    },
    {
      id: "sample-reminder-2",
      vehicleId: "sample-car-2",
      kind: "insurance",
      title: "تمدید بیمهٔ شخص ثالث",
      dueDate: shiftDate(16),
      done: false,
      sample: true,
    },
    {
      id: "sample-reminder-3",
      vehicleId: "sample-car-1",
      kind: "inspection",
      title: "معاینهٔ فنی",
      dueDate: shiftDate(70),
      done: false,
      sample: true,
    },
  ],
  documents: [],
  tombstones: {},
};
