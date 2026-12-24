import { useEffect, useRef } from "react";

import { getReminderState } from "@/lib/khodroyar/logic";
import { cancelLocalReminder, notifyKmDue, scheduleDateReminder, setAlarmOptions, setWeeklyKmNudge } from "@/lib/khodroyar/notifications";
import { useGarageStore } from "@/lib/khodroyar/store";

/** هماهنگ‌سازی آلارم‌ها: تنظیمات ساعت/پیش‌هشدار، هشدار کیلومتری و یادآور هفتگی. بدون رابط کاربری. */
export function NotificationSync() {
  const { data, hydrated, preferences, updateReminder } = useGarageStore();
  const { notificationsEnabled, alarmHour, leadDays, weeklyKmNudge } = preferences;
  const appliedKey = useRef<string | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;

  useEffect(() => { setAlarmOptions({ hour: alarmHour, leadDays }); }, [alarmHour, leadDays]);

  // با تغییر ساعت یا پیش‌هشدار، آلارم‌های تاریخ‌دار دوباره زمان‌بندی می‌شوند.
  useEffect(() => {
    if (!hydrated) return;
    const key = `${notificationsEnabled}|${alarmHour}|${leadDays}`;
    if (appliedKey.current === null) { appliedKey.current = key; return; }
    if (appliedKey.current === key) return;
    appliedKey.current = key;
    let cancelled = false;
    (async () => {
      for (const reminder of dataRef.current.reminders) {
        if (cancelled) return;
        if (reminder.done || !reminder.dueDate) continue;
        await cancelLocalReminder(reminder.notificationId);
        const vehicle = dataRef.current.vehicles.find((item) => item.id === reminder.vehicleId);
        const scheduled = vehicle ? await scheduleDateReminder(reminder, vehicle.name, notificationsEnabled) : { notificationId: undefined };
        updateReminder(reminder.id, { notificationId: scheduled.notificationId });
      }
    })();
    return () => { cancelled = true; };
  }, [hydrated, notificationsEnabled, alarmHour, leadDays, updateReminder]);

  // هشدار کیلومتری: هنگام نزدیک یا رد شدن موعد، یک‌بار.
  useEffect(() => {
    if (!hydrated || !notificationsEnabled) return;
    for (const reminder of data.reminders) {
      if (reminder.done || reminder.dueKm === undefined || reminder.kmNotified) continue;
      const vehicle = data.vehicles.find((item) => item.id === reminder.vehicleId);
      if (!vehicle) continue;
      const state = getReminderState(reminder, vehicle);
      if (state !== "soon" && state !== "overdue") continue;
      updateReminder(reminder.id, { kmNotified: true });
      void notifyKmDue(reminder, vehicle.name, state === "overdue");
    }
  }, [data.reminders, data.vehicles, hydrated, notificationsEnabled, updateReminder]);

  useEffect(() => {
    if (!hydrated) return;
    void setWeeklyKmNudge(notificationsEnabled && weeklyKmNudge);
  }, [hydrated, notificationsEnabled, weeklyKmNudge]);

  return null;
}
