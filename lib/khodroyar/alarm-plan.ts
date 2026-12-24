export interface AlarmOptions {
  hour: number;
  leadDays: number;
}

/** زمان‌های اعلان برای یک تاریخ سررسید: روز خود موعد و (در صورت تنظیم) چند روز قبل. */
export function planAlarmTimes(dueDate: string, opts: AlarmOptions, now = Date.now()): { date: Date; lead: number }[] {
  const base = new Date(`${dueDate}T00:00:00`);
  if (!Number.isFinite(base.getTime())) return [];
  const make = (lead: number) => {
    const date = new Date(base);
    date.setDate(date.getDate() - lead);
    date.setHours(opts.hour, 0, 0, 0);
    return { date, lead };
  };
  const plans = [make(0)];
  if (opts.leadDays > 0) plans.push(make(opts.leadDays));
  return plans.filter((plan) => plan.date.getTime() > now);
}

