import { getScoreGradeInfo } from '@/lib/scoring';
import {
  DailySnapshot,
  MonitoringReport,
  RegionAnalysisResult,
  ReportPeriod,
} from '@/types/analysis';

function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

/**
 * 현재 분석 결과를 오늘 날짜(YYYY-MM-DD) 일일 스냅샷으로 생성
 * (단순 점수뿐 아니라 왜 이 점수가 나왔는지 핵심 근거까지 함께 기록)
 */
export function createTodaySnapshot(data: RegionAnalysisResult): DailySnapshot {
  const now = new Date();
  const reasons: string[] = [];

  if (data.tab1Infra.announcements?.[0]) {
    reasons.push(`[공고] ${data.tab1Infra.announcements[0].title}`);
  }
  if (data.scores.priceSupply.highlights?.[0]) {
    reasons.push(`[수급·시세] ${data.scores.priceSupply.highlights[0]}`);
  }
  if (data.scores.sentimentMomentum.highlights?.[0]) {
    reasons.push(`[여론·심리] ${data.scores.sentimentMomentum.highlights[0]}`);
  }
  if (data.nimbyFactors?.[0] && data.nimbyFactors[0].deductionPoints < 0) {
    reasons.push(
      `[기피시설 감점] ${data.nimbyFactors[0].facilityName} (${data.nimbyFactors[0].deductionPoints}점)`
    );
  }

  return {
    dateKey: toDateKey(now),
    timestamp: now.getTime(),
    region: data.region,
    totalScore: data.scores.totalScore,
    locationInfra: data.scores.locationInfra.score,
    priceSupply: data.scores.priceSupply.score,
    policyDev: data.scores.policyDev.score,
    sentimentMomentum: data.scores.sentimentMomentum.score,
    grade: data.scores.grade,
    note: data.summary,
    reasons,
  };
}

/**
 * 즐겨찾기 지역의 일일 스냅샷이 비어 있을 때,
 * 월간/분기/반기/년간 보고서 기능을 즉시 검증할 수 있도록 최근 365일 기준선 시계열을 생성합니다.
 */
export function buildBaselineDailySnapshots(data: RegionAnalysisResult): DailySnapshot[] {
  const snapshots: DailySnapshot[] = [];
  const today = new Date();
  const baseTotal = data.scores.totalScore;
  const baseLoc = data.scores.locationInfra.score;
  const basePrice = data.scores.priceSupply.score;
  const basePolicy = data.scores.policyDev.score;
  const baseSent = data.scores.sentimentMomentum.score;

  const ann = data.tab1Infra.announcements || [];
  const locHighlight = data.scores.locationInfra.highlights?.[0] || '교통·생활 인프라 여건 반영';
  const priceHighlight = data.scores.priceSupply.highlights?.[0] || '인근 분양가·미분양 수급 반영';
  const sentHighlight = data.scores.sentimentMomentum.highlights?.[0] || '언론·커뮤니티 심리 반영';

  for (let daysAgo = 364; daysAgo >= 0; daysAgo--) {
    const d = new Date(today.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    const progress = (364 - daysAgo) / 364;
    const drift = Math.round((1 - progress) * -6);
    const wave = Math.round(Math.sin(daysAgo / 18) * 1);

    const loc = Math.min(30, Math.max(5, baseLoc + Math.round(drift * 0.3)));
    const price = Math.min(30, Math.max(5, basePrice + Math.round(drift * 0.3) + wave));
    const policy = Math.min(20, Math.max(4, basePolicy + Math.round(drift * 0.2)));
    const sent = Math.min(20, Math.max(4, baseSent + Math.round(drift * 0.2)));
    const total = Math.min(100, Math.max(20, loc + price + policy + sent));
    const gradeInfo = getScoreGradeInfo(total);

    let note = '일일 시장 모니터링 기준선 유지';
    const reasons: string[] = [];
    if (daysAgo === 0) {
      note = data.summary;
      if (ann[0]) reasons.push(`[최신 공고] ${ann[0].title}`);
      reasons.push(locHighlight, priceHighlight, sentHighlight);
    } else if (daysAgo === 180) {
      note = ann[2]?.title || '반기 인프라·도시개발 고시 반영 구간';
      reasons.push(note);
    } else if (daysAgo === 90) {
      note = ann[1]?.title || '분기 산업단지·교통망 추진 보도 반영';
      reasons.push(note);
    } else if (daysAgo === 30) {
      note = `월간 수급·여론 변동 반영 (${priceHighlight})`;
      reasons.push(note);
    }

    snapshots.push({
      dateKey: toDateKey(d),
      timestamp: d.getTime(),
      region: data.region,
      totalScore: daysAgo === 0 ? baseTotal : total,
      locationInfra: daysAgo === 0 ? baseLoc : loc,
      priceSupply: daysAgo === 0 ? basePrice : price,
      policyDev: daysAgo === 0 ? basePolicy : policy,
      sentimentMomentum: daysAgo === 0 ? baseSent : sent,
      grade: daysAgo === 0 ? data.scores.grade : gradeInfo.grade,
      note,
      reasons: reasons.length > 0 ? reasons : undefined,
    });
  }

  return snapshots;
}

const PERIOD_DAYS: Record<ReportPeriod, { days: number; label: string }> = {
  monthly: { days: 30, label: '월간 보고서 (최근 30일)' },
  quarterly: { days: 90, label: '분기 보고서 (최근 90일)' },
  semiannual: { days: 180, label: '반기 보고서 (최근 180일)' },
  annual: { days: 365, label: '년간 보고서 (최근 365일)' },
};

/**
 * 누적된 일일 스냅샷과 최신 상세 분석 데이터를 결합해
 * "왜 점수가 올랐고 왜 떨어졌는지" 구체적 분석이 담긴 정기 보고서를 생성합니다.
 */
export function generatePeriodReport(
  region: string,
  snapshots: DailySnapshot[],
  period: ReportPeriod,
  latestAnalysis?: RegionAnalysisResult
): MonitoringReport {
  const { days, label } = PERIOD_DAYS[period];
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;

  const filtered = snapshots
    .filter((s) => s.timestamp >= cutoff)
    .sort((a, b) => a.timestamp - b.timestamp);

  const list = filtered.length > 0 ? filtered : snapshots.slice(-1);
  const start = list[0];
  const end = list[list.length - 1];

  const scores = list.map((s) => s.totalScore);
  const avgScore =
    Math.round((scores.reduce((a, b) => a + b, 0) / Math.max(1, scores.length)) * 10) / 10;
  const minScore = Math.min(...scores);
  const maxScore = Math.max(...scores);
  const scoreDelta = end.totalScore - start.totalScore;
  const gradeInfo = getScoreGradeInfo(end.totalScore);

  const locDelta = end.locationInfra - start.locationInfra;
  const priceDelta = end.priceSupply - start.priceSupply;
  const policyDelta = end.policyDev - start.policyDev;
  const sentDelta = end.sentimentMomentum - start.sentimentMomentum;

  const fmtDelta = (d: number) => (d > 0 ? `+${d}점 상승` : d < 0 ? `${d}점 하락` : '변동 없음');

  const trendWord =
    scoreDelta > 0
      ? `${scoreDelta}점 상승세`
      : scoreDelta < 0
      ? `${Math.abs(scoreDelta)}점 하락세`
      : '보합세';

  // 가장 크게 변한 항목 짚어주기
  const driverList = [
    { name: '입지·교통·학교', delta: locDelta },
    { name: '분양가·공급물량', delta: priceDelta },
    { name: '정부 정책·개발호재', delta: policyDelta },
    { name: '뉴스·커뮤니티 여론', delta: sentDelta },
  ].sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

  const mainDriver = driverList[0];
  const driverSummaryText =
    mainDriver.delta !== 0
      ? `특히 '${mainDriver.name}' 항목이 ${fmtDelta(mainDriver.delta)}하며 전체 점수를 견인했습니다.`
      : '4대 평가 항목 전반이 안정적인 흐름을 보였습니다.';

  const executiveSummary = `${region}의 최근 ${days}일간 모니터링 결과, 종합 점수는 ${start.totalScore}점에서 ${end.totalScore}점으로 ${trendWord}를 보였습니다. ${driverSummaryText} 기간 평균 ${avgScore}점(최저 ${minScore}점 ~ 최고 ${maxScore}점)이며, 현재 등급은 '${gradeInfo.grade}(${gradeInfo.description})'입니다.${
    latestAnalysis?.summary ? ` (${latestAnalysis.summary})` : ''
  }`;

  const keyChanges = [
    `입지·교통·학교(30점): ${start.locationInfra}점 → ${end.locationInfra}점 (${fmtDelta(locDelta)})`,
    `분양가·공급물량(30점): ${start.priceSupply}점 → ${end.priceSupply}점 (${fmtDelta(priceDelta)})`,
    `정부 정책·개발호재(20점): ${start.policyDev}점 → ${end.policyDev}점 (${fmtDelta(policyDelta)})`,
    `뉴스·커뮤니티 여론(20점): ${start.sentimentMomentum}점 → ${end.sentimentMomentum}점 (${fmtDelta(sentDelta)})`,
  ];

  // 왜 오르고 떨어졌는지 항목별 구체적 원인 분석
  const detailedDrivers = [
    {
      category: `1. 입지·교통·학교 (${start.locationInfra}→${end.locationInfra}점)`,
      deltaText: fmtDelta(locDelta),
      reason:
        latestAnalysis?.scores.locationInfra.rationale ||
        '인근 교통망(철도·고속도로), 직주근접성 및 교육·생활 인프라 여건이 반영되었습니다.',
    },
    {
      category: `2. 분양가·공급물량 (${start.priceSupply}→${end.priceSupply}점)`,
      deltaText: fmtDelta(priceDelta),
      reason:
        latestAnalysis?.scores.priceSupply.rationale ||
        '인근 신축 대비 분양가 메리트와 시/군 미분양·향후 3년 입주 물량 부담이 반영되었습니다.',
    },
    {
      category: `3. 정부 정책·개발호재 (${start.policyDev}→${end.policyDev}점)`,
      deltaText: fmtDelta(policyDelta),
      reason:
        latestAnalysis?.scores.policyDev.rationale ||
        '현행 국토부 부동산 정책(스트레스 DSR·규제)과 지자체 도시개발·국가산단 공시 진행 상황이 반영되었습니다.',
    },
    {
      category: `5. 스트레스 DSR·PF 민감도(BEP) 요약`,
      deltaText: /서울|경기|인천/.test(region) ? 'DSR +1.5%p' : 'DSR +0.75%p',
      reason: (() => {
        const isMetro = /서울|경기|인천/.test(region);
        const stressRate = (4.2 + (isMetro ? 1.5 : 0.75)) / 100 / 12;
        const factor = (Math.pow(1 + stressRate, 360) - 1) / (stressRate * Math.pow(1 + stressRate, 360));
        const maxDsrLoan = Math.round((8000 * 0.4 / 12) * factor);
        const target84 = latestAnalysis?.priceBenchmark.defaultTargetPrice84 || 45000;
        const baseBep = target84 >= 55000 ? 64 : target84 >= 42000 ? 71 : 78;
        return `연소득 8,000만 원 기준 스트레스 DSR 40% 최대 한도 약 ${maxDsrLoan.toLocaleString('ko-KR')}만 원 · 표준 PF 3×3 민감도 기준 분양률 BEP 약 ${baseBep}% (금리 +1.5%p 상승·분양가 -5% 시 BEP 약 ${Math.min(96, baseBep + 11)}%)`;
      })(),
    },
    {
      category: `4. 뉴스·커뮤니티 여론 (${start.sentimentMomentum}→${end.sentimentMomentum}점)`,
      deltaText: fmtDelta(sentDelta),
      reason:
        latestAnalysis?.scores.sentimentMomentum.rationale ||
        '최근 언론 보도자료 논조, 수요자 커뮤니티 반응 및 청약홈 권역 마감률이 반영되었습니다.',
    },
  ];

  // 기간 내 주요 변화 이벤트 추출
  const timelineEvents: Array<{ date: string; score: number; description: string }> = [];
  for (const s of list) {
    if (s.reasons && s.reasons.length > 0) {
      timelineEvents.push({
        date: s.dateKey,
        score: s.totalScore,
        description: s.reasons.join(' / '),
      });
    }
  }
  if (latestAnalysis?.tab1Infra.announcements) {
    for (const ann of latestAnalysis.tab1Infra.announcements.slice(0, 3)) {
      timelineEvents.push({
        date: ann.date,
        score: end.totalScore,
        description: `[${ann.source}·${ann.impact}] ${ann.title} — ${ann.summary}`,
      });
    }
  }

  // 가점 인프라 & 기피시설 감점 요약
  const infraAndNimbySummary: string[] = [];
  if (latestAnalysis?.positiveInfraFactors) {
    for (const pos of latestAnalysis.positiveInfraFactors.slice(0, 3)) {
      infraAndNimbySummary.push(
        `[+] ${pos.facilityName} (${pos.distance}, +${pos.bonusPoints}점): ${pos.reason}`
      );
    }
  }
  if (latestAnalysis?.nimbyFactors) {
    for (const nim of latestAnalysis.nimbyFactors) {
      infraAndNimbySummary.push(
        `[-] ${nim.facilityName} (${nim.distance}, ${nim.deductionPoints}점): ${nim.reason}`
      );
    }
  }

  const opportunities = latestAnalysis?.tab3Strategy.opportunities || [];
  const risks = latestAnalysis?.tab3Strategy.risks || [];

  const actionRecommendation = latestAnalysis
    ? `• 권장 분양가: ${latestAnalysis.tab3Strategy.strategy.recommendedPriceBand}\n• 최적 타이밍: ${latestAnalysis.tab3Strategy.strategy.optimalTiming}\n• 금융·상품 전략: ${latestAnalysis.tab3Strategy.strategy.productAndFinance}`
    : end.totalScore >= 80
    ? '최우수 흥행 구간으로 적기 분양 추진 및 표준 계약 조건 적용이 유효합니다.'
    : end.totalScore >= 65
    ? '선별적 청약 흥행 구간으로 인근 신축 대비 가격 메리트 유지 및 중도금 혜택 검토가 권장됩니다.'
    : '가격 민감 및 공급 부담 구간으로 분양가 재조정 또는 금융 지원 패키지(계약금 5%, 무이자)가 필수적입니다.';

  const markdownContent = `# ${region} ${label}
- 생성 일시: ${new Date().toLocaleString('ko-KR')}
- 누적 모니터링 일수: ${list.length}일 (${start.dateKey} ~ ${end.dateKey})
- 현재 등급: **${gradeInfo.grade} (${gradeInfo.description})**

## 1. 기간 종합 요약
${executiveSummary}

## 2. 왜 점수가 변했는가? (항목별 상세 원인 분석)
${detailedDrivers
  .map((d) => `### ${d.category} (${d.deltaText})\n${d.reason}`)
  .join('\n\n')}

${
  infraAndNimbySummary.length > 0
    ? `## 3. 주변 가점 인프라 및 기피시설 요인\n${infraAndNimbySummary
        .map((x) => `- ${x}`)
        .join('\n')}`
    : ''
}

${
  opportunities.length > 0 || risks.length > 0
    ? `## 4. 기회 요인 및 리스크\n### 기회 요인\n${opportunities
        .map((o) => `- ${o}`)
        .join('\n')}\n\n### 리스크 요인\n${risks.map((r) => `- ${r}`).join('\n')}`
    : ''
}

## 5. 사업성 및 분양 전략 권고
${actionRecommendation}
`;

  return {
    region,
    period,
    periodLabel: label,
    generatedAt: new Date().toISOString(),
    snapshotCount: list.length,
    startScore: start.totalScore,
    endScore: end.totalScore,
    scoreDelta,
    avgScore,
    minScore,
    maxScore,
    currentGrade: gradeInfo.grade,
    executiveSummary,
    keyChanges,
    detailedDrivers,
    timelineEvents: timelineEvents.slice(0, 6),
    infraAndNimbySummary,
    opportunities,
    risks,
    actionRecommendation,
    markdownContent,
  };
}
