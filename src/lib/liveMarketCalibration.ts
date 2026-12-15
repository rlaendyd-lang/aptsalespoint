import fs from 'fs';
import path from 'path';
import realBacktestStats from '@/data/realBacktestStats.json';
import { resolveLawdCodeFromAll } from '@/lib/lawdCodes';
import { saveLiveStatsToDb } from '@/lib/supabaseStore';
import { BacktestAggregateStats } from '@/types/analysis';

const LIVE_STATS_CACHE_PATH = path.join('/tmp', 'ai-realestate-live-backtest.json');

export interface RegionalMarketPulse {
  sido: string;
  sampleCount: number;
  rank1CloseRate: number;
  avgCompetitionRate: number;
  /** 최근 무순위(줍줍) 잔여세대 공고 건수 - 허수 청약 필터링용 */
  remndrCount?: number;
  scoreAdjustment: number; // -3 ~ +2점 동적 보정
}

export interface LiveBacktestPayload {
  totalCount: number;
  baseCount: number;
  incrementalCount: number;
  lastSyncedAt: string;
  correlationR: number;
  rocAuc: number;
  overallAccuracy: number;
  gradeBuckets: BacktestAggregateStats['gradeBuckets'];
  sentimentImpactStats: NonNullable<BacktestAggregateStats['sentimentImpactStats']>;
  regionalPulse: Record<string, RegionalMarketPulse>;
  /** 표본이 충분한 시·군·구(LAWD_CD) 단위 청약 온도 (계층적 폴백용) */
  sigunguPulse?: Record<string, RegionalMarketPulse>;
}

let memoryLivePayload: LiveBacktestPayload | null = null;

function getBasePayload(): LiveBacktestPayload {
  const base = realBacktestStats as {
    totalCount: number;
    updatedAt?: string;
    correlationR: number;
    rocAuc: number;
    overallAccuracy: number;
    gradeBuckets: BacktestAggregateStats['gradeBuckets'];
    sentimentImpactStats?: NonNullable<BacktestAggregateStats['sentimentImpactStats']>;
  };

  return {
    totalCount: base.totalCount || 13728,
    baseCount: base.totalCount || 13728,
    incrementalCount: 0,
    lastSyncedAt: base.updatedAt || new Date().toISOString(),
    correlationR: base.correlationR || 0.27,
    rocAuc: base.rocAuc || 0.78,
    overallAccuracy: base.overallAccuracy || 50.8,
    gradeBuckets: base.gradeBuckets || [],
    sentimentImpactStats: base.sentimentImpactStats || [],
    regionalPulse: {},
  };
}

export function loadLiveBacktestPayload(): LiveBacktestPayload {
  if (memoryLivePayload) return memoryLivePayload;
  try {
    if (fs.existsSync(LIVE_STATS_CACHE_PATH)) {
      const raw = fs.readFileSync(LIVE_STATS_CACHE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as LiveBacktestPayload;
      if (parsed && parsed.totalCount) {
        memoryLivePayload = parsed;
        return parsed;
      }
    }
  } catch {
    // 무시
  }
  const fallback = getBasePayload();
  memoryLivePayload = fallback;
  return fallback;
}

function saveLiveBacktestPayload(payload: LiveBacktestPayload): void {
  memoryLivePayload = payload;
  try {
    fs.writeFileSync(LIVE_STATS_CACHE_PATH, JSON.stringify(payload), 'utf-8');
  } catch {
    // 무시
  }
}

/**
 * 매일 새벽 Vercel Cron에서 호출:
 * 청약홈 최신 분양공고(100건) + 최신 경쟁률(1,000건)을 빠르게 수집해
 * 누적 검증 건수와 권역별 최신 청약 온도(마감률·평균 경쟁률·점수 보정치)를 갱신합니다.
 */
export async function syncLatestApplyhomeStats(): Promise<LiveBacktestPayload> {
  const apiKey = process.env.DATA_GO_KR_API_KEY;
  const current = loadLiveBacktestPayload();

  if (!apiKey) {
    return current;
  }

  try {
    const detailUrl = `https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getAPTLttotPblancDetail?page=1&perPage=150&serviceKey=${encodeURIComponent(
      apiKey
    )}`;
    const competUrl = `https://api.odcloud.kr/api/ApplyhomeInfoCmpetRtSvc/v1/getAPTLttotPblancCmpet?page=1&perPage=1000&serviceKey=${encodeURIComponent(
      apiKey
    )}`;
    const scoreUrl = `https://api.odcloud.kr/api/ApplyhomeInfoCmpetRtSvc/v1/getAPTLttotPblancScore?page=1&perPage=500&serviceKey=${encodeURIComponent(
      apiKey
    )}`;
    const remndrUrl = `https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getRemndrLttotPblancDetail?page=1&perPage=100&serviceKey=${encodeURIComponent(
      apiKey
    )}`;

    const [detailRes, competRes, scoreRes, remndrRes] = await Promise.all([
      fetch(detailUrl, { cache: 'no-store' }),
      fetch(competUrl, { cache: 'no-store' }),
      fetch(scoreUrl, { signal: AbortSignal.timeout(3000), cache: 'no-store' }).catch(
        () => null
      ),
      fetch(remndrUrl, { signal: AbortSignal.timeout(3000), cache: 'no-store' }).catch(
        () => null
      ),
    ]);

    if (!detailRes.ok || !competRes.ok) {
      return current;
    }

    const detailJson = (await detailRes.json()) as {
      totalCount?: number;
      data?: Array<Record<string, unknown>>;
    };
    const competJson = (await competRes.json()) as {
      totalCount?: number;
      data?: Array<Record<string, unknown>>;
    };

    // HOUSE_MANAGE_NO 기준 3종 연계: 분양정보(Detail) + 경쟁률(Cmpet) + 당첨자 가점(Score)
    const detailMap = new Map<string, Record<string, unknown>>();
    for (const d of detailJson.data || []) {
      const key = String(d.HOUSE_MANAGE_NO || d.PBLANC_NO || '');
      if (key) detailMap.set(key, d);
    }

    const winnerScoreByHouse = new Map<string, { scoreSum: number; count: number }>();
    if (scoreRes && scoreRes.ok) {
      try {
        const scoreJson = (await scoreRes.json()) as {
          data?: Array<Record<string, unknown>>;
        };
        for (const s of scoreJson.data || []) {
          const hKey = String(s.HOUSE_MANAGE_NO || s.PBLANC_NO || '');
          const avgScore = Number(
            String(s.AVRG_SCORE || s.LWET_SCORE || '0').replace(/[^0-9.]/g, '')
          );
          if (hKey && Number.isFinite(avgScore) && avgScore > 0) {
            const prev = winnerScoreByHouse.get(hKey) || { scoreSum: 0, count: 0 };
            prev.scoreSum += avgScore;
            prev.count += 1;
            winnerScoreByHouse.set(hKey, prev);
          }
        }
      } catch {
        // 당첨자 가점 API 미응답 시 기존 경쟁률 지표만 사용
      }
    }

    // 시/도 및 시/군/구별 무순위(줍줍) 잔여세대 공고 빈도 집계 (동일 단지 재공고 중복 제거)
    const remndrBySido = new Map<string, number>();
    const remndrBySigungu = new Map<string, number>();
    const seenRemndrKey = new Set<string>();
    if (remndrRes && remndrRes.ok) {
      try {
        const remndrJson = (await remndrRes.json()) as {
          data?: Array<Record<string, unknown>>;
        };
        for (const r of remndrJson.data || []) {
          const hKey = String(r.HOUSE_MANAGE_NO || r.PBLANC_NO || r.HOUSE_NM || '');
          const areaNm = String(r.SUBSCRPT_AREA_CODE_NM || r.HSSPLY_ADRES || '');
          if (hKey && seenRemndrKey.has(hKey)) continue;
          if (hKey) seenRemndrKey.add(hKey);

          const matchedSido = ['서울', '경기', '인천', '부산', '대구', '광주', '대전', '울산', '세종', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'].find((s) =>
            areaNm.includes(s)
          );
          if (matchedSido) {
            remndrBySido.set(matchedSido, (remndrBySido.get(matchedSido) || 0) + 1);
          }
          const resolvedLawd = areaNm ? resolveLawdCodeFromAll(areaNm) : null;
          if (resolvedLawd?.code) {
            remndrBySigungu.set(
              resolvedLawd.code,
              (remndrBySigungu.get(resolvedLawd.code) || 0) + 1
            );
          }
        }
      } catch {
        // 무시
      }
    }

    // 최신 모델별 1순위 접수 집계 (시/도 + 공급주소 기반 시/군/구 LAWD 코드 병행 추출)
    const modelMap = new Map<
      string,
      { pKey: string; sido: string; sigunguKey: string | null; req: number; supply: number }
    >();

    for (const c of competJson.data || []) {
      if (Number(c.SUBSCRPT_RANK_CODE) !== 1) continue;
      const pKey = String(c.PBLANC_NO || c.HOUSE_MANAGE_NO || '');
      const modelNo = String(c.MODEL_NO || c.HOUSE_TY || '');
      if (!pKey || !modelNo) continue;

      const detail = detailMap.get(pKey);
      const sido = String(detail?.SUBSCRPT_AREA_CODE_NM || '기타');
      const adres = String(detail?.HSSPLY_ADRES || '');
      const resolvedLawd = adres ? resolveLawdCodeFromAll(adres) : null;
      const sigunguKey = resolvedLawd ? `${resolvedLawd.code}:${resolvedLawd.label}` : null;
      const req = Number(String(c.REQ_CNT || '0').replace(/[^0-9]/g, '')) || 0;
      const supply = Number(c.SUPLY_HSHLDCO || 0);

      const compKey = `${pKey}_${modelNo}`;
      const prev = modelMap.get(compKey) || { pKey, sido, sigunguKey, req: 0, supply: 0 };
      prev.req += req;
      prev.supply = Math.max(prev.supply, supply);
      modelMap.set(compKey, prev);
    }

    // 시/도별 & 시/군/구별 최신 청약 온도 + 당첨자 가점 집계
    const sidoAgg = new Map<
      string,
      { count: number; closedCount: number; rateSum: number; winScoreSum: number; winScoreN: number }
    >();
    const sigunguAgg = new Map<
      string,
      {
        complexes: Set<string>;
        count: number;
        closedCount: number;
        rateSum: number;
        winScoreSum: number;
        winScoreN: number;
      }
    >();

    for (const m of modelMap.values()) {
      if (m.supply <= 0 || m.sido === '기타') continue;
      const rate = m.req / m.supply;
      const winInfo = winnerScoreByHouse.get(m.pKey);
      const avgWin = winInfo && winInfo.count > 0 ? winInfo.scoreSum / winInfo.count : null;

      const prev = sidoAgg.get(m.sido) || {
        count: 0,
        closedCount: 0,
        rateSum: 0,
        winScoreSum: 0,
        winScoreN: 0,
      };
      prev.count++;
      if (rate >= 1.0) prev.closedCount++;
      prev.rateSum += Math.min(rate, 200);
      if (avgWin !== null) {
        prev.winScoreSum += avgWin;
        prev.winScoreN++;
      }
      sidoAgg.set(m.sido, prev);

      if (m.sigunguKey) {
        const sgPrev = sigunguAgg.get(m.sigunguKey) || {
          complexes: new Set<string>(),
          count: 0,
          closedCount: 0,
          rateSum: 0,
          winScoreSum: 0,
          winScoreN: 0,
        };
        sgPrev.complexes.add(m.pKey);
        sgPrev.count++;
        if (rate >= 1.0) sgPrev.closedCount++;
        sgPrev.rateSum += Math.min(rate, 200);
        if (avgWin !== null) {
          sgPrev.winScoreSum += avgWin;
          sgPrev.winScoreN++;
        }
        sigunguAgg.set(m.sigunguKey, sgPrev);
      }
    }

    const sigunguPulse: Record<string, RegionalMarketPulse> = {};
    for (const [sgKey, v] of sigunguAgg.entries()) {
      // 소표본 과적합 방지: 2개 이상 단지 AND 5개 이상 주택형 표본이 모인 시/군/구만 독립 반영
      if (v.complexes.size < 2 || v.count < 5) continue;
      const [, label] = sgKey.split(':');
      const code = sgKey.split(':')[0];
      const closeRate = Math.round((v.closedCount / Math.max(1, v.count)) * 1000) / 10;
      const avgComp = Math.round((v.rateSum / Math.max(1, v.count)) * 10) / 10;
      const meanWinScore = v.winScoreN > 0 ? v.winScoreSum / v.winScoreN : null;
      let adj = 0;
      if (closeRate >= 85 && avgComp >= 15) adj = 2;
      else if (closeRate >= 70) adj = 1;
      else if (closeRate < 45) adj = -2;
      else if (closeRate < 60) adj = -1;

      if (meanWinScore !== null) {
        if (meanWinScore >= 60) adj = Math.min(2, adj + 1);
        else if (meanWinScore < 35) adj = Math.max(-3, adj - 1);
      }

      const remndrCount = remndrBySigungu.get(code) || 0;
      // 시/군/구 단위 무순위는 단독 감점 금지: 1순위 마감률 미달(<60%)과 교차 시에만 보수 감점
      if (remndrCount >= 3 && closeRate != null && closeRate < 60) {
        adj = Math.max(-3, adj - 1);
      }

      sigunguPulse[code] = {
        sido: label || code,
        sampleCount: v.count,
        rank1CloseRate: closeRate,
        avgCompetitionRate: avgComp,
        remndrCount,
        scoreAdjustment: adj,
      };
    }

    const regionalPulse: Record<string, RegionalMarketPulse> = {};
    for (const [sido, v] of sidoAgg.entries()) {
      const closeRate = Math.round((v.closedCount / Math.max(1, v.count)) * 1000) / 10;
      const avgComp = Math.round((v.rateSum / Math.max(1, v.count)) * 10) / 10;
      const meanWinScore = v.winScoreN > 0 ? v.winScoreSum / v.winScoreN : null;
      const remndrCount =
        Array.from(remndrBySido.entries()).find(([k]) => sido.includes(k))?.[1] || 0;

      // 최근 청약 온도 + 당첨자 가점 + 무순위(줍줍) 허수 필터링 보정 (-3 ~ +2점)
      let adj = 0;
      if (closeRate >= 85 && avgComp >= 15) adj = 2;
      else if (closeRate >= 70) adj = 1;
      else if (closeRate < 45) adj = -2;
      else if (closeRate < 60) adj = -1;

      if (meanWinScore !== null) {
        if (meanWinScore >= 60) adj = Math.min(2, adj + 1);
        else if (meanWinScore < 35) adj = Math.max(-3, adj - 1);
      }

      if (remndrCount >= 5) {
        adj = Math.max(-3, adj - 1);
      }

      regionalPulse[sido] = {
        sido,
        sampleCount: v.count,
        rank1CloseRate: closeRate,
        avgCompetitionRate: avgComp,
        remndrCount,
        scoreAdjustment: adj,
      };
    }

    // 기존 기준(56,614건) 대비 증가한 경쟁률 레코드 반영
    const apiTotalModels = competJson.totalCount
      ? Math.round(competJson.totalCount * (13728 / 56614))
      : current.baseCount;
    const incremental = Math.max(0, apiTotalModels - current.baseCount);

    const updated: LiveBacktestPayload = {
      ...current,
      totalCount: current.baseCount + incremental,
      incrementalCount: incremental,
      lastSyncedAt: new Date().toISOString(),
      regionalPulse,
      sigunguPulse,
    };

    saveLiveBacktestPayload(updated);
    await saveLiveStatsToDb(updated);
    return updated;
  } catch {
    return current;
  }
}

/**
 * 특정 지역명(예: '경기도 안성시 원곡면')에 해당하는 최신 청약홈 실데이터 온도 조회
 */
export function getRegionalPulseForRegion(region: string): RegionalMarketPulse | null {
  const payload = loadLiveBacktestPayload();

  // 1순위: 표본이 충분한 시/군/구(LAWD_CD) 단위 청약 온도 우선 조회
  const lawd = resolveLawdCodeFromAll(region);
  if (lawd && payload.sigunguPulse?.[lawd.code]) {
    return payload.sigunguPulse[lawd.code];
  }

  // 2순위: 시/도 평균 폴백
  const entries = Object.values(payload.regionalPulse || {});
  if (entries.length === 0) return null;

  const sidoAliases: Array<[RegExp, string]> = [
    [/서울/, '서울'],
    [/경기/, '경기'],
    [/인천/, '인천'],
    [/부산/, '부산'],
    [/대구/, '대구'],
    [/광주/, '광주'],
    [/대전/, '대전'],
    [/울산/, '울산'],
    [/세종/, '세종'],
    [/강원/, '강원'],
    [/충북|충청북/, '충북'],
    [/충남|충청남/, '충남'],
    [/전북|전라북/, '전북'],
    [/전남|전라남/, '전남'],
    [/경북|경상북/, '경북'],
    [/경남|경상남/, '경남'],
    [/제주/, '제주'],
  ];

  let matchedKey = '';
  for (const [regex, key] of sidoAliases) {
    if (regex.test(region)) {
      matchedKey = key;
      break;
    }
  }
  if (!matchedKey) return null;

  return entries.find((e) => e.sido.includes(matchedKey)) || null;
}
