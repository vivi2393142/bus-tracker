import type {
  BusA1Position,
  BusEta,
  BusNearStop,
  BusRouteStatic,
  BusSchedule,
  BusStopOfRoute,
  FavoriteStopItem,
  MaaSRoutePlan,
  NearbyBikeStation,
  NearbyBusStop,
  SearchRegionFilter,
  TdxCityScope,
} from '../types/tdx';
import {
  getCachedCityRoutes,
  getCachedSchedules,
  getCachedStopOfRoute,
  saveCityRoutes,
  saveSchedules,
  saveStopOfRoute,
} from './db';

const STATIC_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 天更新一次靜態路線
export const ACCESS_KEY_STORAGE = 'bus_tracker_access_key';

export function getStoredAccessKey(): string {
  return localStorage.getItem(ACCESS_KEY_STORAGE) ?? '';
}

export function setStoredAccessKey(key: string): void {
  if (key.trim()) {
    localStorage.setItem(ACCESS_KEY_STORAGE, key.trim());
  } else {
    localStorage.removeItem(ACCESS_KEY_STORAGE);
  }
}

export interface AuthStatus {
  authenticated: boolean;
  mode: 'google' | 'passcode' | 'none';
  email?: string | null;
}

export async function fetchAuthStatus(): Promise<AuthStatus> {
  try {
    const res = await fetch('/api/auth/me', { headers: getApiHeaders() });
    if (!res.ok) return { authenticated: true, mode: 'none' };
    return (await res.json()) as AuthStatus;
  } catch {
    return { authenticated: true, mode: 'none' };
  }
}

function getApiHeaders(): HeadersInit {
  const key = getStoredAccessKey();
  return key ? { 'x-app-key': key } : {};
}

function buildScopeSegment(city: TdxCityScope): string {
  return city === 'InterCity' ? 'InterCity' : `City/${city}`;
}

let tdxQueue: Promise<void> = Promise.resolve();
let lastTdxCallMs = 0;
let cooldownUntilMs = 0;
const MIN_REQUEST_GAP_MS = 600;
const LIVE_CACHE_TTL_MS = 15_000;

const liveEtaCache = new Map<string, { etas: BusEta[]; expiresAt: number }>();
const liveNearCache = new Map<string, { nearStops: BusNearStop[]; expiresAt: number }>();

function enqueueTdxRequest<T>(fn: () => Promise<T>): Promise<T> {
  const run = tdxQueue.then(async () => {
    const now = Date.now();
    const waitCooldown = Math.max(0, cooldownUntilMs - now);
    const waitGap = Math.max(0, MIN_REQUEST_GAP_MS - (now - lastTdxCallMs));
    const wait = Math.max(waitCooldown, waitGap);
    if (wait > 0) {
      await new Promise((r) => setTimeout(r, wait));
    }
    lastTdxCallMs = Date.now();
    return fn();
  });
  tdxQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

async function fetchTdxJson<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const qs = new URLSearchParams({ $format: 'JSON', ...params });
  const url = `/api/tdx/${path}?${qs.toString()}`;

  return enqueueTdxRequest(async () => {
    let res = await fetch(url, { headers: getApiHeaders() });

    // 若觸發 TDX 瞬時頻率限制 (429)，等待 2.2 秒後自動重試一次
    if (res.status === 429) {
      await new Promise((r) => setTimeout(r, 2200));
      lastTdxCallMs = Date.now();
      res = await fetch(url, { headers: getApiHeaders() });
      if (res.status === 429) {
        // 啟動 5 秒全域冷卻，避免後續請求繼續連環撞牆
        cooldownUntilMs = Date.now() + 5000;
      }
    }

    if (res.status === 401) {
      window.dispatchEvent(new Event('bus-tracker:unauthorized'));
      throw new Error('需要輸入個人存取密碼');
    }
    if (!res.ok) {
      throw new Error(`TDX API error (${res.status}) on ${path}`);
    }
    return (await res.json()) as T;
  });
}

/**
 * 取得指定縣市／公路客運的靜態路線清單，優先讀取 IndexedDB 快取。
 */
export async function fetchCityRoutes(
  city: TdxCityScope,
  forceRefresh = false
): Promise<BusRouteStatic[]> {
  if (!forceRefresh) {
    const cached = await getCachedCityRoutes(city);
    if (cached && Date.now() - cached.updatedAt < STATIC_TTL_MS) {
      return cached.routes;
    }
  }

  const scope = buildScopeSegment(city);
  const raw = await fetchTdxJson<
    Array<{
      RouteUID: string;
      RouteID: string;
      RouteName: { Zh_tw: string; En?: string };
      DepartureStopNameZh?: string;
      DestinationStopNameZh?: string;
    }>
  >(`basic/v2/Bus/Route/${scope}`, {
    $select: 'RouteUID,RouteID,RouteName,DepartureStopNameZh,DestinationStopNameZh',
  });

  const routes: BusRouteStatic[] = raw.map((r) => {
    const dep = r.DepartureStopNameZh ?? '';
    const dest = r.DestinationStopNameZh ?? '';
    return {
      RouteUID: r.RouteUID,
      RouteID: r.RouteID,
      RouteName: r.RouteName,
      City: city,
      DepartureStopNameZh: dep,
      DestinationStopNameZh: dest,
      isCircular: Boolean(dep && dest && dep === dest),
    };
  });

  await saveCityRoutes(city, routes);
  return routes;
}

export function getCitiesForFilter(filter: SearchRegionFilter): TdxCityScope[] {
  switch (filter) {
    case 'greaterTaipei':
      return ['Taipei', 'NewTaipei'];
    case 'interCity':
      return ['InterCity'];
    case 'taoyuan':
      return ['Taoyuan'];
    case 'taichung':
      return ['Taichung'];
    case 'tainan':
      return ['Tainan'];
    case 'kaohsiung':
      return ['Kaohsiung'];
    case 'keelung':
      return ['Keelung'];
    case 'hsinchu':
      return ['Hsinchu', 'HsinchuCounty'];
    case 'miaoli':
      return ['MiaoliCounty'];
    case 'changhua':
      return ['ChanghuaCounty'];
    case 'nantou':
      return ['NantouCounty'];
    case 'yunlin':
      return ['YunlinCounty'];
    case 'chiayi':
      return ['Chiayi', 'ChiayiCounty'];
    case 'pingtung':
      return ['PingtungCounty'];
    case 'yilan':
      return ['YilanCounty'];
    case 'hualien':
      return ['HualienCounty'];
    case 'taitung':
      return ['TaitungCounty'];
    case 'penghu':
      return ['PenghuCounty'];
    case 'kinmen':
      return ['KinmenCounty'];
    case 'lienchiang':
      return ['LienchiangCounty'];
    default:
      return ['Taipei', 'NewTaipei'];
  }
}

/**
 * 取得單一路線去返程站序（優先讀取 IndexedDB 快取）。
 */
export async function fetchRouteStops(
  city: TdxCityScope,
  routeUID: string,
  routeName: string,
  forceRefresh = false
): Promise<BusStopOfRoute[]> {
  if (!forceRefresh) {
    const cached = await getCachedStopOfRoute(city, routeUID);
    if (cached && Date.now() - cached.updatedAt < STATIC_TTL_MS) {
      return cached.directions;
    }
  }

  const scope = buildScopeSegment(city);
  const path =
    city === 'InterCity'
      ? `basic/v2/Bus/StopOfRoute/${scope}`
      : `basic/v2/Bus/StopOfRoute/${scope}/${encodeURIComponent(routeName)}`;

  const data = await fetchTdxJson<BusStopOfRoute[]>(path, {
    $filter: `RouteUID eq '${routeUID}'`,
  });

  // 若 RouteUID 篩選為空，退回直接用 routeName 結果（部分公路客運子路線 UID 略有差異）
  const result =
    data.length > 0 || city === 'InterCity'
      ? data
      : await fetchTdxJson<BusStopOfRoute[]>(
          `basic/v2/Bus/StopOfRoute/${scope}/${encodeURIComponent(routeName)}`
        );

  if (result.length > 0) {
    await saveStopOfRoute(city, routeUID, result);
  }
  return result;
}

/**
 * 立刻從本地 IndexedDB 讀取已快取的路線站序與起訖點，讓畫面零延遲秒開。
 */
export async function getInstantRouteFromCache(route: BusRouteStatic): Promise<{
  meta: BusRouteStatic;
  directions: BusStopOfRoute[] | null;
}> {
  const [cachedStops, cachedCity] = await Promise.all([
    getCachedStopOfRoute(route.City, route.RouteUID),
    route.DepartureStopNameZh && route.DestinationStopNameZh
      ? Promise.resolve(null)
      : getCachedCityRoutes(route.City),
  ]);

  const foundMeta = cachedCity?.routes.find((r) => r.RouteUID === route.RouteUID);
  return {
    meta: foundMeta ?? route,
    directions: cachedStops?.directions ?? null,
  };
}

/**
 * 依縣市批次查詢整個分群的即時到站時間（同縣市多條路線合併為 1 次 API 請求，大幅降低 429）。
 */
export async function fetchBatchGroupEtas(
  items: FavoriteStopItem[],
  forceRefresh = false
): Promise<{
  etasByItemId: Record<string, BusEta | undefined>;
  rateLimited: boolean;
}> {
  const etasByItemId: Record<string, BusEta | undefined> = {};
  let rateLimited = false;

  // 先依 city 分組
  const byCity = new Map<TdxCityScope, FavoriteStopItem[]>();
  for (const item of items) {
    const list = byCity.get(item.city) ?? [];
    list.push(item);
    byCity.set(item.city, list);
  }

  for (const [city, cityItems] of byCity.entries()) {
    const scope = buildScopeSegment(city);
    const uniqueRoutes = Array.from(new Set(cityItems.map((i) => i.routeUID)));
    const uniqueStops = Array.from(new Set(cityItems.map((i) => i.stopUID)));
    const cacheKey = `batch:${city}:${uniqueRoutes.sort().join(',')}:${uniqueStops.sort().join(',')}`;

    const cached = liveEtaCache.get(cacheKey);
    let etas: BusEta[];
    if (!forceRefresh && cached && Date.now() < cached.expiresAt) {
      etas = cached.etas;
    } else {
      const routeFilter = uniqueRoutes.map((id) => `RouteUID eq '${id}'`).join(' or ');
      const stopFilter = uniqueStops.map((id) => `StopUID eq '${id}'`).join(' or ');
      try {
        etas = await fetchTdxJson<BusEta[]>(
          `basic/v2/Bus/EstimatedTimeOfArrival/${scope}`,
          {
            $filter: `(${routeFilter}) and (${stopFilter})`,
            $select:
              'StopUID,StopName,RouteUID,RouteName,Direction,EstimateTime,StopStatus,NextBusTime,PlateNumb',
          }
        );
        liveEtaCache.set(cacheKey, { etas, expiresAt: Date.now() + LIVE_CACHE_TTL_MS });
      } catch (err) {
        if (err instanceof Error && err.message.includes('429')) {
          rateLimited = true;
        }
        continue;
      }
    }

    for (const item of cityItems) {
      const match = etas.find(
        (e) =>
          e.RouteUID === item.routeUID &&
          e.StopUID === item.stopUID &&
          e.Direction === item.direction
      );
      if (match) {
        etasByItemId[item.id] = match;
      }
    }
  }

  return { etasByItemId, rateLimited };
}

/**
 * 僅查詢單一路線預估到站時間（供首頁收藏使用，減少一半 TDX 呼叫量），含 15 秒本地記憶體快取。
 */
export async function fetchRouteEtaOnly(
  city: TdxCityScope,
  routeUID: string,
  routeName: string,
  forceRefresh = false
): Promise<BusEta[]> {
  const cacheKey = `${city}:${routeUID}`;
  const cached = liveEtaCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() < cached.expiresAt) {
    return cached.etas;
  }

  const scope = buildScopeSegment(city);
  const path =
    city === 'InterCity'
      ? `basic/v2/Bus/EstimatedTimeOfArrival/${scope}`
      : `basic/v2/Bus/EstimatedTimeOfArrival/${scope}/${encodeURIComponent(routeName)}`;

  const etas = await fetchTdxJson<BusEta[]>(path, {
    $filter: `RouteUID eq '${routeUID}'`,
    $select:
      'StopUID,StopName,RouteUID,RouteName,Direction,EstimateTime,StopStatus,NextBusTime,PlateNumb',
  });

  liveEtaCache.set(cacheKey, { etas, expiresAt: Date.now() + LIVE_CACHE_TTL_MS });
  return etas;
}

/**
 * 取得單一路線即時預估到站時間（N1）與進離站車輛（A2），含 15 秒本地記憶體快取。
 */
export async function fetchRouteLiveStatus(
  city: TdxCityScope,
  routeUID: string,
  routeName: string,
  forceRefresh = false
): Promise<{ etas: BusEta[]; nearStops: BusNearStop[] }> {
  const cacheKey = `${city}:${routeUID}`;
  const cachedNear = liveNearCache.get(cacheKey);

  const etas = await fetchRouteEtaOnly(city, routeUID, routeName, forceRefresh);

  if (!forceRefresh && cachedNear && Date.now() < cachedNear.expiresAt) {
    return { etas, nearStops: cachedNear.nearStops };
  }

  const scope = buildScopeSegment(city);
  const path =
    city === 'InterCity'
      ? `basic/v2/Bus/RealTimeNearStop/${scope}`
      : `basic/v2/Bus/RealTimeNearStop/${scope}/${encodeURIComponent(routeName)}`;

  const nearStops = await fetchTdxJson<BusNearStop[]>(path, {
    $filter: `RouteUID eq '${routeUID}'`,
    $select:
      'PlateNumb,RouteUID,Direction,StopUID,StopName,StopSequence,A2EventType,BusStatus',
  }).catch(() => [] as BusNearStop[]);

  liveNearCache.set(cacheKey, { nearStops, expiresAt: Date.now() + LIVE_CACHE_TTL_MS });
  return { etas, nearStops };
}

/**
 * 查詢單一路線車輛即時 GPS 位置（A1，開啟路線地圖時使用）。
 */
export async function fetchRouteBusPositions(
  city: TdxCityScope,
  routeUID: string,
  routeName: string
): Promise<BusA1Position[]> {
  const scope = buildScopeSegment(city);
  const encodedName = encodeURIComponent(routeName);
  try {
    return await fetchTdxJson<BusA1Position[]>(
      `basic/v2/Bus/RealTimeByFrequency/${scope}/${encodedName}`,
      {
        $filter: `RouteUID eq '${routeUID}'`,
        $select: 'PlateNumb,RouteUID,Direction,BusPosition,Speed,DutyStatus,BusStatus',
      }
    );
  } catch {
    return [];
  }
}

/**
 * 從本地 IndexedDB 或 TDX 取得路線的起訖站牌名稱（如「東湖」/「衡陽路」）。
 */
export async function ensureRouteMeta(route: BusRouteStatic): Promise<BusRouteStatic> {
  if (route.DepartureStopNameZh && route.DestinationStopNameZh) {
    return route;
  }
  const routes = await fetchCityRoutes(route.City);
  const found = routes.find((r) => r.RouteUID === route.RouteUID);
  return found ?? route;
}

/**
 * 取得單一路線班表（用於環狀線與總站待發時補充預計發車時間）。
 */
export async function fetchRouteSchedule(
  city: TdxCityScope,
  routeUID: string,
  routeName: string
): Promise<BusSchedule[]> {
  const cached = await getCachedSchedules(city, routeUID);
  if (cached && cached.schedules.length > 0 && Date.now() - cached.updatedAt < STATIC_TTL_MS) {
    return cached.schedules;
  }

  const scope = buildScopeSegment(city);
  try {
    let schedules = await fetchTdxJson<BusSchedule[]>(
      `basic/v2/Bus/Schedule/${scope}/${encodeURIComponent(routeName)}`,
      {
        $filter: `RouteUID eq '${routeUID}'`,
      }
    );
    if (schedules.length === 0) {
      schedules = await fetchTdxJson<BusSchedule[]>(
        `basic/v2/Bus/Schedule/${scope}/${encodeURIComponent(routeName)}`
      );
    }
    if (schedules.length > 0) {
      await saveSchedules(city, routeUID, schedules);
    }
    return schedules;
  } catch {
    return [];
  }
}

/**
 * 查詢同一個站牌（依站名或 StopUID）上的所有公車路線即時動態。
 */
export async function fetchStopOtherRoutes(
  city: TdxCityScope,
  stopUID: string,
  stopName?: string
): Promise<Array<BusEta & { directionLabel?: string }>> {
  const scope = buildScopeSegment(city);
  const filter = stopName
    ? `StopName/Zh_tw eq '${stopName.replace(/'/g, "''")}'`
    : `StopUID eq '${stopUID}'`;

  const [etas, cityRoutes] = await Promise.all([
    fetchTdxJson<BusEta[]>(`basic/v2/Bus/EstimatedTimeOfArrival/${scope}`, {
      $filter: filter,
      $select:
        'StopUID,StopName,RouteUID,RouteName,Direction,EstimateTime,StopStatus,NextBusTime,PlateNumb',
    }),
    fetchCityRoutes(city).catch(() => [] as BusRouteStatic[]),
  ]);

  const routeMap = new Map(cityRoutes.map((r) => [r.RouteUID, r]));

  // 依 (RouteUID, Direction) 去重，保留預估時間較快者
  const dedup = new Map<string, BusEta & { directionLabel?: string }>();
  for (const e of etas) {
    const key = `${e.RouteUID}:${e.Direction}`;
    const existing = dedup.get(key);
    if (
      !existing ||
      (e.EstimateTime ?? Number.MAX_SAFE_INTEGER) <
        (existing.EstimateTime ?? Number.MAX_SAFE_INTEGER)
    ) {
      const meta = routeMap.get(e.RouteUID);
      const directionLabel =
        e.Direction === 0 && meta?.DestinationStopNameZh
          ? `往 ${meta.DestinationStopNameZh}`
          : e.Direction === 1 && meta?.DepartureStopNameZh
            ? `往 ${meta.DepartureStopNameZh}`
            : e.Direction === 2
              ? '循環線'
              : undefined;
      dedup.set(key, { ...e, directionLabel });
    }
  }

  return Array.from(dedup.values()).sort(
    (a, b) =>
      (a.EstimateTime ?? Number.MAX_SAFE_INTEGER) -
      (b.EstimateTime ?? Number.MAX_SAFE_INTEGER)
  );
}

/**
 * 搜尋公車站牌或台灣地標（供路線規劃直接輸入起訖點使用）。
 */
export async function searchPlacesAndStops(
  query: string
): Promise<Array<{ name: string; subtitle: string; lat: number; lng: number }>> {
  const q = query.trim();
  if (!q) return [];

  const safeQ = q.replace(/'/g, "''");
  const [tpeStops, nomRes] = await Promise.all([
    fetchTdxJson<
      Array<{
        StopName: { Zh_tw: string };
        StopPosition: { PositionLat: number; PositionLon: number };
        StopAddress?: string;
      }>
    >('basic/v2/Bus/Stop/City/Taipei', {
      $filter: `contains(StopName/Zh_tw,'${safeQ}')`,
      $select: 'StopName,StopPosition,StopAddress',
      $top: '5',
    }).catch(() => []),
    fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=4&countrycodes=tw`,
      { headers: { 'Accept-Language': 'zh-TW' } }
    )
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => []) as Promise<
      Array<{ display_name: string; lat: string; lon: string }>
    >,
  ]);

  const seenNames = new Set<string>();
  const results: Array<{ name: string; subtitle: string; lat: number; lng: number }> = [];

  for (const s of tpeStops) {
    const label = s.StopName.Zh_tw;
    if (seenNames.has(label)) continue;
    seenNames.add(label);
    results.push({
      name: `${label} (公車站)`,
      subtitle: s.StopAddress ?? '台北市公車站牌',
      lat: s.StopPosition.PositionLat,
      lng: s.StopPosition.PositionLon,
    });
  }

  for (const n of nomRes) {
    const shortName = n.display_name.split(',')[0].trim();
    results.push({
      name: shortName,
      subtitle: n.display_name,
      lat: Number(n.lat),
      lng: Number(n.lon),
    });
  }

  return results.slice(0, 7);
}

/**
 * 計算兩組經緯度之間的直線距離（公尺）。
 */
export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/**
 * 查詢附近公車站牌（TDX Advanced Spatial Filter）。
 */
export async function fetchNearbyBusStops(
  lat: number,
  lon: number,
  radiusMeters = 500
): Promise<NearbyBusStop[]> {
  const raw = await fetchTdxJson<
    Array<{
      StopUID: string;
      StopName: { Zh_tw: string; En?: string };
      StopPosition: { PositionLat: number; PositionLon: number };
      StopAddress?: string;
      City?: TdxCityScope;
    }>
  >('advanced/v2/Bus/Stop/NearBy', {
    $spatialFilter: `nearby(${lat},${lon},${radiusMeters})`,
    $select: 'StopUID,StopName,StopPosition,StopAddress,City',
    $top: '40',
  });

  return raw
    .map((s) => ({
      ...s,
      distanceMeters: haversineMeters(
        lat,
        lon,
        s.StopPosition.PositionLat,
        s.StopPosition.PositionLon
      ),
    }))
    .sort((a, b) => a.distanceMeters - b.distanceMeters);
}

/**
 * 查詢附近 YouBike 2.0 站點與即時可借／可還車數。
 */
export async function fetchNearbyYouBike(
  lat: number,
  lon: number,
  radiusMeters = 600
): Promise<NearbyBikeStation[]> {
  const [stations, availabilities] = await Promise.all([
    fetchTdxJson<
      Array<{
        StationUID: string;
        StationName: { Zh_tw: string; En?: string };
        StationPosition: { PositionLat: number; PositionLon: number };
        StationAddress?: { Zh_tw: string; En?: string };
        BikesCapacity?: number;
      }>
    >('advanced/v2/Bike/Station/NearBy', {
      $spatialFilter: `nearby(${lat},${lon},${radiusMeters})`,
      $select: 'StationUID,StationName,StationPosition,StationAddress,BikesCapacity',
      $top: '30',
    }),
    fetchTdxJson<
      Array<{
        StationUID: string;
        ServiceStatus: number;
        AvailableRentBikes: number;
        AvailableReturnBikes: number;
        AvailableRentBikesDetail?: { GeneralBikes?: number; ElectricBikes?: number };
      }>
    >('advanced/v2/Bike/Availability/NearBy', {
      $spatialFilter: `nearby(${lat},${lon},${radiusMeters})`,
      $select:
        'StationUID,ServiceStatus,AvailableRentBikes,AvailableReturnBikes,AvailableRentBikesDetail',
      $top: '30',
    }),
  ]);

  const availMap = new Map(availabilities.map((a) => [a.StationUID, a]));

  return stations
    .map((st) => {
      const av = availMap.get(st.StationUID);
      return {
        StationUID: st.StationUID,
        StationName: st.StationName,
        StationPosition: st.StationPosition,
        StationAddress: st.StationAddress,
        BikesCapacity: st.BikesCapacity ?? 0,
        AvailableRentBikes: av?.AvailableRentBikes ?? 0,
        AvailableReturnBikes: av?.AvailableReturnBikes ?? 0,
        ElectricBikes: av?.AvailableRentBikesDetail?.ElectricBikes ?? 0,
        ServiceStatus: av?.ServiceStatus ?? 1,
        distanceMeters: haversineMeters(
          lat,
          lon,
          st.StationPosition.PositionLat,
          st.StationPosition.PositionLon
        ),
      };
    })
    .sort((a, b) => a.distanceMeters - b.distanceMeters);
}

/**
 * 解析使用者貼上的座標或 Google Maps 分享文字／短網址。
 */
export async function resolveLocationInput(input: string): Promise<{
  lat: number;
  lng: number;
  name: string;
  origin?: { lat: number; lng: number; name: string };
}> {
  const trimmed = input.trim();

  // 1. 直接輸入經緯度 "25.0797, 121.5754"
  const coordMatch = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*[,，\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (coordMatch) {
    return {
      lat: Number(coordMatch[1]),
      lng: Number(coordMatch[2]),
      name: `${Number(coordMatch[1]).toFixed(4)}, ${Number(coordMatch[2]).toFixed(4)}`,
    };
  }

  // 2. 從分享文字中抽出 Google Maps URL
  const urlMatch = trimmed.match(/https?:\/\/[^\s]+/);
  if (!urlMatch) {
    throw new Error('請貼上 Google Maps 分享連結或經緯度座標（例：25.0797, 121.5754）');
  }

  const res = await fetch(`/api/resolve-gmap?url=${encodeURIComponent(urlMatch[0])}`, {
    headers: getApiHeaders(),
  });
  if (res.status === 401) {
    window.dispatchEvent(new Event('bus-tracker:unauthorized'));
    throw new Error('需要輸入個人存取密碼');
  }
  const data = (await res.json()) as {
    ok?: boolean;
    lat?: number;
    lng?: number;
    name?: string | null;
    origin?: { lat: number; lng: number; name?: string | null };
    error?: string;
  };

  if (!res.ok || !data.ok || typeof data.lat !== 'number' || typeof data.lng !== 'number') {
    throw new Error(data.error ?? '無法解析此 Google Maps 連結');
  }

  return {
    lat: data.lat,
    lng: data.lng,
    name: data.name ?? `${data.lat.toFixed(4)}, ${data.lng.toFixed(4)}`,
    origin: data.origin
      ? {
          lat: data.origin.lat,
          lng: data.origin.lng,
          name:
            data.origin.name ??
            `${data.origin.lat.toFixed(4)}, ${data.origin.lng.toFixed(4)}`,
        }
      : undefined,
  };
}

/**
 * 呼叫 TDX MaaS 旅運規劃 API，依實際抵達時間排序。
 * transit: '3' 僅公車與客運, '5' 公車+捷運+台鐵+YouBike
 */
export async function fetchMaaSRouting(params: {
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  busOnly?: boolean;
}): Promise<MaaSRoutePlan[]> {
  const { originLat, originLng, destLat, destLng, busOnly = false } = params;
  const qs = new URLSearchParams({
    origin: `${originLat},${originLng}`,
    destination: `${destLat},${destLng}`,
    gc: '0.5',
    top: '6',
    transit: busOnly ? '3' : '5',
  });

  const res = await fetch(`/api/tdx/maas/routing?${qs.toString()}`, {
    headers: getApiHeaders(),
  });
  if (res.status === 401) {
    window.dispatchEvent(new Event('bus-tracker:unauthorized'));
    throw new Error('需要輸入個人存取密碼');
  }
  if (!res.ok) {
    throw new Error(`路線規劃服務異常 (${res.status})`);
  }

  const json = (await res.json()) as {
    result?: string;
    data?: { routes?: MaaSRoutePlan[] };
  };

  const routes = json.data?.routes ?? [];
  return [...routes].sort((a, b) => {
    const endA = new Date(a.end_time).getTime();
    const endB = new Date(b.end_time).getTime();
    if (!Number.isNaN(endA) && !Number.isNaN(endB) && endA !== endB) {
      return endA - endB;
    }
    return a.travel_time - b.travel_time;
  });
}
