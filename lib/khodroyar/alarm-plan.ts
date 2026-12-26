export interface AlarmOptions {
  hour: number;
  leadDays: number;
}

/** زمان‌های اعلان برای یک تاریخ سررسید: روز خود موعد و (در صورت تنظیم) چند روز قبل. */
/** موارد خطرناک/اضطراری: معاینهٔ فنی، بیمه‌ها، تسمهٔ تایم، ترمز. */
const CRITICAL_TEMPLATES = ["timing-belt", "brake-pads", "brake-fluid"];
const CRITICAL_WORDS = ["معاینه", "بیمه", "شخص ثالث", "بدنه", "تسمه تایم", "تسمهٔ تایم", "ترمز", "لنت"];

export function isCriticalReminder(reminder: { title: string; templateId?: string }): boolean {
  if (reminder.templateId && CRITICAL_TEMPLATES.includes(reminder.templateId)) return true;
  const title = reminder.title.replace(/\u200c/g, " ");
  return CRITICAL_WORDS.some((word) => title.includes(word));
}

/** پیش‌هشدارهای موارد اضطراری (روز قبل از موعد) و پیگیری پس از موعد. */
export const CRITICAL_LEADS = [30, 14, 7, 3, 2, 1, 0];
export const CRITICAL_OVERDUE_DAYS = [1, 2, 3];

export function planAlarmTimes(dueDate: string, opts: AlarmOptions, now = Date.now(), critical = false): { date: Date; lead: number }[] {
  const base = new Date(`${dueDate}T00:00:00`);
  if (!Number.isFinite(base.getTime())) return [];
  const make = (lead: number) => {
    const date = new Date(base);
    date.setDate(date.getDate() - lead);
    date.setHours(opts.hour, 0, 0, 0);
    return { date, lead };
  };
  if (critical) {
    const plans = [...CRITICAL_LEADS, ...CRITICAL_OVERDUE_DAYS.map((d) => -d)].map(make);
    return plans.filter((plan) => plan.date.getTime() > now);
  }
  const plans = [make(0)];
  if (opts.leadDays > 0) plans.push(make(opts.leadDays));
  return plans.filter((plan) => plan.date.getTime() > now);
}

