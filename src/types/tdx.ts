export type TdxCityScope =
  | 'Taipei'
  | 'NewTaipei'
  | 'Keelung'
  | 'Taoyuan'
  | 'Hsinchu'
  | 'HsinchuCounty'
  | 'MiaoliCounty'
  | 'Taichung'
  | 'ChanghuaCounty'
  | 'NantouCounty'
  | 'YunlinCounty'
  | 'Chiayi'
  | 'ChiayiCounty'
  | 'Tainan'
  | 'Kaohsiung'
  | 'PingtungCounty'
  | 'YilanCounty'
  | 'HualienCounty'
  | 'TaitungCounty'
  | 'PenghuCounty'
  | 'KinmenCounty'
  | 'LienchiangCounty'
  | 'InterCity';

export type SearchRegionFilter =
  | 'greaterTaipei'
  | 'interCity'
  | 'taoyuan'
  | 'taichung'
  | 'tainan'
  | 'kaohsiung'
  | 'keelung'
  | 'hsinchu'
  | 'miaoli'
  | 'changhua'
  | 'nantou'
  | 'yunlin'
  | 'chiayi'
  | 'pingtung'
  | 'yilan'
  | 'hualien'
  | 'taitung'
  | 'penghu'
  | 'kinmen'
  | 'lienchiang';

export const CITY_LABELS: Record<TdxCityScope, string> = {
  Taipei: '臺北市',
  NewTaipei: '新北市',
  Keelung: '基隆市',
  Taoyuan: '桃園市',
  Hsinchu: '新竹市',
  HsinchuCounty: '新竹縣',
  MiaoliCounty: '苗栗縣',
  Taichung: '臺中市',
  ChanghuaCounty: '彰化縣',
  NantouCounty: '南投縣',
  YunlinCounty: '雲林縣',
  Chiayi: '嘉義市',
  ChiayiCounty: '嘉義縣',
  Tainan: '臺南市',
  Kaohsiung: '高雄市',
  PingtungCounty: '屏東縣',
  YilanCounty: '宜蘭縣',
  HualienCounty: '花蓮縣',
  TaitungCounty: '臺東縣',
  PenghuCounty: '澎湖縣',
  KinmenCounty: '金門縣',
  LienchiangCounty: '連江縣',
  InterCity: '公路客運',
};

export interface LocalizedName {
  Zh_tw: string;
  En?: string;
}

export interface GeoPoint {
  PositionLat: number;
  PositionLon: number;
}

export interface BusRouteStatic {
  RouteUID: string;
  RouteID: string;
  RouteName: LocalizedName;
  City: TdxCityScope;
  DepartureStopNameZh: string;
  DestinationStopNameZh: string;
  /** 是否為環狀線（起訖站相同或僅單向） */
  isCircular?: boolean;
}

export interface BusStopItem {
  StopUID: string;
  StopID: string;
  StopName: LocalizedName;
  StopSequence: number;
  StopPosition: GeoPoint;
}

export interface BusStopOfRoute {
  RouteUID: string;
  RouteName: LocalizedName;
  Direction: number; // 0: 去程, 1: 返程, 2: 迴圈
  Stops: BusStopItem[];
}

export interface BusEta {
  StopUID: string;
  StopName: LocalizedName;
  RouteUID: string;
  RouteName: LocalizedName;
  Direction: number;
  EstimateTime?: number; // 秒數
  StopStatus: number; // 0: 正常, 1: 尚未發車, 2: 交管不停靠, 3: 末班車已過, 4: 今日未營運
  NextBusTime?: string; // ISO datetime
  PlateNumb?: string;
}

export interface BusNearStop {
  PlateNumb: string;
  RouteUID: string;
  Direction: number;
  StopUID: string;
  StopName: LocalizedName;
  StopSequence: number;
  A2EventType: number; // 0: 離站, 1: 進站
  BusStatus: number;
}

export interface BusScheduleStopTime {
  StopSequence: number;
  StopUID: string;
  ArrivalTime?: string; // HH:mm
  DepartureTime?: string; // HH:mm
}

export interface BusServiceDay {
  Sunday?: number;
  Monday?: number;
  Tuesday?: number;
  Wednesday?: number;
  Thursday?: number;
  Friday?: number;
  Saturday?: number;
}

export interface BusSchedule {
  RouteUID: string;
  Direction: number;
  Timetables?: Array<{
    TripID: string;
    ServiceDay?: BusServiceDay;
    StopTimes: BusScheduleStopTime[];
  }>;
  Frequencys?: Array<{
    StartTime: string;
    EndTime: string;
    MinHeadwayMins?: number;
    MaxHeadwayMins?: number;
    ServiceDay?: BusServiceDay;
  }>;
}

export interface BusA1Position {
  PlateNumb: string;
  RouteUID: string;
  Direction: number;
  BusPosition: GeoPoint;
  Speed?: number;
  DutyStatus?: number;
  BusStatus?: number;
}

export interface FavoriteStopItem {
  id: string; // `${city}:${routeUID}:${direction}:${stopUID}`
  city: TdxCityScope;
  routeUID: string;
  routeName: string;
  direction: number;
  directionLabel: string;
  stopUID: string;
  stopName: string;
}

export interface FavoriteGroup {
  id: string;
  name: string;
  items: FavoriteStopItem[];
}

export interface SearchHistoryEntry {
  city: TdxCityScope;
  routeUID: string;
  routeName: string;
  subTitle: string;
  searchedAt: number;
}

export interface NearbyBusStop {
  StopUID: string;
  StopName: LocalizedName;
  StopPosition: GeoPoint;
  StopAddress?: string;
  City?: TdxCityScope;
  distanceMeters: number;
}

export interface NearbyBikeStation {
  StationUID: string;
  StationName: LocalizedName;
  StationPosition: GeoPoint;
  StationAddress?: LocalizedName;
  BikesCapacity: number;
  AvailableRentBikes: number;
  AvailableReturnBikes: number;
  ElectricBikes: number;
  ServiceStatus: number;
  distanceMeters: number;
}

export interface MaaSSection {
  type: 'pedestrian' | 'cycle' | 'transit' | string;
  travelSummary?: {
    duration?: number; // 秒
    length?: number; // 公尺
  };
  departure?: {
    time?: string;
    place?: {
      name?: string;
      type?: string;
      location?: { lat: number; lng: number };
    };
  };
  arrival?: {
    time?: string;
    place?: {
      name?: string;
      type?: string;
      location?: { lat: number; lng: number };
    };
  };
  transport?: {
    mode?: string;
    name?: string;
    shortName?: string;
    longName?: string;
    headsign?: string;
    fare?: number;
  };
}

export interface MaaSRoutePlan {
  travel_time: number; // 秒
  start_time: string;
  end_time: string;
  transfers: number;
  sections: MaaSSection[];
}
