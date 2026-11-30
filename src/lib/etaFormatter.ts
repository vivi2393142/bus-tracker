import type { BusEta, BusNearStop, BusSchedule } from '../types/tdx';

export interface FormattedEta {
  label: string;
  isUrgent: boolean; // 進站中或 <= 3 分鐘，套用 #8a2233 酒紅強調色
  isDepartingSoon: boolean;
  plateNumb?: string;
}

function formatIsoTimeHHMM(isoString: string): string | null {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

function findNextScheduleTime(
  schedules: BusSchedule[],
  direction: number,
  stopUID: string,
  now = new Date()
): string | null {
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const candidates: string[] = [];

  for (const sched of schedules) {
    if (sched.Direction !== direction && sched.Direction !== 2) continue;
    for (const trip of sched.Timetables ?? []) {
      const stopTime = trip.StopTimes.find((st) => st.StopUID === stopUID);
      const timeStr = stopTime?.DepartureTime ?? stopTime?.ArrivalTime;
      if (!timeStr) continue;
      const [hStr, mStr] = timeStr.split(':');
      const totalMinutes = Number(hStr) * 60 + Number(mStr);
      if (!Number.isNaN(totalMinutes) && totalMinutes >= nowMinutes) {
        candidates.push(timeStr.slice(0, 5));
      }
    }
  }

  candidates.sort();
  return candidates[0] ?? null;
}

/**
 * 將 TDX 預估到站資料格式化為簡潔文字，並修正環狀線／總站待發時顯示不到發車時間的問題。
 */
export function formatBusEta(params: {
  eta?: BusEta;
  schedules?: BusSchedule[];
  nearBus?: BusNearStop;
  direction: number;
  stopUID: string;
  firstStopUID?: string;
  isCircularTerminal?: boolean;
}): FormattedEta {
  const { eta, schedules = [], nearBus, direction, stopUID, firstStopUID, isCircularTerminal } =
    params;

  const plateNumb = eta?.PlateNumb || nearBus?.PlateNumb;

  if (!eta) {
    const schedTime = findNextScheduleTime(schedules, direction, stopUID);
    if (schedTime) {
      return { label: `${schedTime} 發車`, isUrgent: false, isDepartingSoon: true, plateNumb };
    }
    return { label: '無資料', isUrgent: false, isDepartingSoon: false, plateNumb };
  }

  if (eta.StopStatus === 0 && typeof eta.EstimateTime === 'number') {
    if (eta.EstimateTime <= 60) {
      return { label: '進站中', isUrgent: true, isDepartingSoon: false, plateNumb };
    }
    const mins = Math.floor(eta.EstimateTime / 60);
    return {
      label: `${mins} 分`,
      isUrgent: mins <= 3,
      isDepartingSoon: false,
      plateNumb,
    };
  }

  // 環狀線末站或總站待發：優先檢查 NextBusTime 與班表（必要時回退比對起站時刻）
  if (eta.StopStatus === 1 || isCircularTerminal) {
    if (eta.NextBusTime) {
      const hhmm = formatIsoTimeHHMM(eta.NextBusTime);
      if (hhmm) {
        return {
          label: nearBus ? `${hhmm} 待發` : `${hhmm} 發車`,
          isUrgent: false,
          isDepartingSoon: true,
          plateNumb,
        };
      }
    }

    const targetStopForSchedule = isCircularTerminal && firstStopUID ? firstStopUID : stopUID;
    const schedTime = findNextScheduleTime(schedules, direction, targetStopForSchedule);
    if (schedTime) {
      return {
        label: `預計 ${schedTime}`,
        isUrgent: false,
        isDepartingSoon: true,
        plateNumb,
      };
    }
  }

  switch (eta.StopStatus) {
    case 1:
      return { label: '尚未發車', isUrgent: false, isDepartingSoon: false, plateNumb };
    case 2:
      return { label: '交管不停', isUrgent: false, isDepartingSoon: false, plateNumb };
    case 3:
      return { label: '末班已過', isUrgent: false, isDepartingSoon: false, plateNumb };
    case 4:
      return { label: '今日未營', isUrgent: false, isDepartingSoon: false, plateNumb };
    default:
      return { label: '未發車', isUrgent: false, isDepartingSoon: false, plateNumb };
  }
}
