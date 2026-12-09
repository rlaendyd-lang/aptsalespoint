import { findHistoricalRegionStats } from '@/lib/historicalLookup';
import { getScoreGradeInfo } from '@/lib/scoring';
import { HalfYearTrajectoryPoint, RegionAnalysisResult, ScoreGrade } from '@/types/analysis';

function formatYearMonth(baseDate: Date, monthOffset: number): string {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth() + monthOffset, 1);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatOffsetLabel(monthOffset: number): string {
  if (monthOffset === 0) return '현재';
  const years = monthOffset / 12;
  if (Number.isInteger(years)) {
    return years > 0 ? `+${years}년` : `${years}년`;
  }
  const absM = Math.abs(monthOffset);
  if (absM < 12) {
    return monthOffset > 0 ? `+${absM}개월` : `-${absM}개월`;
  }
  return monthOffset > 0 ? `+${years.toFixed(1)}년` : `${years.toFixed(1)}년`;
}

/**
 * 지역 분석 데이터를 기반으로 과거 5년(-60m) ~ 현재(0m) ~ 미래 5년(+60m)까지
 * 6개월 단위 21개 시점의 점수 변화 및 미래 예측 궤적을 생성합니다.
 */
export function buildFiveYearTimelineAndForecast(
  data: RegionAnalysisResult,
  baseDate: Date = new Date()
): HalfYearTrajectoryPoint[] {
  const curLoc = data.scores.locationInfra.score;
  const curPrice = data.scores.priceSupply.score;
  const curPolicy = data.scores.policyDev.score;
  const curSent = data.scores.sentimentMomentum.score;
  const curTotal = data.scores.totalScore;

  // 공급 추세 분석 (마지막 연도 입주물량이 첫해보다 줄어들면 수급 개선)
  const supply = data.tab2Market.supplyForecast || [];
  const firstSupply = supply[0]?.households ?? 2000;
  const lastSupply = supply[supply.length - 1]?.households ?? 1800;
  const supplyImproving = lastSupply < firstSupply;

  // 미분양 추세 분석
  const unsold = data.tab2Market.unsoldStats || [];
  const unsoldFirst = unsold[0]?.count ?? 1000;
  const unsoldLast = unsold[unsold.length - 1]?.count ?? 900;
  const unsoldDecreasing = unsoldLast < unsoldFirst;

  // 인프라 평균 진척률
  const avgInfraProgress =
    data.tab1Infra.infraItems.length > 0
      ? data.tab1Infra.infraItems.reduce((acc, i) => acc + i.progressPercent, 0) /
        data.tab1Infra.infraItems.length
      : 50;

  // 공고/인프라 이벤트 텍스트 풀
  const pastAnnouncements = data.tab1Infra.announcements || [];
  const infraNames = data.tab1Infra.infraItems.map((i) => i.name);

  // 해당 시/군/구 실제 과거 청약홈 연도별 이력 조회 (2020~2026)
  const histRecord = findHistoricalRegionStats(data.region);
  const histByYear = new Map<number, { closeRate: number; avgComp: number; complexes: number }>();
  if (histRecord) {
    for (const y of histRecord.yearlyStats) {
      histByYear.set(y.year, y);
    }
  }

  const points: HalfYearTrajectoryPoint[] = [];

  for (let offset = -60; offset <= 60; offset += 6) {
    const yearMonth = formatYearMonth(baseDate, offset);
    const pointYear = Number(yearMonth.slice(0, 4));
    const label = formatOffsetLabel(offset);

    if (offset < 0) {
      // 과거 5년: 실제 청약홈 연도별 데이터가 있으면 해당 연도 마감률·경쟁률을 합산 반영
      const stepsBack = Math.abs(offset) / 6; // 1 ~ 10
      const locDelta = Math.round(stepsBack * (avgInfraProgress > 60 ? 0.55 : 0.35));
      const policyDelta = Math.round(stepsBack * (curPolicy >= 14 ? 0.45 : 0.25));
      const priceDelta = unsoldDecreasing
        ? Math.round(stepsBack * 0.25)
        : -Math.round(stepsBack * 0.2);
      let sentDelta = Math.round(stepsBack * 0.3);

      const realYearStat = histByYear.get(pointYear);
      if (realYearStat && realYearStat.complexes > 0) {
        // 해당 연도 실제 1순위 마감률에 따른 과거 점수 실데이터 보정
        const realBoost =
          realYearStat.closeRate >= 85
            ? 3
            : realYearStat.closeRate >= 65
            ? 1
            : realYearStat.closeRate < 45
            ? -3
            : -1;
        sentDelta -= realBoost;
      }

      const loc = Math.max(5, Math.min(30, curLoc - locDelta));
      const policy = Math.max(4, Math.min(20, curPolicy - policyDelta));
      const price = Math.max(5, Math.min(30, curPrice - priceDelta));
      const sent = Math.max(4, Math.min(20, curSent - sentDelta));
      const total = Math.min(100, Math.max(20, loc + price + policy + sent));

      let catalyst = realYearStat
        ? `[청약홈 실데이터 ${pointYear}년] ${realYearStat.complexes}개 단지 분양 · 1순위 마감률 ${realYearStat.closeRate}% · 평균 ${realYearStat.avgComp}:1`
        : '기초 생활권 및 시장 시세 형성기';
      if (!realYearStat) {
        if (offset === -48) {
          catalyst = infraNames[0]
            ? `${infraNames[0]} 초기 계획 검토 및 타당성 조사`
            : '광역 교통·산업 인프라 초기 검토';
        } else if (offset === -36) {
          catalyst = pastAnnouncements[3]?.title || '지자체 도시기본계획 및 개발 검토 반영';
        } else if (offset === -24) {
          catalyst = pastAnnouncements[2]?.title || '도시개발·기반시설 정비 고시 반영';
        } else if (offset === -12) {
          catalyst = pastAnnouncements[1]?.title || '핵심 산업·교통 인프라 착공 및 보도자료 확산';
        } else if (offset === -6) {
          catalyst = pastAnnouncements[0]?.title || '최근 공고 및 주변 분양가 비교 심리 반영';
        }
      }

      points.push({
        label,
        monthOffset: offset,
        yearMonth,
        phase: 'past',
        totalScore: total,
        locationInfra: loc,
        priceSupply: price,
        policyDev: policy,
        sentimentMomentum: sent,
        catalyst,
      });
    } else if (offset === 0) {
      points.push({
        label,
        monthOffset: 0,
        yearMonth,
        phase: 'current',
        totalScore: curTotal,
        locationInfra: curLoc,
        priceSupply: curPrice,
        policyDev: curPolicy,
        sentimentMomentum: curSent,
        catalyst: '현재 실시간 수집 데이터 기준 종합 스코어',
      });
    } else {
      // 미래 6개월 ~ +5년(+60개월) 예측
      const stepsForward = offset / 6; // 1 ~ 10
      const forecast5Y = data.forecast5Y;

      let loc = curLoc;
      let price = curPrice;
      let policy = curPolicy;
      let sent = curSent;
      let total = curTotal;

      if (forecast5Y && Number.isFinite(forecast5Y.targetScore)) {
        // AI 5년 예측 목표 점수(예: 국가산단·교통망·수급 해소 반영)로 부드럽게 수렴
        const clampedTarget = Math.min(96, Math.max(20, Math.round(forecast5Y.targetScore)));
        const progress = stepsForward / 10;
        // 중반(2~4년차)에 인프라·정책 반영이 가속되는 부드러운 곡선 적용
        const eased = stepsForward === 10 ? 1 : Math.pow(progress, 0.92);
        const targetTotal = Math.round(curTotal + (clampedTarget - curTotal) * eased);
        const delta = targetTotal - curTotal;

        // 4대 항목 상한(30/30/20/20) 및 하한(5/5/4/4) 내에서 변화량 비례 배분
        const caps = [
          { key: 'loc', cur: curLoc, min: 5, max: 30, weight: 0.34 },
          { key: 'price', cur: curPrice, min: 5, max: 30, weight: 0.24 },
          { key: 'policy', cur: curPolicy, min: 4, max: 20, weight: 0.24 },
          { key: 'sent', cur: curSent, min: 4, max: 20, weight: 0.18 },
        ];

        const rooms = caps.map((c) =>
          delta >= 0 ? Math.max(0, c.max - c.cur) * c.weight : Math.max(0, c.cur - c.min) * c.weight
        );
        const roomSum = rooms.reduce((acc, r) => acc + r, 0);

        const nextVals = caps.map((c, idx) => {
          if (roomSum <= 0 || delta === 0) return c.cur;
          const shift = Math.round((delta * rooms[idx]) / roomSum);
          return Math.min(c.max, Math.max(c.min, c.cur + shift));
        });

        // 반올림 오차를 상한/하한 여유가 남은 항목에 보정하여 합계 일치
        let diff = targetTotal - nextVals.reduce((a, b) => a + b, 0);
        while (diff !== 0) {
          let adjusted = false;
          for (let i = 0; i < caps.length && diff !== 0; i++) {
            if (diff > 0 && nextVals[i] < caps[i].max) {
              nextVals[i] += 1;
              diff -= 1;
              adjusted = true;
            } else if (diff < 0 && nextVals[i] > caps[i].min) {
              nextVals[i] -= 1;
              diff += 1;
              adjusted = true;
            }
          }
          if (!adjusted) break;
        }

        [loc, price, policy, sent] = nextVals;
        total = loc + price + policy + sent;
      } else {
        // fallback: 기존 점진적 변화 로직
        const infraBoost =
          avgInfraProgress < 85
            ? Math.min(5, Math.round(stepsForward * 0.45))
            : Math.min(2, Math.round(stepsForward * 0.2));
        const supplyShift = supplyImproving
          ? Math.min(5, Math.round(stepsForward * 0.45))
          : -Math.min(3, Math.round(stepsForward * 0.25));
        const policyShift =
          stepsForward <= 6
            ? Math.min(3, Math.round(stepsForward * 0.4))
            : Math.max(1, 3 - Math.round((stepsForward - 6) * 0.3));
        const sentShift = supplyImproving
          ? Math.min(3, Math.round(stepsForward * 0.3))
          : Math.round(stepsForward * 0.1);

        loc = Math.min(30, Math.max(5, curLoc + infraBoost));
        price = Math.min(30, Math.max(5, curPrice + supplyShift));
        policy = Math.min(20, Math.max(4, curPolicy + policyShift));
        sent = Math.min(20, Math.max(4, curSent + sentShift));
        total = Math.min(100, Math.max(20, loc + price + policy + sent));
      }

      let catalyst = '';
      if (offset === 60 && forecast5Y?.catalyst) {
        catalyst = forecast5Y.catalyst;
      } else if (offset <= 12) {
        catalyst = supplyImproving
          ? '인근 잔여 물량 순차 소진 및 인프라 공정률 상승 구간'
          : '단기 입주 물량 소화 및 분양가 민감도 지속 구간';
      } else if (offset <= 36) {
        catalyst = infraNames[0]
          ? `${infraNames[0]} 가시화 및 ${supplyImproving ? '신규 공급 감소에 따른 수급 정상화' : '공급 균형 탐색'}`
          : '핵심 인프라 단계별 개통·준공 효과 반영';
      } else {
        catalyst =
          forecast5Y?.catalyst ||
          '중장기 산업·교통 인프라 정착 및 배후 주거 수요 성숙기 전망';
      }

      points.push({
        label,
        monthOffset: offset,
        yearMonth,
        phase: 'forecast',
        totalScore: total,
        locationInfra: loc,
        priceSupply: price,
        policyDev: policy,
        sentimentMomentum: sent,
        catalyst,
      });
    }
  }

  return points;
}

/**
 * 사용자가 선택한 특정 미래 연도/월(YYYY-MM)에 대한 보간 예측 점수 산출
 */
export function predictScoreForTargetDate(
  timeline: HalfYearTrajectoryPoint[],
  targetYear: number,
  targetMonth: number,
  baseDate: Date = new Date()
): {
  yearMonth: string;
  monthOffset: number;
  totalScore: number;
  grade: ScoreGrade;
  gradeDescription: string;
  locationInfra: number;
  priceSupply: number;
  policyDev: number;
  sentimentMomentum: number;
  catalyst: string;
} {
  const rawOffset =
    (targetYear - baseDate.getFullYear()) * 12 + (targetMonth - (baseDate.getMonth() + 1));
  const clampedOffset = Math.min(60, Math.max(-60, rawOffset));

  // 가장 가까운 6개월 포인트 또는 선형 보간
  let lower = timeline[0];
  let upper = timeline[timeline.length - 1];

  for (let i = 0; i < timeline.length - 1; i++) {
    if (
      clampedOffset >= timeline[i].monthOffset &&
      clampedOffset <= timeline[i + 1].monthOffset
    ) {
      lower = timeline[i];
      upper = timeline[i + 1];
      break;
    }
  }

  const span = upper.monthOffset - lower.monthOffset || 1;
  const ratio = (clampedOffset - lower.monthOffset) / span;

  const lerp = (a: number, b: number) => Math.round(a + (b - a) * ratio);

  const locationInfra = lerp(lower.locationInfra, upper.locationInfra);
  const priceSupply = lerp(lower.priceSupply, upper.priceSupply);
  const policyDev = lerp(lower.policyDev, upper.policyDev);
  const sentimentMomentum = lerp(lower.sentimentMomentum, upper.sentimentMomentum);
  const totalScore = Math.min(100, Math.max(0, locationInfra + priceSupply + policyDev + sentimentMomentum));
  const gradeInfo = getScoreGradeInfo(totalScore);

  return {
    yearMonth: `${targetYear}.${String(targetMonth).padStart(2, '0')}`,
    monthOffset: clampedOffset,
    totalScore,
    grade: gradeInfo.grade,
    gradeDescription: gradeInfo.description,
    locationInfra,
    priceSupply,
    policyDev,
    sentimentMomentum,
    catalyst: ratio >= 0.5 ? upper.catalyst : lower.catalyst,
  };
}
