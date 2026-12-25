import type { EventKind, EventPlan, VehicleEvent } from "./types";

export const EVENT_KINDS: { kind: EventKind; label: string; icon: string; plans: string[] }[] = [
  { kind: "accident", label: "تصادف", icon: "car-emergency", plans: ["گزارش به بیمه", "دریافت گزارش پلیس / کروکی", "ارزیابی خسارت توسط کارشناس", "تعمیر در کارگاه", "پیگیری دریافت خسارت"] },
  { kind: "breakdown", label: "خرابی", icon: "car-wrench", plans: ["تماس با امداد خودرو", "بردن به تعمیرگاه", "دریافت برآورد هزینه", "تست بعد از تعمیر"] },
  { kind: "fine", label: "جریمه", icon: "ticket-percent-outline", plans: ["پرداخت جریمه", "اعتراض به جریمه", "دریافت قبض"] },
  { kind: "inspection", label: "بازرسی/معاینه", icon: "clipboard-check-outline", plans: ["رفع نواقص معاینه", "معاینهٔ مجدد", "دریافت برچسب"] },
  { kind: "wash", label: "کارواش", icon: "car-wash", plans: [] },
  { kind: "trip", label: "سفر", icon: "map-marker-path", plans: ["بازدید فنی قبل از سفر", "کنترل باد لاستیک و روغن", "خرید کیت ایمنی"] },
  { kind: "modification", label: "تغییر و ارتقا", icon: "car-cog", plans: ["گرفتن مجوز", "نصب قطعه", "اصلاح سند"] },
  { kind: "other", label: "سایر رویدادها", icon: "calendar-star", plans: [] },
];

export function eventKindInfo(kind: EventKind) {
  return EVENT_KINDS.find((item) => item.kind === kind) ?? EVENT_KINDS[EVENT_KINDS.length - 1];
}

export interface FlatPlan {
  plan: EventPlan;
  event: VehicleEvent;
}

export function flattenPlans(events: VehicleEvent[]): FlatPlan[] {
  return events.flatMap((event) => event.plans.map((plan) => ({ plan, event })));
}

export type PlanStatus = "overdue" | "today" | "upcoming" | "undated" | "done";

export function planStatus(plan: EventPlan, today: string): PlanStatus {
  if (plan.done) return "done";
  if (!plan.dueDate) return "undated";
  if (plan.dueDate < today) return "overdue";
  return plan.dueDate === today ? "today" : "upcoming";
}

/** مرتب‌سازی: عقب‌افتاده، امروز، آینده (نزدیک‌ترین اول)، بدون تاریخ، انجام‌شده. */
export function sortPlans(items: FlatPlan[], today: string): FlatPlan[] {
  const rank: Record<PlanStatus, number> = { overdue: 0, today: 1, upcoming: 2, undated: 3, done: 4 };
  return [...items].sort((a, b) => {
    const ra = rank[planStatus(a.plan, today)];
    const rb = rank[planStatus(b.plan, today)];
    if (ra !== rb) return ra - rb;
    return (a.plan.dueDate ?? "").localeCompare(b.plan.dueDate ?? "");
  });
}

export function planProgress(event: VehicleEvent): { done: number; total: number } {
  return { done: event.plans.filter((plan) => plan.done).length, total: event.plans.length };
}
