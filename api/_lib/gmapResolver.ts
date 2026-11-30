const ALLOWED_HOSTS = new Set([
  'maps.app.goo.gl',
  'goo.gl',
  'www.google.com',
  'maps.google.com',
  'google.com',
]);

export interface GeoPointWithName {
  lat: number;
  lng: number;
  name: string | null;
}

export interface ParsedGmapLocation extends GeoPointWithName {
  origin?: GeoPointWithName;
  resolvedUrl: string;
}

function decodePlaceSegment(segment?: string): string | null {
  if (!segment) return null;
  try {
    const decoded = decodeURIComponent(segment.replace(/\+/g, ' ')).trim();
    // 忽略純經緯度字串
    if (/^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/.test(decoded)) return null;
    return decoded || null;
  } catch {
    return segment;
  }
}

function decodeGoogleGeocodeChunk(b64: string): { lat: number; lng: number } | null {
  try {
    const buf = Buffer.from(b64, 'base64');
    if (buf.length >= 10 && buf[0] === 0x15 && buf[5] === 0x1d) {
      const lat = buf.readInt32LE(1) / 1e6;
      const lng = buf.readInt32LE(6) / 1e6;
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        return { lat, lng };
      }
    }
  } catch {
    // ignore malformed base64
  }
  return null;
}

/**
 * 解析 Google Maps iOS 路線分享網址 (?geocode=...&daddr=...&saddr=...)
 */
function extractIosShareRouteFromUrl(resolvedUrl: string): ParsedGmapLocation | null {
  let urlObj: URL;
  try {
    urlObj = new URL(resolvedUrl);
  } catch {
    return null;
  }

  const geocodeParam = urlObj.searchParams.get('geocode');
  const saddr = urlObj.searchParams.get('saddr');
  const daddr = urlObj.searchParams.get('daddr');

  if (geocodeParam) {
    const parts = geocodeParam.split(';').filter(Boolean);
    const coords = parts.map(decodeGoogleGeocodeChunk).filter((c): c is { lat: number; lng: number } => Boolean(c));
    if (coords.length >= 2) {
      const originCoord = coords[0];
      const destCoord = coords[coords.length - 1];
      return {
        origin: {
          lat: originCoord.lat,
          lng: originCoord.lng,
          name: decodePlaceSegment(saddr ?? undefined),
        },
        lat: destCoord.lat,
        lng: destCoord.lng,
        name: decodePlaceSegment(daddr ?? undefined),
        resolvedUrl,
      };
    }
    if (coords.length === 1) {
      return {
        lat: coords[0].lat,
        lng: coords[0].lng,
        name: decodePlaceSegment(daddr ?? undefined),
        resolvedUrl,
      };
    }
  }

  if (saddr && daddr) {
    const sMatch = saddr.match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
    const dMatch = daddr.match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
    if (sMatch && dMatch) {
      return {
        origin: { lat: Number(sMatch[1]), lng: Number(sMatch[2]), name: null },
        lat: Number(dMatch[1]),
        lng: Number(dMatch[2]),
        name: null,
        resolvedUrl,
      };
    }
  }

  return null;
}

/**
 * 解析 Google Maps 路線導航網址 (/maps/dir/起點/終點/...)
 */
function extractDirRouteFromUrl(resolvedUrl: string): ParsedGmapLocation | null {
  const iosRoute = extractIosShareRouteFromUrl(resolvedUrl);
  if (iosRoute) return iosRoute;

  if (!resolvedUrl.includes('/maps/dir/')) return null;

  const dirMatch = resolvedUrl.match(/\/maps\/dir\/([^/@?]+)\/([^/@?]+)/);
  const originName = decodePlaceSegment(dirMatch?.[1]);
  const destName = decodePlaceSegment(dirMatch?.[2]);

  // 1. 優先從 data= 內的 !1d<lng>!2d<lat> 配對抓取所有端點座標
  const pairMatches = Array.from(
    resolvedUrl.matchAll(/!1d(-?\d+(?:\.\d+)?)!2d(-?\d+(?:\.\d+)?)/g)
  );
  if (pairMatches.length >= 2) {
    const first = pairMatches[0];
    const last = pairMatches[pairMatches.length - 1];
    return {
      origin: {
        lng: Number(first[1]),
        lat: Number(first[2]),
        name: originName,
      },
      lng: Number(last[1]),
      lat: Number(last[2]),
      name: destName,
      resolvedUrl,
    };
  }

  // 2. 若路徑段本身就是經緯度 (/maps/dir/25.08,121.57/25.04,121.51)
  if (dirMatch?.[1] && dirMatch?.[2]) {
    const c1 = decodeURIComponent(dirMatch[1]).match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
    const c2 = decodeURIComponent(dirMatch[2]).match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
    if (c1 && c2) {
      return {
        origin: { lat: Number(c1[1]), lng: Number(c1[2]), name: null },
        lat: Number(c2[1]),
        lng: Number(c2[2]),
        name: null,
        resolvedUrl,
      };
    }
  }

  return null;
}

export function extractLocationFromUrl(resolvedUrl: string): ParsedGmapLocation | null {
  const dirRoute = extractDirRouteFromUrl(resolvedUrl);
  if (dirRoute) return dirRoute;

  let name: string | null = null;
  const placeMatch = resolvedUrl.match(/\/maps\/place\/([^/@?]+)/);
  if (placeMatch?.[1]) {
    name = decodePlaceSegment(placeMatch[1]);
  }

  const exactPinMatch = resolvedUrl.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (exactPinMatch) {
    return {
      lat: Number(exactPinMatch[1]),
      lng: Number(exactPinMatch[2]),
      name,
      resolvedUrl,
    };
  }

  const atMatch = resolvedUrl.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    return {
      lat: Number(atMatch[1]),
      lng: Number(atMatch[2]),
      name,
      resolvedUrl,
    };
  }

  const qMatch = resolvedUrl.match(/[?&](?:q|ll)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (qMatch) {
    return {
      lat: Number(qMatch[1]),
      lng: Number(qMatch[2]),
      name,
      resolvedUrl,
    };
  }

  return null;
}

/**
 * 解析 Google Maps 分享短網址或長網址，回傳經緯度、地點名稱（若為路線導航則同時回傳起點）。
 */
export async function resolveGoogleMapsUrl(rawUrl: string): Promise<ParsedGmapLocation> {
  const parsedInput = new URL(rawUrl.trim());
  if (!ALLOWED_HOSTS.has(parsedInput.hostname)) {
    throw new Error('Only Google Maps URLs are allowed');
  }

  const direct = extractLocationFromUrl(rawUrl);
  if (direct) return direct;

  const response = await fetch(rawUrl, {
    method: 'GET',
    redirect: 'follow',
    headers: {
      'User-Agent':
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    },
  });

  const resolvedUrl = response.url || rawUrl;
  const location = extractLocationFromUrl(resolvedUrl);
  if (!location) {
    throw new Error('Could not extract coordinates from resolved URL');
  }
  return location;
}
