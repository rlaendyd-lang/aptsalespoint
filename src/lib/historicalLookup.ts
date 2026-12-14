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

/**
 * 입력된 지역명(예: '경기도 안성시 원곡면')에 매칭되는
 * 시/군/구 단위 실제 청약홈 2020~2026 이력 데이터 조회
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

  const sigunguMatch = clean.match(/([가-힣]+[시군구])/);
  const sigungu = sigunguMatch ? sigunguMatch[1] : '';

  const allRecords = Object.values(DB.regions || {});

  // 1순위: 시/도 + 시/군/구 정확 매칭
  if (sidoShort && sigungu) {
    const exact = allRecords.find(
      (r) => r.sido === sidoShort && r.sigungu === sigungu
    );
    if (exact) return exact;
  }

  // 2순위: 시/군/구 이름 매칭
  if (sigungu) {
    const bySigungu = allRecords.find((r) => r.sigungu === sigungu);
    if (bySigungu) return bySigungu;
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
 * - 최근 마감률, 평균 경쟁률, 과거 대비 모멘텀 개선폭을 점수에 반영
 */
export function getHistoricalScoreAdjustment(rec: HistoricalRegionRecord): {
  priceSupplyDelta: number;
  sentimentDelta: number;
  summaryText: string;
} {
  let priceSupplyDelta = 0;
  let sentimentDelta = 0;

  if (rec.overallCloseRate >= 85) {
    priceSupplyDelta += 2;
    sentimentDelta += 2;
  } else if (rec.overallCloseRate >= 70) {
    priceSupplyDelta += 1;
    sentimentDelta += 1;
  } else if (rec.overallCloseRate < 45) {
    priceSupplyDelta -= 2;
    sentimentDelta -= 2;
  } else if (rec.overallCloseRate < 60) {
    priceSupplyDelta -= 1;
    sentimentDelta -= 1;
  }

  if (rec.momentumDelta >= 15) sentimentDelta += 1;
  else if (rec.momentumDelta <= -15) sentimentDelta -= 1;

  // 완판 소요 개월 수 기반 점수 가감 (단기 완판 가점 / 장기 미분양 감점)
  const selloutMonths = rec.avgSelloutMonths ?? 4.5;
  if (selloutMonths <= 2.5) {
    priceSupplyDelta += 2;
  } else if (selloutMonths <= 4.5) {
    priceSupplyDelta += 1;
  } else if (selloutMonths >= 10) {
    priceSupplyDelta -= 3;
  } else if (selloutMonths >= 7) {
    priceSupplyDelta -= 1;
  }

  const selloutText = `평균 완판 소요 약 ${selloutMonths}개월${
    rec.remndrRatio !== undefined ? ` (무순위·줍줍 발생 ${rec.remndrRatio}%)` : ''
  }`;

  const summaryText = `${rec.regionKey} 과거 청약홈 이력(${rec.totalComplexes}개 단지, ${rec.totalModels}개 주택형): 1순위 마감률 ${rec.overallCloseRate}%, 평균 경쟁률 ${rec.overallAvgComp}:1, ${selloutText}, 평균 84㎡ 환산 분양가 ${rec.overallAvgPrice84.toLocaleString('ko-KR')}만 원`;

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
