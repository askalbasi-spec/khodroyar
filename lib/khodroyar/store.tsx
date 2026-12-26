import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import { trpc } from "@/lib/trpc";
import { SAMPLE_DATA } from "./seed";
import { migrateLocalGarageData } from "./types";
import type { EventInput, VehicleEvent, EntryInput, GaragePreferences, LocalGarageData, ReminderInput, Vehicle, VehicleDocument, VehicleDocumentInput, VehicleEntry, VehicleInput, VehicleReminder } from "./types";
import { mergeGarageData, toCloudSnapshot } from "./sync";

const STORAGE_KEY = "khodroyar.local.v1";
const PREFERENCES_KEY = "khodroyar.preferences.v1";
const CLOUD_LINK_KEY = "khodroyar.family-link.v1";
const DEFAULT_PREFERENCES: GaragePreferences = { notificationsEnabled: true, alarmHour: 9, leadDays: 1, weeklyKmNudge: false };

export type FamilyLink = { id: string; name: string; role: "owner" | "editor" | "viewer"; revision: number };
export type SyncStatus = "local" | "syncing" | "synced" | "offline" | "conflict";

type GarageStore = {
  data: LocalGarageData;
  hydrated: boolean;
  hasSampleData: boolean;
  preferences: GaragePreferences;
  familyLink: FamilyLink | null;
  syncStatus: SyncStatus;
  /** اگر ذخیره‌سازی روی دستگاه شکست بخورد true می‌شود تا کاربر بی‌خبر داده از دست ندهد. */
  storageError: boolean;
  dismissStorageError: () => void;
  addVehicle: (input: VehicleInput) => string;
  updateVehicle: (id: string, input: VehicleInput) => void;
  deleteVehicle: (id: string) => void;
  addEntry: (input: EntryInput) => string;
  updateEntry: (id: string, input: EntryInput) => void;
  deleteEntry: (id: string) => void;
  addReminder: (input: ReminderInput) => void;
  updateReminder: (id: string, patch: Partial<VehicleReminder>) => void;
  deleteReminder: (id: string) => void;
  addDocument: (input: VehicleDocumentInput) => string;
  updateDocument: (id: string, patch: Partial<VehicleDocument>) => void;
  deleteDocument: (id: string) => void;
  addEvent: (input: EventInput) => string;
  updateEvent: (id: string, patch: Partial<VehicleEvent>) => void;
  deleteEvent: (id: string) => void;
  replaceData: (data: unknown) => boolean;
  setNotificationsEnabled: (enabled: boolean) => void;
  updatePreferences: (patch: Partial<GaragePreferences>) => void;
  connectFamily: (link: FamilyLink, remoteData: unknown) => Promise<boolean>;
  disconnectFamily: () => Promise<void>;
  syncNow: () => Promise<void>;
  clearSampleData: () => void;
};

const GarageStoreContext = createContext<GarageStore | null>(null);

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function itemMap<T extends { id: string }>(items: T[]): Map<string, T> {
  return new Map(items.map((item) => [item.id, item]));
}

function comparable(value: Record<string, unknown>): string {
  const { updatedAt: _updatedAt, ...rest } = value;
  return JSON.stringify(rest);
}

function trackMutations(previous: LocalGarageData, next: LocalGarageData): LocalGarageData {
  const now = new Date().toISOString();
  const tombstones = { ...previous.tombstones, ...next.tombstones };
  const track = <T extends { id: string; updatedAt?: string }>(kind: string, oldItems: T[], newItems: T[]): T[] => {
    const oldById = itemMap(oldItems);
    const nextIds = new Set(newItems.map((item) => item.id));
    oldItems.forEach((item) => {
      if (!nextIds.has(item.id)) tombstones[`${kind}:${item.id}`] = now;
    });
    return newItems.map((item) => {
      const old = oldById.get(item.id);
      const changed = !old || comparable(old as Record<string, unknown>) !== comparable(item as Record<string, unknown>);
      if (changed) {
        delete tombstones[`${kind}:${item.id}`];
        return { ...item, updatedAt: now };
      }
      return { ...item, updatedAt: item.updatedAt ?? old.updatedAt };
    });
  };
  return {
    ...next,
    schemaVersion: 3,
    vehicles: track("vehicle", previous.vehicles, next.vehicles),
    entries: track("entry", previous.entries, next.entries),
    reminders: track("reminder", previous.reminders, next.reminders),
    documents: track("document", previous.documents, next.documents),
    tombstones,
  };
}

export function KhodroyarProvider({ children }: { children: React.ReactNode }) {
  const utils = trpc.useUtils();
  const [data, setData] = useState<LocalGarageData>(SAMPLE_DATA);
  const [hydrated, setHydrated] = useState(false);
  const [preferences, setPreferences] = useState<GaragePreferences>(DEFAULT_PREFERENCES);
  const [familyLink, setFamilyLink] = useState<FamilyLink | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("local");
  const [storageError, setStorageError] = useState(false);
  const dataRef = useRef(data);
  const familyLinkRef = useRef<FamilyLink | null>(null);
  const writeQueue = useRef<Promise<void>>(Promise.resolve());
  const syncQueue = useRef<Promise<void>>(Promise.resolve());
  const dirtyDuringHydration = useRef(false);
  const readyForSync = useRef(false);

  const persistData = useCallback((next: LocalGarageData) => {
    dataRef.current = next;
    setData(next);
    writeQueue.current = writeQueue.current.then(() => AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).then(() => setStorageError(false))).catch(() => setStorageError(true));
  }, []);

  const persistLink = useCallback(async (link: FamilyLink | null) => {
    familyLinkRef.current = link;
    setFamilyLink(link);
    if (link) await AsyncStorage.setItem(CLOUD_LINK_KEY, JSON.stringify(link));
    else await AsyncStorage.removeItem(CLOUD_LINK_KEY);
  }, []);

  const pushLatest = useCallback(async () => {
    const link = familyLinkRef.current;
    if (!link || link.role === "viewer") return;
    setSyncStatus("syncing");
    try {
      let local = dataRef.current;
      let result = await utils.client.family.push.mutate({
        garageId: link.id,
        expectedRevision: link.revision,
        data: toCloudSnapshot(local),
      });
      if (!result.ok) {
        const merged = mergeGarageData(local, result.data);
        if (!merged) {
          setSyncStatus("conflict");
          return;
        }
        local = merged;
        persistData(local);
        const retry = await utils.client.family.push.mutate({
          garageId: link.id,
          expectedRevision: result.revision,
          data: toCloudSnapshot(local),
        });
        if (!retry.ok) {
          await persistLink({ ...link, revision: retry.revision });
          setSyncStatus("conflict");
          return;
        }
        await persistLink({ ...link, revision: retry.revision });
      } else {
        await persistLink({ ...link, revision: result.revision });
      }
      setSyncStatus("synced");
    } catch {
      setSyncStatus("offline");
    }
  }, [persistData, persistLink, utils]);

  const schedulePush = useCallback(() => {
    if (!readyForSync.current || !familyLinkRef.current || familyLinkRef.current.role === "viewer") return;
    syncQueue.current = syncQueue.current.then(pushLatest).catch(() => setSyncStatus("offline"));
  }, [pushLatest]);

  const syncNow = useCallback(async () => {
    if (!readyForSync.current || !familyLinkRef.current) return;
    const link = familyLinkRef.current;
    syncQueue.current = syncQueue.current.then(async () => {
      setSyncStatus("syncing");
      try {
        const remote = await utils.client.family.pull.query({ garageId: link.id });
        const merged = mergeGarageData(dataRef.current, remote.data);
        if (!merged) {
          setSyncStatus("conflict");
          return;
        }
        const mergedCloud = JSON.stringify(toCloudSnapshot(merged));
        const remoteCloud = JSON.stringify(toCloudSnapshot(migrateLocalGarageData(remote.data)!));
        persistData(merged);
        await persistLink({ ...link, name: remote.name, role: remote.role, revision: remote.revision });
        if (mergedCloud !== remoteCloud && remote.role !== "viewer") await pushLatest();
        else setSyncStatus("synced");
      } catch {
        setSyncStatus("offline");
      }
    }).catch(() => setSyncStatus("offline"));
    await syncQueue.current;
  }, [persistData, persistLink, pushLatest, utils]);

  useEffect(() => {
    let active = true;
    Promise.all([
      AsyncStorage.getItem(STORAGE_KEY),
      AsyncStorage.getItem(PREFERENCES_KEY),
      AsyncStorage.getItem(CLOUD_LINK_KEY),
    ]).then(([raw, preferencesRaw, linkRaw]) => {
      if (!active) return;
      if (preferencesRaw) {
        try {
          const parsed = JSON.parse(preferencesRaw) as Partial<GaragePreferences>;
          setPreferences({
            notificationsEnabled: typeof parsed.notificationsEnabled === "boolean" ? parsed.notificationsEnabled : DEFAULT_PREFERENCES.notificationsEnabled,
            alarmHour: Number.isInteger(parsed.alarmHour) && (parsed.alarmHour as number) >= 0 && (parsed.alarmHour as number) <= 23 ? (parsed.alarmHour as number) : DEFAULT_PREFERENCES.alarmHour,
            leadDays: Number.isInteger(parsed.leadDays) && (parsed.leadDays as number) >= 0 && (parsed.leadDays as number) <= 30 ? (parsed.leadDays as number) : DEFAULT_PREFERENCES.leadDays,
            weeklyKmNudge: typeof parsed.weeklyKmNudge === "boolean" ? parsed.weeklyKmNudge : DEFAULT_PREFERENCES.weeklyKmNudge,
          });
        } catch { /* Keep safe defaults. */ }
      }
      let stored: LocalGarageData | null = null;
      if (raw) {
        try { stored = migrateLocalGarageData(JSON.parse(raw)); } catch { stored = null; }
      }
      const next = stored ? (dirtyDuringHydration.current ? trackMutations(stored, dataRef.current) : stored) : dataRef.current;
      persistData(next);
      if (linkRaw) {
        try {
          const parsed = JSON.parse(linkRaw) as FamilyLink;
          if (parsed.id && Number.isInteger(parsed.revision) && parsed.revision > 0) {
            familyLinkRef.current = parsed;
            setFamilyLink(parsed);
            setSyncStatus("syncing");
          }
        } catch { /* A bad link leaves the local garage untouched. */ }
      }
      readyForSync.current = true;
    }).catch(() => {
      readyForSync.current = true;
    }).finally(() => {
      if (active) setHydrated(true);
    });
    return () => { active = false; };
  }, [persistData]);

  useEffect(() => {
    if (hydrated && familyLink) void syncNow();
  }, [hydrated, familyLink?.id, syncNow]);

  const commit = useCallback((update: (current: LocalGarageData) => LocalGarageData) => {
    const current = dataRef.current;
    const next = trackMutations(current, update(current));
    dataRef.current = next;
    setData(next);
    if (!hydrated) dirtyDuringHydration.current = true;
    writeQueue.current = writeQueue.current.then(() => AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).then(() => setStorageError(false))).catch(() => setStorageError(true));
    schedulePush();
  }, [hydrated, schedulePush]);

  const addVehicle = useCallback((input: VehicleInput) => {
    const id = makeId("car");
    commit((current) => ({ ...current, vehicles: [{ ...input, id, createdAt: new Date().toISOString() }, ...current.vehicles] }));
    return id;
  }, [commit]);
  const updateVehicle = useCallback((id: string, input: VehicleInput) => {
    commit((current) => ({ ...current, vehicles: current.vehicles.map((vehicle) => vehicle.id === id ? { ...vehicle, ...input, sample: false } : vehicle) }));
  }, [commit]);
  const deleteVehicle = useCallback((id: string) => {
    commit((current) => ({ ...current, vehicles: current.vehicles.filter((vehicle) => vehicle.id !== id), entries: current.entries.filter((entry) => entry.vehicleId !== id), reminders: current.reminders.filter((reminder) => reminder.vehicleId !== id), documents: current.documents.filter((document) => document.vehicleId !== id), events: (current.events ?? []).filter((event) => event.vehicleId !== id) }));
  }, [commit]);
  const addEntry = useCallback((input: EntryInput) => {
    const id = makeId("entry");
    commit((current) => ({ ...current, vehicles: current.vehicles.map((vehicle) => vehicle.id === input.vehicleId && input.odometer > vehicle.currentKm ? { ...vehicle, currentKm: input.odometer } : vehicle), entries: [{ ...input, id }, ...current.entries] }));
    return id;
  }, [commit]);
  const updateEntry = useCallback((id: string, input: EntryInput) => {
    commit((current) => ({
      ...current,
      vehicles: current.vehicles.map((vehicle) => vehicle.id === input.vehicleId && input.odometer > vehicle.currentKm ? { ...vehicle, currentKm: input.odometer } : vehicle),
      entries: current.entries.map((entry) => entry.id === id ? { ...entry, ...input, id, sample: false, updatedAt: new Date().toISOString() } : entry),
    }));
  }, [commit]);
  const deleteEntry = useCallback((id: string) => commit((current) => ({ ...current, entries: current.entries.filter((entry) => entry.id !== id) })), [commit]);
  const addEvent = useCallback((input: EventInput) => {
    const id = makeId("event");
    commit((current) => ({ ...current, events: [{ plans: [], ...input, id, createdAt: new Date().toISOString() }, ...(current.events ?? [])] }));
    return id;
  }, [commit]);
  const updateEvent = useCallback((id: string, patch: Partial<VehicleEvent>) => commit((current) => ({ ...current, events: (current.events ?? []).map((event) => event.id === id ? { ...event, ...patch } : event) })), [commit]);
  const deleteEvent = useCallback((id: string) => commit((current) => ({ ...current, events: (current.events ?? []).filter((event) => event.id !== id) })), [commit]);
  const addReminder = useCallback((input: ReminderInput) => commit((current) => ({ ...current, reminders: [{ ...input, done: false }, ...current.reminders] })), [commit]);
  const updateReminder = useCallback((id: string, patch: Partial<VehicleReminder>) => commit((current) => ({ ...current, reminders: current.reminders.map((reminder) => reminder.id === id ? { ...reminder, ...patch } : reminder) })), [commit]);
  const deleteReminder = useCallback((id: string) => commit((current) => ({ ...current, reminders: current.reminders.filter((reminder) => reminder.id !== id) })), [commit]);
  const addDocument = useCallback((input: VehicleDocumentInput) => {
    const id = makeId("doc");
    commit((current) => ({ ...current, documents: [{ ...input, id, createdAt: new Date().toISOString() }, ...current.documents] }));
    return id;
  }, [commit]);
  const updateDocument = useCallback((id: string, patch: Partial<VehicleDocument>) => commit((current) => ({ ...current, documents: current.documents.map((document) => document.id === id ? { ...document, ...patch } : document) })), [commit]);
  const deleteDocument = useCallback((id: string) => commit((current) => ({ ...current, documents: current.documents.filter((document) => document.id !== id), reminders: current.reminders.filter((reminder) => reminder.documentId !== id) })), [commit]);

  const replaceData = useCallback((value: unknown) => {
    const next = migrateLocalGarageData(value);
    if (!next) return false;
    dirtyDuringHydration.current = false;
    persistData(next);
    schedulePush();
    return true;
  }, [persistData, schedulePush]);

  const updatePreferences = useCallback((patch: Partial<GaragePreferences>) => {
    setPreferences((current) => {
      const next = { ...current, ...patch };
      writeQueue.current = writeQueue.current.then(() => AsyncStorage.setItem(PREFERENCES_KEY, JSON.stringify(next))).catch(() => undefined);
      return next;
    });
  }, []);
  const setNotificationsEnabled = useCallback((enabled: boolean) => updatePreferences({ notificationsEnabled: enabled }), [updatePreferences]);

  const connectFamily = useCallback(async (link: FamilyLink, remoteData: unknown) => {
    const remote = migrateLocalGarageData(remoteData);
    if (!remote) return false;
    const merged = mergeGarageData(dataRef.current, remote);
    if (!merged) return false;
    persistData(merged);
    await persistLink(link);
    readyForSync.current = true;
    setSyncStatus("synced");
    if (link.role !== "viewer" && JSON.stringify(toCloudSnapshot(merged)) !== JSON.stringify(toCloudSnapshot(remote))) schedulePush();
    return true;
  }, [persistData, persistLink, schedulePush]);

  const disconnectFamily = useCallback(async () => {
    await persistLink(null);
    setSyncStatus("local");
  }, [persistLink]);

  const dismissStorageError = useCallback(() => setStorageError(false), []);

  const clearSampleData = useCallback(() => {
    commit((current) => {
      const sampleVehicles = new Set(current.vehicles.filter((item) => item.sample).map((item) => item.id));
      return {
        ...current,
        vehicles: current.vehicles.filter((item) => !item.sample),
        entries: current.entries.filter((item) => !item.sample && !sampleVehicles.has(item.vehicleId)),
        reminders: current.reminders.filter((item) => !item.sample && !sampleVehicles.has(item.vehicleId)),
        documents: current.documents.filter((item) => !item.sample && !sampleVehicles.has(item.vehicleId)),
      };
    });
  }, [commit]);

  const hasSampleData = data.vehicles.some((item) => item.sample) || data.entries.some((item) => item.sample) || data.reminders.some((item) => item.sample) || data.documents.some((item) => item.sample);
  const value = useMemo<GarageStore>(() => ({ data, hydrated, hasSampleData, preferences, familyLink, syncStatus, storageError, dismissStorageError, addVehicle, updateVehicle, deleteVehicle, addEntry, updateEntry, deleteEntry, addReminder, updateReminder, deleteReminder, addDocument, updateDocument, deleteDocument, addEvent, updateEvent, deleteEvent, replaceData, setNotificationsEnabled, updatePreferences, connectFamily, disconnectFamily, syncNow, clearSampleData }), [data, hydrated, hasSampleData, preferences, familyLink, syncStatus, storageError, dismissStorageError, addVehicle, updateVehicle, deleteVehicle, addEntry, updateEntry, deleteEntry, addReminder, updateReminder, deleteReminder, addDocument, updateDocument, deleteDocument, addEvent, updateEvent, deleteEvent, replaceData, setNotificationsEnabled, updatePreferences, connectFamily, disconnectFamily, syncNow, clearSampleData]);
  return <GarageStoreContext.Provider value={value}>{children}</GarageStoreContext.Provider>;
}

export function useGarageStore(): GarageStore {
  const store = useContext(GarageStoreContext);
  if (!store) throw new Error("useGarageStore must be used inside KhodroyarProvider");
  return store;
}
