import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  BusRouteStatic,
  BusSchedule,
  BusStopOfRoute,
  FavoriteGroup,
  SearchHistoryEntry,
  TdxCityScope,
} from '../types/tdx';

interface BusTrackerDB extends DBSchema {
  cityRoutes: {
    key: TdxCityScope;
    value: {
      city: TdxCityScope;
      routes: BusRouteStatic[];
      updatedAt: number;
    };
  };
  stopOfRoute: {
    key: string; // `${city}:${routeUID}`
    value: {
      key: string;
      directions: BusStopOfRoute[];
      updatedAt: number;
    };
  };
  schedules: {
    key: string; // `${city}:${routeUID}`
    value: {
      key: string;
      schedules: BusSchedule[];
      updatedAt: number;
    };
  };
  meta: {
    key: string;
    value: unknown;
  };
}

const DB_NAME = 'bus-tracker-db';
const DB_VERSION = 1;
const GROUPS_KEY = 'favoriteGroups';
const HISTORY_KEY = 'searchHistory';

const DEFAULT_GROUPS: FavoriteGroup[] = [
  { id: 'fav', name: '最愛', items: [] },
  { id: 'work', name: '上班', items: [] },
  { id: 'home', name: '下班', items: [] },
];

let dbPromise: Promise<IDBPDatabase<BusTrackerDB>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<BusTrackerDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('cityRoutes')) {
          db.createObjectStore('cityRoutes', { keyPath: 'city' });
        }
        if (!db.objectStoreNames.contains('stopOfRoute')) {
          db.createObjectStore('stopOfRoute', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('schedules')) {
          db.createObjectStore('schedules', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta');
        }
      },
    });
  }
  return dbPromise;
}

export async function getCachedCityRoutes(city: TdxCityScope) {
  const db = await getDb();
  return db.get('cityRoutes', city);
}

export async function saveCityRoutes(city: TdxCityScope, routes: BusRouteStatic[]) {
  const db = await getDb();
  await db.put('cityRoutes', { city, routes, updatedAt: Date.now() });
}

export async function getCachedStopOfRoute(city: TdxCityScope, routeUID: string) {
  const db = await getDb();
  return db.get('stopOfRoute', `${city}:${routeUID}`);
}

export async function saveStopOfRoute(
  city: TdxCityScope,
  routeUID: string,
  directions: BusStopOfRoute[]
) {
  const db = await getDb();
  await db.put('stopOfRoute', {
    key: `${city}:${routeUID}`,
    directions,
    updatedAt: Date.now(),
  });
}

export async function getCachedSchedules(city: TdxCityScope, routeUID: string) {
  const db = await getDb();
  return db.get('schedules', `${city}:${routeUID}`);
}

export async function saveSchedules(
  city: TdxCityScope,
  routeUID: string,
  schedules: BusSchedule[]
) {
  const db = await getDb();
  await db.put('schedules', {
    key: `${city}:${routeUID}`,
    schedules,
    updatedAt: Date.now(),
  });
}

export async function getFavoriteGroups(): Promise<FavoriteGroup[]> {
  const db = await getDb();
  const stored = (await db.get('meta', GROUPS_KEY)) as FavoriteGroup[] | undefined;
  if (!stored || stored.length === 0) {
    await db.put('meta', DEFAULT_GROUPS, GROUPS_KEY);
    return DEFAULT_GROUPS;
  }
  return stored;
}

export async function saveFavoriteGroups(groups: FavoriteGroup[]): Promise<void> {
  const db = await getDb();
  await db.put('meta', groups, GROUPS_KEY);
}

export async function getSearchHistory(): Promise<SearchHistoryEntry[]> {
  const db = await getDb();
  return ((await db.get('meta', HISTORY_KEY)) as SearchHistoryEntry[] | undefined) ?? [];
}

export async function addSearchHistory(entry: Omit<SearchHistoryEntry, 'searchedAt'>) {
  const db = await getDb();
  const current = await getSearchHistory();
  const filtered = current.filter(
    (item) => !(item.city === entry.city && item.routeUID === entry.routeUID)
  );
  const next: SearchHistoryEntry[] = [
    { ...entry, searchedAt: Date.now() },
    ...filtered,
  ].slice(0, 15);
  await db.put('meta', next, HISTORY_KEY);
  return next;
}

export async function clearSearchHistory() {
  const db = await getDb();
  await db.put('meta', [], HISTORY_KEY);
}
