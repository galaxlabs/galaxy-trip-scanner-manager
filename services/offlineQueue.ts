import type { Trip, VehicleInspectionLog } from "../types";

const DB_NAME = "celtech-tms-offline";
const DB_VERSION = 1;
const STORE_QUEUE = "queue";
const STORE_MODELS = "models";
const LOCAL_PREFIX = "LOCAL-TRIP-";
const LOCAL_INSPECTION_PREFIX = "LOCAL-INSPECTION-";

export type OfflineQueueItem = {
  id: string;
  type: "trip-save" | "inspection-save";
  doc: Trip | VehicleInspectionLog;
  attempts: number;
  created_at: string;
  updated_at: string;
  last_error?: string;
};

type CachedModelItem = {
  key: string;
  doctype: string;
  name?: string;
  data: any;
  updated_at: string;
};

type SaveDocFn = (doctype: "Trip" | "Vehicle Inspection Log", doc: any) => Promise<any>;

function hasIndexedDb() {
  return typeof window !== "undefined" && "indexedDB" in window;
}

function emitQueueChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("offline-queue-changed"));
  }
}

function openDb(): Promise<IDBDatabase> {
  if (!hasIndexedDb()) return Promise.reject(new Error("IndexedDB is not available"));

  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        const store = db.createObjectStore(STORE_QUEUE, { keyPath: "id" });
        store.createIndex("type", "type", { unique: false });
        store.createIndex("updated_at", "updated_at", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_MODELS)) {
        const store = db.createObjectStore(STORE_MODELS, { keyPath: "key" });
        store.createIndex("doctype", "doctype", { unique: false });
        store.createIndex("updated_at", "updated_at", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Failed to open offline queue"));
  });
}

async function withStore<T>(storeName: string, mode: IDBTransactionMode, callback: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const request = callback(store);
    let result: T | undefined;
    if (request) {
      request.onsuccess = () => { result = request.result; };
      request.onerror = () => reject(request.error || new Error("Offline queue request failed"));
    }
    tx.oncomplete = () => {
      db.close();
      resolve(result);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error("Offline queue transaction failed"));
    };
  });
}

function stableStringify(value: any): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
}

function listKey(doctype: string, params: any) {
  return `list:${doctype}:${stableStringify(params || {})}`;
}

function snapshotKey(doctype: string) {
  return `snapshot:${doctype}`;
}

function docKey(doctype: string, name: string) {
  return `doc:${doctype}:${name}`;
}

function localTripId(existing?: string) {
  // Keep a real server name so a queued save updates that trip instead of creating a copy.
  if (existing) return existing;
  return `${LOCAL_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeQueuedTrip(trip: Trip): Trip {
  return {
    ...trip,
    name: localTripId(trip.name),
    trip_status: trip.trip_status || "Scheduled",
    passengers: trip.passengers || [],
  };
}

function prepareTripForSync(doc: Trip): Trip {
  const clean: Trip = { ...doc };
  if (clean.name?.startsWith(LOCAL_PREFIX)) delete clean.name;
  return clean;
}

export function isOfflineSaveCandidate(error: unknown) {
  const message = String((error as any)?.message || error || "").toLowerCase();
  return (
    !navigator.onLine ||
    message.includes("failed to fetch") ||
    message.includes("network") ||
    message.includes("timed out") ||
    message.includes("proxy crashed") ||
    message.includes("http 500") ||
    message.includes("http 502") ||
    message.includes("http 503") ||
    message.includes("http 504")
  );
}

export async function queueTripSave(trip: Trip, error?: unknown): Promise<Trip> {
  const queuedTrip = normalizeQueuedTrip(trip);
  const now = new Date().toISOString();
  const id = queuedTrip.name!;
  const existing = await withStore<OfflineQueueItem>(STORE_QUEUE, "readonly", (store) => store.get(id));
  const item: OfflineQueueItem = {
    id,
    type: "trip-save",
    doc: queuedTrip,
    attempts: existing?.attempts || 0,
    created_at: existing?.created_at || now,
    updated_at: now,
    last_error: error ? String((error as any)?.message || error).slice(0, 500) : existing?.last_error,
  };

  await withStore(STORE_QUEUE, "readwrite", (store) => store.put(item));
  await cacheDoc("Trip", queuedTrip.name!, queuedTrip);
  emitQueueChanged();
  return queuedTrip;
}

export async function getOfflineQueueItems(): Promise<OfflineQueueItem[]> {
  const items = await withStore<OfflineQueueItem[]>(STORE_QUEUE, "readonly", (store) => store.getAll());
  return (items || []).sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export async function getQueuedTrips(): Promise<Trip[]> {
  return (await getOfflineQueueItems()).filter((item) => item.type === "trip-save").map((item) => item.doc as Trip);
}

export async function getQueuedInspections(): Promise<VehicleInspectionLog[]> {
  return (await getOfflineQueueItems()).filter((item) => item.type === "inspection-save").map((item) => item.doc as VehicleInspectionLog);
}

export async function queueInspectionSave(inspection: VehicleInspectionLog, error?: unknown): Promise<VehicleInspectionLog> {
  const now = new Date().toISOString();
  const id = inspection.name || `${LOCAL_INSPECTION_PREFIX}${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const doc = { ...inspection, name: id };
  const existing = await withStore<OfflineQueueItem>(STORE_QUEUE, "readonly", (store) => store.get(id));
  const item: OfflineQueueItem = {
    id,
    type: "inspection-save",
    doc,
    attempts: existing?.attempts || 0,
    created_at: existing?.created_at || now,
    updated_at: now,
    last_error: error ? String((error as any)?.message || error).slice(0, 500) : existing?.last_error,
  };

  await withStore(STORE_QUEUE, "readwrite", (store) => store.put(item));
  await cacheDoc("Vehicle Inspection Log", id, doc);
  emitQueueChanged();
  return doc;
}

export async function getOfflineQueueCount() {
  const count = await withStore<number>(STORE_QUEUE, "readonly", (store) => store.count());
  return count || 0;
}

export async function removeOfflineQueueItem(id: string) {
  await withStore(STORE_QUEUE, "readwrite", (store) => store.delete(id));
  emitQueueChanged();
}

async function updateQueueError(item: OfflineQueueItem, error: unknown) {
  await withStore(STORE_QUEUE, "readwrite", (store) => store.put({
    ...item,
    attempts: item.attempts + 1,
    updated_at: new Date().toISOString(),
    last_error: String((error as any)?.message || error).slice(0, 500),
  }));
  emitQueueChanged();
}

export async function cacheList(doctype: string, params: any, rows: any[]) {
  const data = rows || [];
  const updatedAt = new Date().toISOString();
  const item: CachedModelItem = {
    key: listKey(doctype, params),
    doctype,
    data,
    updated_at: updatedAt,
  };
  await withStore(STORE_MODELS, "readwrite", (store) => store.put(item));
  await withStore(STORE_MODELS, "readwrite", (store) => store.put({
    key: snapshotKey(doctype),
    doctype,
    data,
    updated_at: updatedAt,
  }));
  await Promise.all(
    data
      .filter((row: any) => row?.name)
      .map((row: any) => cacheDoc(doctype, row.name, row))
  );
}

export async function getCachedList(doctype: string, params: any) {
  const item = await withStore<CachedModelItem>(STORE_MODELS, "readonly", (store) => store.get(listKey(doctype, params)));
  if (item?.data) return item.data;
  const snapshot = await withStore<CachedModelItem>(STORE_MODELS, "readonly", (store) => store.get(snapshotKey(doctype)));
  return snapshot?.data || [];
}

export async function cacheDoc(doctype: string, name: string, doc: any) {
  if (!doctype || !name || !doc) return;
  const item: CachedModelItem = {
    key: docKey(doctype, name),
    doctype,
    name,
    data: doc,
    updated_at: new Date().toISOString(),
  };
  await withStore(STORE_MODELS, "readwrite", (store) => store.put(item));
}

export async function getCachedDoc(doctype: string, name: string) {
  const item = await withStore<CachedModelItem>(STORE_MODELS, "readonly", (store) => store.get(docKey(doctype, name)));
  return item?.data || null;
}

export async function cacheCurrentUser(user: any) {
  await cacheDoc("User Session", "current", user);
}

export async function getCachedCurrentUser() {
  return getCachedDoc("User Session", "current");
}

export function isLocalTripName(name?: string | null) {
  return Boolean(name && name.startsWith(LOCAL_PREFIX));
}

// A trip saved offline gets a temporary LOCAL-TRIP-* name. Once it reaches the server it gets
// its real name. Remember the pair, and tell any open screen so it stops using the temporary name.
export async function rememberSyncedTrip(localName: string, serverName: string) {
  await cacheDoc("Local Trip Map", localName, { name: serverName });
  window.dispatchEvent(new CustomEvent("offline-trip-synced", { detail: { localName, serverName } }));
}

export async function getSyncedTripName(localName: string): Promise<string | null> {
  const mapped = await getCachedDoc("Local Trip Map", localName).catch(() => null);
  return mapped?.name || null;
}

export async function syncOfflineQueue(saveDoc: SaveDocFn) {
  const items = await getOfflineQueueItems();
  const result = { attempted: 0, synced: 0, failed: 0, errors: [] as string[] };

  for (const item of items) {
    result.attempted += 1;
    try {
      if (item.type === "trip-save") {
        const saved = await saveDoc("Trip", prepareTripForSync(item.doc as Trip));
        if (saved?.name && item.id.startsWith(LOCAL_PREFIX)) {
          await rememberSyncedTrip(item.id, saved.name);
        }
      } else {
        const inspection = { ...(item.doc as VehicleInspectionLog) };
        if (inspection.name?.startsWith(LOCAL_INSPECTION_PREFIX)) delete inspection.name;
        await saveDoc("Vehicle Inspection Log", inspection);
      }
      await removeOfflineQueueItem(item.id);
      result.synced += 1;
    } catch (error) {
      result.failed += 1;
      result.errors.push(String((error as any)?.message || error).slice(0, 180));
      await updateQueueError(item, error);
      if (isOfflineSaveCandidate(error)) break;
    }
  }

  return result;
}
