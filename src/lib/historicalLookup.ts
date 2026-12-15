import historicalDb from '@/data/historicalRegionStats.json';

export interface YearlyStat {
  year: number;
  complexes: number;
  models: number;
  closeRate: number;
  avgComp: number;
  avgPrice84: number;
}

export interface HistoricalRegionRecord {
  regionKey: string;
  sido: string;
  sigungu: string;
  totalComplexes: number;
  totalModels: number;
  overallCloseRate: number;
  overallAvgComp: number;
  overallAvgPrice84: number;
  /** 평균 완판 소요 개월 수 (무순위 공고일 간격 + 1순위 경쟁률 기반) */
  avgSelloutMonths?: number;
  /** 잔여세대(무순위/줍줍) 발생 단지 비율 (%) */
  remndrRatio?: number;
  momentumDelta: number;
  yearlyStats: YearlyStat[];
}

export interface TurnaroundBenchmark {
  regionKey: string;
  pastCloseRate: number;
  recentCloseRate: number;
  momentumDelta: number;
  overallAvgComp: number;
}

interface HistoricalDbShape {
  generatedAt: string;
  regionCount: number;
  totalComplexes: number;
  totalModels: number;
  turnaroundBenchmarks: TurnaroundBenchmark[];
  regions: Record<string, HistoricalRegionRecord>;
}

const DB = historicalDb as HistoricalDbShape;

const SIDO_SHORT_MAP: Array<[RegExp, string]> = [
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

/** 특례시·통합시 등 행정구역 명칭 변형을 동일 시/도 범위 내에서 정규화 (광역시 자치구 훼손 방지) */
const MULTI_GU_CITY_PREFIXES = [
  '수원',
  '성남',
  '용인',
  '고양',
  '안산',
  '안양',
  '부천',
  '화성',
  '청주',
  '천안',
  '전주',
  '포항',
  '창원',
];

function normalizeSigunguName(sigungu: string, sido: string): string {
  const trimmed = sigungu.trim();
  if (!trimmed) return '';
  if (trimmed.endsWith('특례시')) {
    return `${trimmed.slice(0, -3)}시`;
  }
  if (sido === '서울' && trimmed === '서울시') {
    return '서울특별시';
  }
  if (sido === '인천' && (trimmed === '검단신도시' || trimmed === '인천검단시')) {
    return '인천광역시';
  }
  if (trimmed === '전남광주통합특별시' && sido === '광주') {
    return '광주광역시';
  }
  for (const city of MULTI_GU_CITY_PREFIXES) {
    if (trimmed.startsWith(city) && trimmed.endsWith('구') && trimmed.length > city.length + 1) {
      return `${city}시`;
    }
  }
  return trimmed;
}

/** 동일 지역으로 정규화된 복수 레코드를 JSON 원본 수정 없이 런타임 메모리에서 가중 병합 */
function mergeHistoricalRecords(records: HistoricalRegionRecord[]): HistoricalRegionRecord {
  if (records.length === 1) return records[0];

  const primary = [...records].sort((a, b) => b.totalModels - a.totalModels)[0];
  let totalComplexes = 0;
  let totalModels = 0;
  let closeRateWeighted = 0;
  let avgCompWeighted = 0;
  let avgPriceWeighted = 0;
  let selloutWeighted = 0;
  let selloutModels = 0;
  let remndrWeighted = 0;
  let remndrModels = 0;

  const yearMap = new Map<
    number,
    { complexes: number; models: number; closeW: number; compW: number; priceW: number }
  >();

  for (const r of records) {
    const w = Math.max(1, r.totalModels);
    totalComplexes += r.totalComplexes;
    totalModels += r.totalModels;
    closeRateWeighted += r.overallCloseRate * w;
    avgCompWeighted += r.overallAvgComp * w;
    avgPriceWeighted += r.overallAvgPrice84 * w;
    if (typeof r.avgSelloutMonths === 'number') {
      selloutWeighted += r.avgSelloutMonths * w;
      selloutModels += w;
    }
    if (typeof r.remndrRatio === 'number') {
      remndrWeighted += r.remndrRatio * w;
      remndrModels += w;
    }
    for (const ys of r.yearlyStats || []) {
      const yw = Math.max(1, ys.models);
      const prev = yearMap.get(ys.year) || {
        complexes: 0,
        models: 0,
        closeW: 0,
        compW: 0,
        priceW: 0,
      };
      prev.complexes += ys.complexes;
      prev.models += ys.models;
      prev.closeW += ys.closeRate * yw;
      prev.compW += ys.avgComp * yw;
      prev.priceW += ys.avgPrice84 * yw;
      yearMap.set(ys.year, prev);
    }
  }

  const totalW = Math.max(1, totalModels);
  const mergedYearlyStats: YearlyStat[] = Array.from(yearMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([year, v]) => {
      const yw = Math.max(1, v.models);
      return {
        year,
        complexes: v.complexes,
        models: v.models,
        closeRate: Number((v.closeW / yw).toFixed(1)),
        avgComp: Number((v.compW / yw).toFixed(1)),
        avgPrice84: Math.round(v.priceW / yw),
      };
    });

  let momentumDelta = primary.momentumDelta;
  if (mergedYearlyStats.length >= 2) {
    const latest = mergedYearlyStats[mergedYearlyStats.length - 1];
    const earlier = mergedYearlyStats[0];
    momentumDelta = Number((latest.closeRate - earlier.closeRate).toFixed(1));
  }

  return {
    regionKey: primary.regionKey,
    sido: primary.sido,
    sigungu: normalizeSigunguName(primary.sigungu, primary.sido),
    totalComplexes,
    totalModels,
    overallCloseRate: Number((closeRateWeighted / totalW).toFixed(1)),
    overallAvgComp: Number((avgCompWeighted / totalW).toFixed(1)),
    overallAvgPrice84: Math.round(avgPriceWeighted / totalW),
    avgSelloutMonths:
      selloutModels > 0 ? Number((selloutWeighted / selloutModels).toFixed(1)) : undefined,
    remndrRatio: remndrModels > 0 ? Number((remndrWeighted / remndrModels).toFixed(1)) : undefined,
    momentumDelta,
    yearlyStats: mergedYearlyStats,
  };
}

/**
 * 입력된 지역명(예: '경기도 안성시 원곡면')에 매칭되는
 * 시/군/구 단위 실제 청약홈 2020~2026 이력 데이터 조회 (특례시 등 동일 시/도 범위 통합 병합 포함)
 */
export function findHistoricalRegionStats(
  regionName: string
): HistoricalRegionRecord | null {
  const clean = regionName.trim();
  if (!clean) return null;

  let sidoShort = '';
  for (const [regex, short] of SIDO_SHORT_MAP) {
    if (regex.test(clean)) {
      sidoShort = short;
      break;
    }
  }

  const sigunguMatch = clean.match(/([가-힣]+(?:특례시|시|군|구))/);
  const rawSigungu = sigunguMatch ? sigunguMatch[1] : '';
  const normSigungu = normalizeSigunguName(rawSigungu, sidoShort);

  const allRecords = Object.values(DB.regions || {});

  // 1순위: 동일 시/도 범위 내에서 정규화 시/군/구 매칭 (예: 화성시 + 화성특례시 런타임 통합)
  if (sidoShort && normSigungu) {
    const matched = allRecords.filter(
      (r) =>
        r.sido === sidoShort &&
        normalizeSigunguName(r.sigungu, r.sido) === normSigungu
    );
    if (matched.length > 0) return mergeHistoricalRecords(matched);
  }

  // 2순위: 시/군/구 이름 매칭
  if (normSigungu) {
    const bySigungu = allRecords.filter(
      (r) => normalizeSigunguName(r.sigungu, r.sido) === normSigungu
    );
    if (bySigungu.length > 0) return mergeHistoricalRecords([bySigungu[0]]);
  }

  // 3순위: 시/도 대표 집계(최다 분양 시군구)
  if (sidoShort) {
    const bySido = allRecords
      .filter((r) => r.sido === sidoShort)
      .sort((a, b) => b.totalModels - a.totalModels);
    if (bySido.length > 0) return bySido[0];
  }

  return null;
}

/**
 * 과거 실제 청약홈 이력 기반 정량 점수 합산 보정치 산출
 * - 최근 2개년 시간 감쇠 가중치 + 산단·수주 급반등 지역(창원·청주 등) 감점 면제 게이트 반영
 */
export function getHistoricalScoreAdjustment(rec: HistoricalRegionRecord): {
  priceSupplyDelta: number;
  sentimentDelta: number;
  summaryText: string;
} {
  let priceSupplyDelta = 0;
  let sentimentDelta = 0;

  const sortedYears = [...(rec.yearlyStats || [])].sort((a, b) => a.year - b.year);
  const recent2Y = sortedYears.slice(-2);
  const recentModels = recent2Y.reduce((s, y) => s + y.models, 0);
  const recentCloseRate =
    recentModels > 0
      ? recent2Y.reduce((s, y) => s + y.closeRate * y.models, 0) / recentModels
      : rec.overallCloseRate;
  const recentAvgComp =
    recentModels > 0
      ? recent2Y.reduce((s, y) => s + y.avgComp * y.models, 0) / recentModels
      : rec.overallAvgComp;

  const latestStat = sortedYears[sortedYears.length - 1];
  const prevStat = sortedYears.length >= 2 ? sortedYears[sortedYears.length - 2] : undefined;
  const latestCloseRate = latestStat?.closeRate ?? rec.overallCloseRate;
  const latestDelta = prevStat ? latestCloseRate - prevStat.closeRate : 0;

  // 최근 2개년 표본이 충분하면 최근 마감률 65% + 누적 35% 혼합 평가
  const effectiveCloseRate =
    recentModels >= 5
      ? recentCloseRate * 0.65 + rec.overallCloseRate * 0.35
      : rec.overallCloseRate;

  // 산단 배후·수주 급반등 게이트: 과거 침체기 누적치가 최근 반등 입지를 역감점하지 않도록 방어
  const isTurnaroundSurge =
    (latestCloseRate >= 75 && latestDelta >= 20) ||
    rec.momentumDelta >= 15 ||
    (recentCloseRate >= 70 && recentAvgComp >= 10);

  if (effectiveCloseRate >= 85) {
    priceSupplyDelta += 2;
    sentimentDelta += 2;
  } else if (effectiveCloseRate >= 70) {
    priceSupplyDelta += 1;
    sentimentDelta += 1;
  } else if (effectiveCloseRate < 45) {
    priceSupplyDelta -= 2;
    sentimentDelta -= 2;
  } else if (effectiveCloseRate < 60) {
    priceSupplyDelta -= 1;
    sentimentDelta -= 1;
  }

  if (isTurnaroundSurge) {
    sentimentDelta += 1;
  } else if (rec.momentumDelta <= -15) {
    sentimentDelta -= 1;
  }

  // 완판 소요 개월 수 기반 점수 가감 (단, 반등 급등권은 과거 장기 미분양 잔재 감점 면제)
  const selloutMonths = rec.avgSelloutMonths ?? 4.5;
  if (selloutMonths <= 2.5) {
    priceSupplyDelta += 2;
  } else if (selloutMonths <= 4.5) {
    priceSupplyDelta += 1;
  } else if (!isTurnaroundSurge) {
    if (selloutMonths >= 10) {
      priceSupplyDelta -= 3;
    } else if (selloutMonths >= 7) {
      priceSupplyDelta -= 1;
    }
  }

  // 기존 호출부 허용 상·하한 범위 유지
  priceSupplyDelta = Math.max(-5, Math.min(4, priceSupplyDelta));
  sentimentDelta = Math.max(-3, Math.min(3, sentimentDelta));

  const selloutText = `평균 완판 소요 약 ${selloutMonths}개월${
    rec.remndrRatio !== undefined ? ` (무순위·줍줍 발생 ${rec.remndrRatio}%)` : ''
  }`;
  const recentTag =
    isTurnaroundSurge && latestStat
      ? ` · 최근(${latestStat.year}) 마감률 ${latestCloseRate}% 반등 반영`
      : '';

  const summaryText = `${rec.regionKey} 과거 청약홈 이력(${rec.totalComplexes}개 단지, ${rec.totalModels}개 주택형): 1순위 마감률 ${rec.overallCloseRate}%, 평균 경쟁률 ${rec.overallAvgComp}:1, ${selloutText}, 평균 84㎡ 환산 분양가 ${rec.overallAvgPrice84.toLocaleString('ko-KR')}만 원${recentTag}`;

  return {
    priceSupplyDelta,
    sentimentDelta,
    summaryText,
  };
}

/**
 * 권역별 과거 반등 성공 벤치마크 및 주요 시군구 요약 (후보지 추천 프롬프트용)
 */
export function getHistoricalBenchmarksPrompt(areaScope: string): string {
  const benchmarks = (DB.turnaroundBenchmarks || []).slice(0, 6);
  const all = Object.values(DB.regions || {});

  let scopeFilter: (r: HistoricalRegionRecord) => boolean = () => true;
  if (/수도권 남부|경기/.test(areaScope)) {
    scopeFilter = (r) => r.sido === '경기';
  } else if (/수도권 북부|인천/.test(areaScope)) {
    scopeFilter = (r) => r.sido === '경기' || r.sido === '인천';
  } else if (/충청/.test(areaScope)) {
    scopeFilter = (r) =>
      r.sido === '충남' || r.sido === '충북' || r.sido === '대전' || r.sido === '세종';
  } else if (/부산|울산|경남/.test(areaScope)) {
    scopeFilter = (r) => r.sido === '부산' || r.sido === '울산' || r.sido === '경남';
  } else if (/대구|경북/.test(areaScope)) {
    scopeFilter = (r) => r.sido === '대구' || r.sido === '경북';
  } else if (/호남|광주|전남|전북/.test(areaScope)) {
    scopeFilter = (r) => r.sido === '광주' || r.sido === '전남' || r.sido === '전북';
  } else if (/강원/.test(areaScope)) {
    scopeFilter = (r) => r.sido === '강원';
  } else if (/제주/.test(areaScope)) {
    scopeFilter = (r) => r.sido === '제주';
  }

  const scoped = all
    .filter(scopeFilter)
    .filter((r) => r.totalModels >= 10)
    .sort((a, b) => b.momentumDelta - a.momentumDelta)
    .slice(0, 8);

  const scopedLines = scoped
    .map(
      (r) =>
        `- ${r.regionKey}: ${r.totalComplexes}개 단지, 1순위 마감률 ${r.overallCloseRate}%, 평균 완판 ${r.avgSelloutMonths ?? '-'}개월, 최근 모멘텀 ${r.momentumDelta >= 0 ? `+${r.momentumDelta}` : r.momentumDelta}%p, 평균 84㎡ ${r.overallAvgPrice84.toLocaleString('ko-KR')}만 원`
    )
    .join('\n');

  const benchLines = benchmarks
    .map(
      (b) =>
        `- ${b.regionKey}: 과거 마감률 ${b.pastCloseRate}% → 최근 ${b.recentCloseRate}% (+${b.momentumDelta}%p 반등)`
    )
    .join('\n');

  return `[실제 청약홈 2020~2026 과거 이력 데이터]
- 해당 권역 주요 시/군/구 실데이터:
${scopedLines || '- 데이터 집계 중'}
- 전국 과거 대비 최근 반등 성공 벤치마크:
${benchLines}`;
}
