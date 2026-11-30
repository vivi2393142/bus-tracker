const ALLOWED_HOSTS = new Set([
  'maps.app.goo.gl',
  'goo.gl',
  'www.google.com',
  'maps.google.com',
  'google.com',
]);

export interface ParsedGmapLocation {
  lat: number;
  lng: number;
  name: string | null;
  resolvedUrl: string;
}

export function extractLocationFromUrl(resolvedUrl: string): ParsedGmapLocation | null {
  let name: string | null = null;
  const placeMatch = resolvedUrl.match(/\/maps\/place\/([^/@?]+)/);
  if (placeMatch?.[1]) {
    try {
      name = decodeURIComponent(placeMatch[1].replace(/\+/g, ' '));
    } catch {
      name = placeMatch[1];
    }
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
 * 解析 Google Maps 分享短網址或長網址，回傳經緯度與地點名稱。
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
