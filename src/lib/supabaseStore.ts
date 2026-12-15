/**
 * Supabase REST API 기반 영구 DB 저장소 어댑터
 * - SUPABASE_URL 및 SUPABASE_SERVICE_ROLE_KEY(또는 SUPABASE_ANON_KEY) 설정 시 자동 활성화됩니다.
 * - 미설정 시에는 null을 반환해 기존 메모리·/tmp 캐시로 안전하게 폴백합니다.
 */

import { HistoryPoint, RegionAnalysisResult } from '@/types/analysis';

function getSupabaseConfig(): { url: string; key: string } | null {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY
  )?.trim();

  if (!url || !key || url.includes('your_supabase')) {
    return null;
  }
  return { url, key };
}

export function isSupabaseEnabled(): boolean {
  return getSupabaseConfig() !== null;
}

/** DB에서 24시간 이내 유효한 지역 분석 캐시 및 히스토리 조회 */
export async function getRegionCacheFromDb(
  cacheKey: string,
  ttlMs = 24 * 60 * 60 * 1000
): Promise<{ data: RegionAnalysisResult; history: HistoryPoint[] } | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;

  try {
    const encoded = encodeURIComponent(cacheKey);
    const res = await fetch(
      `${cfg.url}/rest/v1/region_analysis_cache?cache_key=eq.${encoded}&select=analysis_data,history_points,cached_at&limit=1`,
      {
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
        },
        signal: AbortSignal.timeout(2500),
        cache: 'no-store',
      }
    );

    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{
      analysis_data: RegionAnalysisResult;
      history_points: HistoryPoint[];
      cached_at: string;
    }>;

    if (!rows || rows.length === 0) return null;
    const row = rows[0];
    const cachedAtMs = new Date(row.cached_at).getTime();
    if (Number.isFinite(cachedAtMs) && Date.now() - cachedAtMs > ttlMs) {
      return null;
    }

    return {
      data: { ...row.analysis_data, isCached: true },
      history: Array.isArray(row.history_points) ? row.history_points : [],
    };
  } catch {
    return null;
  }
}

/** DB에 지역 분석 결과 및 시계열 히스토리 영구 저장 (Upsert) */
export async function upsertRegionCacheToDb(
  cacheKey: string,
  region: string,
  data: RegionAnalysisResult,
  history: HistoryPoint[]
): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;

  try {
    const nowIso = new Date().toISOString();
    const res = await fetch(`${cfg.url}/rest/v1/region_analysis_cache`, {
      method: 'POST',
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.key}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({
        cache_key: cacheKey,
        region,
        analysis_data: { ...data, isCached: false },
        history_points: history,
        cached_at: nowIso,
        updated_at: nowIso,
      }),
      signal: AbortSignal.timeout(3000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** DB에 누적 추적 중인 지역 분석 건수 조회 (사후 검증용) */
export async function countRegionCacheInDb(): Promise<number> {
  const cfg = getSupabaseConfig();
  if (!cfg) return 0;

  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/region_analysis_cache?select=cache_key`,
      {
        method: 'HEAD',
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
          Prefer: 'count=exact',
        },
        signal: AbortSignal.timeout(2000),
        cache: 'no-store',
      }
    );
    const contentRange = res.headers.get('content-range');
    if (!contentRange) return 0;
    const totalStr = contentRange.split('/')[1];
    const total = Number(totalStr);
    return Number.isFinite(total) ? total : 0;
  } catch {
    return 0;
  }
}

/** DB에서 매일 새벽 크론 최신 통계 조회 */
export async function getLiveStatsFromDb<T>(): Promise<T | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;

  try {
    const res = await fetch(
      `${cfg.url}/rest/v1/live_backtest_snapshots?id=eq.latest&select=payload&limit=1`,
      {
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
        },
        signal: AbortSignal.timeout(2500),
        cache: 'no-store',
      }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ payload: T }>;
    return rows?.[0]?.payload ?? null;
  } catch {
    return null;
  }
}

/** DB에 매일 새벽 크론 최신 통계 영구 저장 */
export async function saveLiveStatsToDb<T>(payload: T): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;

  try {
    const res = await fetch(`${cfg.url}/rest/v1/live_backtest_snapshots`, {
      method: 'POST',
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.key}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({
        id: 'latest',
        payload,
        updated_at: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(3000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** DB에서 시스템 설정 JSON 조회 (예: API 키 만료일 관리 데이터) */
export async function getSystemConfigFromDb<T>(configId: string): Promise<T | null> {
  const cfg = getSupabaseConfig();
  if (!cfg) return null;

  try {
    const encoded = encodeURIComponent(configId);
    const res = await fetch(
      `${cfg.url}/rest/v1/live_backtest_snapshots?id=eq.${encoded}&select=payload&limit=1`,
      {
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
        },
        signal: AbortSignal.timeout(2500),
        cache: 'no-store',
      }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ payload: T }>;
    return rows?.[0]?.payload ?? null;
  } catch {
    return null;
  }
}

/** DB에 시스템 설정 JSON 영구 저장 */
export async function saveSystemConfigToDb<T>(
  configId: string,
  payload: T
): Promise<boolean> {
  const cfg = getSupabaseConfig();
  if (!cfg) return false;

  try {
    const res = await fetch(`${cfg.url}/rest/v1/live_backtest_snapshots`, {
      method: 'POST',
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.key}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({
        id: configId,
        payload,
        updated_at: new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(3000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Supabase 무료 플랜 7일 미사용 자동 일시중지(Pause) 방지용 가벼운 Keep-Alive 핑
 * - PostgREST 루트 및 테이블 조회 요청을 보내 DB 활동 기록을 갱신합니다.
 */
export async function pingSupabaseKeepAlive(): Promise<{
  enabled: boolean;
  ok: boolean;
  status: number | null;
}> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    return { enabled: false, ok: false, status: null };
  }

  try {
    const res = await fetch(`${cfg.url}/rest/v1/`, {
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${cfg.key}`,
      },
      signal: AbortSignal.timeout(3000),
      cache: 'no-store',
    });

    // 실제 테이블 쿼리도 1회 병행해 Postgres 활동 로그를 확실히 남김
    await fetch(
      `${cfg.url}/rest/v1/live_backtest_snapshots?select=id&limit=1`,
      {
        headers: {
          apikey: cfg.key,
          Authorization: `Bearer ${cfg.key}`,
        },
        signal: AbortSignal.timeout(3000),
        cache: 'no-store',
      }
    ).catch(() => null);

    return { enabled: true, ok: res.ok, status: res.status };
  } catch {
    return { enabled: true, ok: false, status: null };
  }
}
