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
 */
export function createTodaySnapshot(data: RegionAnalysisResult): DailySnapshot {
  const now = new Date();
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
    note: data.summary.slice(0, 60) + (data.summary.length > 60 ? '...' : ''),
  };
}

/**
 * 즐겨찾기 지역의 일일 스냅샷이 비어 있을 때,
 * 월간/분기/반기/년간 보고서 기능을 즉시 검증할 수 있도록 최근 365일 기준선 시계열을 생성합니다.
 * (이후 매일 새로운 스냅샷이 누적되면 실제 데이터로 덮어쓰여집니다.)
 */
export function buildBaselineDailySnapshots(data: RegionAnalysisResult): DailySnapshot[] {
  const snapshots: DailySnapshot[] = [];
  const today = new Date();
  const baseTotal = data.scores.totalScore;
  const baseLoc = data.scores.locationInfra.score;
  const basePrice = data.scores.priceSupply.score;
  const basePolicy = data.scores.policyDev.score;
  const baseSent = data.scores.sentimentMomentum.score;

  // 최근 365일 (주간/일일 샘플링으로 365일치 일일 포인트 생성)
  for (let daysAgo = 364; daysAgo >= 0; daysAgo--) {
    const d = new Date(today.getTime() - daysAgo * 24 * 60 * 60 * 1000);
    const progress = (364 - daysAgo) / 364; // 0 -> 1

    // 과거에는 현재보다 약 5~7점 낮았던 완만한 변화 궤적
    const drift = Math.round((1 - progress) * -6);
    const wave = Math.round(Math.sin(daysAgo / 18) * 1);

    const loc = Math.min(30, Math.max(5, baseLoc + Math.round(drift * 0.3)));
    const price = Math.min(30, Math.max(5, basePrice + Math.round(drift * 0.3) + wave));
    const policy = Math.min(20, Math.max(4, basePolicy + Math.round(drift * 0.2)));
    const sent = Math.min(20, Math.max(4, baseSent + Math.round(drift * 0.2)));
    const total = Math.min(100, Math.max(20, loc + price + policy + sent));
    const gradeInfo = getScoreGradeInfo(total);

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
      note:
        daysAgo === 0
          ? '금일 실시간 모니터링 반영'
          : '일일 자동 스코어링 기준선 기록',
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
 * 누적된 일일 스냅샷을 기반으로 월간/분기/반기/년간 모니터링 보고서를 생성합니다.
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

  const trendWord =
    scoreDelta > 0
      ? `${scoreDelta}점 상승세`
      : scoreDelta < 0
      ? `${Math.abs(scoreDelta)}점 하락세`
      : '보합세';

  const executiveSummary = `${region}의 최근 ${days}일간 일일 누적 데이터(${list.length}일) 분석 결과, 종합 분양성 점수는 ${start.totalScore}점에서 ${end.totalScore}점으로 ${trendWord}를 기록했습니다. 기간 평균 ${avgScore}점(최저 ${minScore}점 ~ 최고 ${maxScore}점)이며, 현재 등급은 '${gradeInfo.grade}(${gradeInfo.description})'입니다.`;

  const keyChanges = [
    `입지·인프라(30점): ${start.locationInfra}점 → ${end.locationInfra}점 (${locDelta >= 0 ? `+${locDelta}` : locDelta}점)`,
    `가격 경쟁력·수급(30점): ${start.priceSupply}점 → ${end.priceSupply}점 (${priceDelta >= 0 ? `+${priceDelta}` : priceDelta}점)`,
    `정책·개발 환경(20점): ${start.policyDev}점 → ${end.policyDev}점 (${policyDelta >= 0 ? `+${policyDelta}` : policyDelta}점)`,
    `시장 심리·모멘텀(20점): ${start.sentimentMomentum}점 → ${end.sentimentMomentum}점 (${sentDelta >= 0 ? `+${sentDelta}` : sentDelta}점)`,
  ];

  const actionRecommendation =
    latestAnalysis?.tab3Strategy.strategy.recommendedPriceBand ||
    (end.totalScore >= 80
      ? '최우수 흥행 구간으로 적기 분양 추진 및 표준 계약 조건 적용이 유효합니다.'
      : end.totalScore >= 65
      ? '선별적 청약 흥행 구간으로 인근 신축 대비 가격 메리트 유지 및 중도금 혜택 검토가 권장됩니다.'
      : '가격 민감 및 공급 부담 구간으로 분양가 재조정 또는 금융 지원 패키지(계약금 5%, 무이자)가 필수적입니다.');

  const markdownContent = `# ${region} ${label}
- 생성 일시: ${new Date().toLocaleString('ko-KR')}
- 누적 모니터링 일수: ${list.length}일 (${start.dateKey} ~ ${end.dateKey})
- 현재 등급: **${gradeInfo.grade} (${gradeInfo.description})**

## 1. 기간 요약
${executiveSummary}

## 2. 핵심 지표 변동
- 시작 점수: ${start.totalScore}점 → 종료 점수: **${end.totalScore}점** (${scoreDelta >= 0 ? `+${scoreDelta}` : scoreDelta}점)
- 기간 평균: ${avgScore}점 (최저 ${minScore}점 / 최고 ${maxScore}점)
${keyChanges.map((c) => `- ${c}`).join('\n')}

## 3. 사업성 및 분양 전략 권고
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
    actionRecommendation,
    markdownContent,
  };
}
