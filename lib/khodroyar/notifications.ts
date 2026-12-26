import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { isCriticalReminder, planAlarmTimes, type AlarmOptions } from "./alarm-plan";
import type { VehicleReminder } from "./types";

export interface ScheduledReminder {
  notificationId?: string;
  permissionGranted: boolean;
}

let options: AlarmOptions = { hour: 9, leadDays: 1 };
/** تنظیمات آلارم را از ترجیحات کاربر می‌گیرد (همهٔ زمان‌بندی‌های بعدی از آن استفاده می‌کنند). */
export function setAlarmOptions(next: AlarmOptions): void {
  options = { hour: Math.min(23, Math.max(0, Math.round(next.hour))), leadDays: Math.min(30, Math.max(0, Math.round(next.leadDays))) };
}

const isMobile = () => Platform.OS === "android" || Platform.OS === "ios";
export const ALARM_CHANNEL = "khodroyar-alarm-v2";
export const EMERGENCY_CHANNEL = "khodroyar-emergency-v1";

async function ensureChannelAndPermission(): Promise<boolean> {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(ALARM_CHANNEL, {
      name: "آلارم موعدها",
      description: "هشدار پرصدا برای موعد سرویس، بیمه و معاینهٔ فنی",
      importance: Notifications.AndroidImportance.MAX,
      sound: "default",
      vibrationPattern: [0, 500, 250, 500, 250, 800],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      enableLights: true,
      audioAttributes: {
        usage: Notifications.AndroidAudioUsage.ALARM,
        contentType: Notifications.AndroidAudioContentType.SONIFICATION,
      },
    });
  }
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(EMERGENCY_CHANNEL, {
      name: "هشدار اضطراری",
      description: "معاینهٔ فنی، بیمه، تسمهٔ تایم، ترمز و هر موردی که ایمنی را تهدید می‌کند",
      importance: Notifications.AndroidImportance.MAX,
      sound: "default",
      vibrationPattern: [0, 800, 300, 800, 300, 1200],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      enableLights: true,
      lightColor: "#E53935",
      bypassDnd: true,
      audioAttributes: {
        usage: Notifications.AndroidAudioUsage.ALARM,
        contentType: Notifications.AndroidAudioContentType.SONIFICATION,
      },
    });
  }
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) permission = await Notifications.requestPermissionsAsync();
  return permission.granted;
}

function emergencyTitle(lead: number): string {
  if (lead < 0) return "🚨 اضطراری: موعد گذشته است";
  if (lead === 0) return "🚨 اضطراری: موعد امروز است";
  return `🚨 هشدار: ${lead.toLocaleString("fa-IR")} روز تا موعد`;
}

function emergencyBody(title: string, vehicle: string, lead: number): string {
  if (lead < 0) return `«${title}» برای ${vehicle} ${Math.abs(lead).toLocaleString("fa-IR")} روز عقب افتاده است. رانندگی بدون آن می‌تواند خطرناک یا خلاف باشد؛ هرچه زودتر اقدام کنید.`;
  if (lead === 0) return `امروز موعد «${title}» برای ${vehicle} است. همین امروز اقدام کنید.`;
  return `«${title}» برای ${vehicle} نزدیک است. برای جلوگیری از خطر یا جریمه از همین حالا برنامه‌ریزی کنید.`;
}

export async function scheduleDateReminder(
  reminder: VehicleReminder,
  vehicleName: string,
  enabled = true,
): Promise<ScheduledReminder> {
  if (!enabled || !reminder.dueDate || !isMobile()) return { permissionGranted: false };
  const critical = isCriticalReminder(reminder);
  const plans = planAlarmTimes(reminder.dueDate, options, Date.now(), critical);
  if (plans.length === 0) return { permissionGranted: false };
  try {
    if (!(await ensureChannelAndPermission())) return { permissionGranted: false };
    const ids: string[] = [];
    for (const plan of plans) {
      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: critical ? emergencyTitle(plan.lead) : plan.lead === 0 ? "⏰ موعد امروز خودرو" : `⏰ ${plan.lead.toLocaleString("fa-IR")} روز تا موعد`,
          body: critical ? emergencyBody(reminder.title, vehicleName, plan.lead) : plan.lead === 0 ? `موعد «${reminder.title}» برای ${vehicleName} امروز است.` : `«${reminder.title}» برای ${vehicleName} نزدیک است.`,
          data: { reminderId: reminder.id },
          sound: "default",
          priority: Notifications.AndroidNotificationPriority.MAX,
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: plan.date, channelId: critical ? EMERGENCY_CHANNEL : ALARM_CHANNEL },
      });
      ids.push(id);
    }
    // چند شناسه با ویرگول در همان فیلد notificationId ذخیره می‌شود.
    return { notificationId: ids.join(","), permissionGranted: true };
  } catch {
    return { permissionGranted: false };
  }
}

export async function cancelLocalReminder(notificationId?: string): Promise<void> {
  if (!notificationId || !isMobile()) return;
  for (const id of notificationId.split(",").filter(Boolean)) {
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {
      // In-app reminder data remains authoritative if the OS no longer has this schedule.
    }
  }
}

/** هشدار فوری وقتی موعد کیلومتری نزدیک یا رد شده است. */
export async function notifyKmDue(reminder: VehicleReminder, vehicleName: string, overdue: boolean): Promise<boolean> {
  if (!isMobile()) return false;
  try {
    if (!(await ensureChannelAndPermission())) return false;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: isCriticalReminder(reminder) ? (overdue ? "🚨 اضطراری: موعد کیلومتری رسید" : "🚨 هشدار: نزدیک موعد کیلومتری") : overdue ? "⏰ موعد کیلومتری رسید" : "⏰ نزدیک موعد کیلومتری",
        body: `«${reminder.title}» برای ${vehicleName} ${overdue ? "به کیلومتر سررسید رسیده است." : "رو به سررسید است."}${isCriticalReminder(reminder) ? " این مورد به ایمنی مربوط است؛ دیر نکنید." : ""}`,
        data: { reminderId: reminder.id },
        sound: "default",
        priority: Notifications.AndroidNotificationPriority.MAX,
      },
      trigger: Platform.OS === "android" ? { channelId: isCriticalReminder(reminder) ? EMERGENCY_CHANNEL : ALARM_CHANNEL } : null,
    });
    return true;
  } catch {
    return false;
  }
}

const WEEKLY_ID = "khodroyar-weekly-km";
export async function setWeeklyKmNudge(enabled: boolean): Promise<void> {
  if (!isMobile()) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(WEEKLY_ID).catch(() => undefined);
    if (!enabled || !(await ensureChannelAndPermission())) return;
    await Notifications.scheduleNotificationAsync({
      identifier: WEEKLY_ID,
      content: { title: "کیلومتر خودرو را به‌روز کنید", body: "با ثبت کیلومتر جدید، موعد سرویس‌ها دقیق‌تر حساب می‌شود.", sound: "default" },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: 6, hour: 18, minute: 0, channelId: ALARM_CHANNEL },
    });
  } catch {
    // اعلان اختیاری است.
  }
}

/** آلارم آزمایشی ۵ ثانیه بعد. */
export async function testAlarm(): Promise<boolean> {
  if (!isMobile()) return false;
  try {
    if (!(await ensureChannelAndPermission())) return false;
    await Notifications.scheduleNotificationAsync({
      content: { title: "⏰ آلارم آزمایشی خودرویار", body: "اگر این را با صدا و لرزش دیدید، آلارم موعدها درست کار می‌کند.", sound: "default", priority: Notifications.AndroidNotificationPriority.MAX },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 5, channelId: ALARM_CHANNEL },
    });
    return true;
  } catch {
    return false;
  }
}
