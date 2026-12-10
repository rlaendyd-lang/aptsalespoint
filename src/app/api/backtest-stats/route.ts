import { NextResponse } from 'next/server';
import { loadLiveBacktestPayload, syncLatestApplyhomeStats } from '@/lib/liveMarketCalibration';
import { encryptPayload } from '@/lib/payloadCipher';
import { countRegionCacheInDb, getLiveStatsFromDb, isSupabaseEnabled } from '@/lib/supabaseStore';

/**
 * 최신 누적 백테스팅 통계, 권역별 청약 온도 및 Supabase 영구 추적 건수 조회 API
 */
export async function GET() {
  let payload = loadLiveBacktestPayload();

  if (isSupabaseEnabled()) {
    const dbPayload = await getLiveStatsFromDb<typeof payload>();
    if (dbPayload && dbPayload.totalCount) {
      payload = dbPayload;
    }
  }

  // 서버 메모리에 권역별 온도가 아직 비어 있으면 최초 1회 빠르게 동기화
  if (Object.keys(payload.regionalPulse || {}).length === 0 && process.env.DATA_GO_KR_API_KEY) {
    payload = await syncLatestApplyhomeStats();
  }

  const trackedRegionCount = await countRegionCacheInDb();

  return NextResponse.json(
    encryptPayload({
      ...payload,
      supabaseConnected: isSupabaseEnabled(),
      trackedRegionCount,
    })
  );
}
