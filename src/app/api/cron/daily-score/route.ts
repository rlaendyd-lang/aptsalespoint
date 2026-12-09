import { NextRequest, NextResponse } from 'next/server';
import { getCachedRegionAnalysis, normalizeRegionKey, setCachedRegionAnalysis } from '@/lib/cache';
import { DEFAULT_PINNED_REGIONS } from '@/data/sampleRegions';

/**
 * Vercel Cron 또는 외부 스케줄러용 매일 자동 스코어링 엔드포인트
 * GET /api/cron/daily-score?regions=안성시 원곡면,아산시 탕정면
 */
export async function GET(request: NextRequest) {
  const regionsParam = request.nextUrl.searchParams.get('regions');
  const regions = regionsParam
    ? regionsParam
        .split(',')
        .map((r) => normalizeRegionKey(r))
        .filter(Boolean)
    : DEFAULT_PINNED_REGIONS;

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
    count: processed.length,
    processed,
  });
}
