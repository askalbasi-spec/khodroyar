import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import type { VehicleReminder } from "./types";

export interface ScheduledReminder {
  notificationId?: string;
  permissionGranted: boolean;
}

export async function scheduleDateReminder(
  reminder: VehicleReminder,
  vehicleName: string,
  enabled = true,
): Promise<ScheduledReminder> {
  if (!enabled || !reminder.dueDate || (Platform.OS !== "android" && Platform.OS !== "ios")) {
    return { permissionGranted: false };
  }

  const date = new Date(`${reminder.dueDate}T09:00:00`);
  if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
    return { permissionGranted: false };
  }

  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "یادآورهای خودرویار",
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) permission = await Notifications.requestPermissionsAsync();
    if (!permission.granted) return { permissionGranted: false };

    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title: "یادآور خودرویار",
        body: `موعد «${reminder.title}» برای ${vehicleName} رسیده است.`,
        data: { reminderId: reminder.id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date,
      },
    });
    return { notificationId, permissionGranted: true };
  } catch {
    return { permissionGranted: false };
  }
}

export async function cancelLocalReminder(notificationId?: string): Promise<void> {
  if (!notificationId || (Platform.OS !== "android" && Platform.OS !== "ios")) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {
    // In-app reminder data remains authoritative if the OS no longer has this schedule.
  }
}
