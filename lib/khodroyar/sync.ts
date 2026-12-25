import { migrateLocalGarageData } from "./types";
import type { LocalGarageData } from "./types";

function timestamp(value: { updatedAt?: string; createdAt?: string }): number {
  const parsed = Date.parse(value.updatedAt ?? value.createdAt ?? "");
  return Number.isFinite(parsed) ? parsed : 0;
}

function mergeItems<T extends { id: string; updatedAt?: string; createdAt?: string; sample?: boolean }>(
  local: T[],
  remote: T[],
  kind: string,
  tombstones: Record<string, string>,
): T[] {
  const byId = new Map<string, T>();
  [...local.filter((item) => !item.sample), ...remote.filter((item) => !item.sample)].forEach((item) => {
    const existing = byId.get(item.id);
    const chosen = !existing || timestamp(item) >= timestamp(existing) ? item : existing;
    const chosenWithUri = chosen as T & { localUri?: string };
    const alternateWithUri = (chosen === item ? existing : item) as (T & { localUri?: string }) | undefined;
    if (kind === "document" && !chosenWithUri.localUri && alternateWithUri?.localUri) {
      byId.set(item.id, { ...chosen, localUri: alternateWithUri.localUri } as T);
    } else {
      byId.set(item.id, chosen);
    }
  });
  return [...byId.values()].filter((item) => {
    const deletedAt = Date.parse(tombstones[`${kind}:${item.id}`] ?? "");
    return !Number.isFinite(deletedAt) || deletedAt < timestamp(item);
  });
}

export type CloudSnapshot = {
  schemaVersion: number;
  vehicles: Record<string, unknown>[];
  entries: Record<string, unknown>[];
  reminders: Record<string, unknown>[];
  documents: Record<string, unknown>[];
  tombstones: Record<string, string>;
};

export function toCloudSnapshot(value: LocalGarageData): CloudSnapshot {
  const data = migrateLocalGarageData(value);
  if (!data) throw new Error("دادهٔ خودرویار برای همگام‌سازی معتبر نیست.");
  return {
    schemaVersion: 3,
    vehicles: data.vehicles.filter((item) => !item.sample).map((item) => ({ ...item })),
    entries: data.entries.filter((item) => !item.sample).map((item) => ({ ...item })),
    reminders: data.reminders.filter((item) => !item.sample).map((item) => ({ ...item })),
    // Only metadata is shared in this release; local file paths never leave the device.
    documents: data.documents.filter((item) => !item.sample).map(({ localUri: _localUri, ...item }) => ({ ...item, localUri: "" })),
    tombstones: data.tombstones ?? {},
  };
}

export function mergeGarageData(localValue: unknown, remoteValue: unknown): LocalGarageData | null {
  const local = migrateLocalGarageData(localValue);
  const remote = migrateLocalGarageData(remoteValue);
  if (!local || !remote) return null;
  const tombstones = { ...local.tombstones };
  Object.entries(remote.tombstones).forEach(([key, value]) => {
    if (!tombstones[key] || Date.parse(value) > Date.parse(tombstones[key])) tombstones[key] = value;
  });
  const vehicles = mergeItems(local.vehicles, remote.vehicles, "vehicle", tombstones);
  const validVehicleIds = new Set(vehicles.map((item) => item.id));
  const entries = mergeItems(local.entries, remote.entries, "entry", tombstones).filter((item) => validVehicleIds.has(item.vehicleId));
  const reminders = mergeItems(local.reminders, remote.reminders, "reminder", tombstones).filter((item) => validVehicleIds.has(item.vehicleId));
  const documents = mergeItems(local.documents, remote.documents, "document", tombstones).filter((item) => validVehicleIds.has(item.vehicleId));
  return {
    schemaVersion: 3,
    vehicles: [...vehicles, ...local.vehicles.filter((item) => item.sample)],
    entries: [...entries, ...local.entries.filter((item) => item.sample)],
    reminders: [...reminders, ...local.reminders.filter((item) => item.sample)],
    documents: [...documents, ...local.documents.filter((item) => item.sample)],
    // رویدادها فقط محلی‌اند و همگام نمی‌شوند.
    events: (local.events ?? []).filter((event) => validVehicleIds.has(event.vehicleId) || vehicles.length === 0),
    tombstones,
  };
}
