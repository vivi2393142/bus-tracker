import type {
  BusEta,
  BusNearStop,
  BusRouteStatic,
  BusSchedule,
  BusStopOfRoute,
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

function buildScopeSegment(city: TdxCityScope): string {
  return city === 'InterCity' ? 'InterCity' : `City/${city}`;
}

async function fetchTdxJson<T>(path: string, params: Record<string, string> = {}): Promise<T> {
  const qs = new URLSearchParams({ $format: 'JSON', ...params });
  const res = await fetch(`/api/tdx/${path}?${qs.toString()}`);
  if (!res.ok) {
    throw new Error(`TDX API error (${res.status}) on ${path}`);
  }
  return (await res.json()) as T;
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
    case 'chiayi':
      return ['Chiayi', 'ChiayiCounty'];
    case 'interCity':
      return ['InterCity'];
    case 'all':
    default:
      return ['Taipei', 'NewTaipei', 'Chiayi', 'ChiayiCounty', 'InterCity'];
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
  const data = await fetchTdxJson<BusStopOfRoute[]>(
    `basic/v2/Bus/StopOfRoute/${scope}/${encodeURIComponent(routeName)}`,
    {
      $filter: `RouteUID eq '${routeUID}'`,
    }
  );

  // 若 RouteUID 篩選為空，退回直接用 routeName 結果（部分公路客運子路線 UID 略有差異）
  const result =
    data.length > 0
      ? data
      : await fetchTdxJson<BusStopOfRoute[]>(
          `basic/v2/Bus/StopOfRoute/${scope}/${encodeURIComponent(routeName)}`
        );

  await saveStopOfRoute(city, routeUID, result);
  return result;
}

/**
 * 取得單一路線即時預估到站時間（N1）與進離站車輛（A2）。
 */
export async function fetchRouteLiveStatus(
  city: TdxCityScope,
  routeUID: string,
  routeName: string
): Promise<{ etas: BusEta[]; nearStops: BusNearStop[] }> {
  const scope = buildScopeSegment(city);
  const encodedName = encodeURIComponent(routeName);

  const [etas, nearStops] = await Promise.all([
    fetchTdxJson<BusEta[]>(
      `basic/v2/Bus/EstimatedTimeOfArrival/${scope}/${encodedName}`,
      {
        $filter: `RouteUID eq '${routeUID}'`,
        $select: 'StopUID,StopName,RouteUID,RouteName,Direction,EstimateTime,StopStatus,NextBusTime,PlateNumb',
      }
    ),
    fetchTdxJson<BusNearStop[]>(
      `basic/v2/Bus/RealTimeNearStop/${scope}/${encodedName}`,
      {
        $filter: `RouteUID eq '${routeUID}'`,
        $select: 'PlateNumb,RouteUID,Direction,StopUID,StopName,StopSequence,A2EventType,BusStatus',
      }
    ).catch(() => [] as BusNearStop[]),
  ]);

  return { etas, nearStops };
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
  if (cached && Date.now() - cached.updatedAt < STATIC_TTL_MS) {
    return cached.schedules;
  }

  const scope = buildScopeSegment(city);
  try {
    const schedules = await fetchTdxJson<BusSchedule[]>(
      `basic/v2/Bus/Schedule/${scope}/${encodeURIComponent(routeName)}`,
      {
        $filter: `RouteUID eq '${routeUID}'`,
      }
    );
    await saveSchedules(city, routeUID, schedules);
    return schedules;
  } catch {
    return [];
  }
}

/**
 * 查詢同一個站牌上的其他公車路線即時動態（站牌互動選單使用）。
 */
export async function fetchStopOtherRoutes(
  city: TdxCityScope,
  stopUID: string
): Promise<BusEta[]> {
  const scope = buildScopeSegment(city);
  return fetchTdxJson<BusEta[]>(`basic/v2/Bus/EstimatedTimeOfArrival/${scope}`, {
    $filter: `StopUID eq '${stopUID}'`,
    $select: 'StopUID,StopName,RouteUID,RouteName,Direction,EstimateTime,StopStatus,NextBusTime,PlateNumb',
  });
}
