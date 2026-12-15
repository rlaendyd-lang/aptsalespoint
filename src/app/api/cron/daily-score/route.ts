import { NextRequest, NextResponse } from 'next/server';
import { getCachedRegionAnalysis, normalizeRegionKey, setCachedRegionAnalysis } from '@/lib/cache';
import { syncLatestApplyhomeStats } from '@/lib/liveMarketCalibration';
import { pingSupabaseKeepAlive } from '@/lib/supabaseStore';
import { DEFAULT_PINNED_REGIONS } from '@/data/sampleRegions';

/**
 * Vercel Cron (매일 한국시간 새벽 03:00 = UTC 18:00) 자동 실행 엔드포인트
 * 1) 청약홈 API 최신 분양공고·경쟁률 증분 수집 및 권역별 청약 온도/통계 갱신
 * 2) 기본/요청 관심 지역 일일 스냅샷 누적 기록
 */
export async function GET(request: NextRequest) {
  const regionsParam = request.nextUrl.searchParams.get('regions');
  const regions = regionsParam
    ? regionsParam
        .split(',')
        .map((r) => normalizeRegionKey(r))
        .filter(Boolean)
    : DEFAULT_PINNED_REGIONS;

  // 1. 청약홈 최신 데이터 증분 수집 & 통계·시장 온도 갱신
  const [liveStats, supabaseKeepAlive] = await Promise.all([
    syncLatestApplyhomeStats(),
    pingSupabaseKeepAlive(),
  ]);

  // 2. 관심 지역 일일 스냅샷 누적
  const processed: Array<{ region: string; status: string; score?: number }> = [];
  for (const region of regions) {
    const cached = getCachedRegionAnalysis(region);
    if (cached) {
      setCachedRegionAnalysis(region, cached);
      processed.push({
        region,
        status: 'snapshot_recorded',
        score: cached.scores.totalScore,
      });
    } else {
      processed.push({
        region,
        status: 'pending_initial_analysis',
      });
    }
  }

  return NextResponse.json({
    executedAt: new Date().toISOString(),
    liveStats: {
      totalCount: liveStats.totalCount,
      incrementalCount: liveStats.incrementalCount,
      lastSyncedAt: liveStats.lastSyncedAt,
      regionalPulseCount: Object.keys(liveStats.regionalPulse || {}).length,
    },
    snapshotCount: processed.length,
    supabaseKeepAlive,
    processed,
  });
}
