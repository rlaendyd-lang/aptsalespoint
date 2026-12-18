import { findHistoricalRegionStats } from '@/lib/historicalLookup';
import { getPolicyContextForYear, getPolicyTierForYear } from '@/lib/policyTimeline';
import { getScoreGradeInfo } from '@/lib/scoring';
import { HalfYearTrajectoryPoint, RegionAnalysisResult, ScoreGrade } from '@/types/analysis';

function formatYearMonth(baseDate: Date, monthOffset: number): string {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth() + monthOffset, 1);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** 문자열에서 2020~2035 범위의 연도 추출 */
function extractTargetYears(text: string): number[] {
  const matches = text.match(/20[23][0-9]/g);
  if (!matches) return [];
  return Array.from(new Set(matches.map((y) => Number(y)))).filter(
    (y) => y >= 2020 && y <= 2035
  );
}

/** 시점 키워드와 가장 잘 맞는 검색 출처 선택 (매칭 실패 시 무관한 출처 강제 할당 방지) */
function pickMatchingSource(
  sources: Array<{ title: string; url: string }> | undefined,
  keywords: string[]
): { title: string; url: string } | undefined {
  if (!sources || sources.length === 0) return undefined;
  const lowerKeys = keywords
    .map((k) => k.trim().toLowerCase())
    .filter((k) => k.length >= 2);
  if (lowerKeys.length === 0) return undefined;

  for (const src of sources) {
    const hay = `${src.title} ${src.url}`.toLowerCase();
    if (lowerKeys.some((k) => hay.includes(k))) {
      return src;
    }
  }
  return undefined;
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
 * 지역 분석 데이터를 기반으로 과거 10년(-120m) ~ 현재(0m) ~ 미래 10년(+120m)까지
 * 6개월 단위 41개 시점의 점수 변화 및 미래 예측 궤적을 생성합니다.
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

  // 공급 추세 분석 (빈 배열·NaN 방어 + 중간 연도 입주 피크 스파이크 검사)
  const supply = (data.tab2Market.supplyForecast || []).filter(
    (s) => Number.isFinite(s.households) && s.households >= 0
  );
  const supplyAvg =
    supply.length > 0
      ? supply.reduce((acc, s) => acc + s.households, 0) / supply.length
      : 2000;
  const supplyPeak =
    supply.length > 0 ? Math.max(...supply.map((s) => s.households)) : 2000;
  const lastSupply = supply[supply.length - 1]?.households ?? supplyAvg;
  const hasMidSupplySpike = supplyAvg > 0 && supplyPeak > supplyAvg * 1.45;
  const supplyImproving =
    supply.length >= 2 && lastSupply < supplyAvg && !hasMidSupplySpike && lastSupply > 0;

  // 미분양 추세 분석 (평균 대비 말기 감소 여부)
  const unsold = (data.tab2Market.unsoldStats || []).filter(
    (u) => Number.isFinite(u.count) && u.count >= 0
  );
  const unsoldAvg =
    unsold.length > 0
      ? unsold.reduce((acc, u) => acc + u.count, 0) / unsold.length
      : 1000;
  const unsoldLast = unsold[unsold.length - 1]?.count ?? unsoldAvg;
  const unsoldDecreasing = unsold.length >= 2 && unsoldLast < unsoldAvg;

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

  // 미래 20개 시점(6개월~120개월, +10년)의 연도별 실제 인프라·공고·입주물량 이벤트 사전 매핑
  const infraItems = data.tab1Infra.infraItems || [];
  const sources = data.sources || [];
  const supplyByYear = new Map<number, { households: number; appropriateDemand: number }>();
  for (const s of supply) {
    const yrs = extractTargetYears(s.year);
    for (const y of yrs) {
      supplyByYear.set(y, {
        households: s.households,
        appropriateDemand: s.appropriateDemand,
      });
    }
  }

  interface FutureStepMeta {
    offset: number;
    pointYear: number;
    weight: number;
    shockDelta: number;
    milestoneTag: string;
    catalyst: string;
    source?: { title: string; url: string };
  }

  const isMetro = /서울|경기|인천/.test(data.region);
  const policyTier = /강남|서초|송파|용산/.test(data.region)
    ? 'regulated_core'
    : isMetro
    ? 'metro_non_regulated'
    : 'non_metro';
  void policyTier;

  const futureMetas: FutureStepMeta[] = [];
  for (let offset = 6; offset <= 120; offset += 6) {
    const ym = formatYearMonth(baseDate, offset);
    const pointYear = Number(ym.slice(0, 4));

    // 해당 연도에 걸리는 인프라 착공/준공 일정 찾기
    const matchedInfra = infraItems.filter((item) =>
      extractTargetYears(`${item.timeline} ${item.description}`).includes(pointYear)
    );
    // 해당 연도에 걸리는 공고 찾기
    const matchedAnn = pastAnnouncements.filter((ann) =>
      extractTargetYears(`${ann.date} ${ann.title} ${ann.summary}`).includes(pointYear)
    );
    const matchedSupply = supplyByYear.get(pointYear);

    let weight = 0.75; // 기본 시간 경과분
    let shockDelta = 0;
    let milestoneTag = '중장기 추세';
    let catalyst = '';
    const kwPool: string[] = [data.region];

    if (matchedInfra.length > 0) {
      weight += 1.65 * Math.min(2, matchedInfra.length);
      milestoneTag = '인프라 개통·준공';
      const primaryInfra = matchedInfra[0];
      kwPool.push(primaryInfra.name, primaryInfra.category);
      catalyst = `[${pointYear}년 일정] ${primaryInfra.name} (${primaryInfra.timeline}) 반영`;
      if (matchedInfra.length > 1) {
        catalyst += ` 외 ${matchedInfra.length - 1}건`;
      }
    }

    if (matchedSupply) {
      const ratio =
        matchedSupply.appropriateDemand > 0
          ? matchedSupply.households / matchedSupply.appropriateDemand
          : 1;
      if (ratio >= 1.25) {
        weight = Math.max(0.2, weight - 0.55);
        shockDelta -= Math.min(3, Math.max(1, Math.round((ratio - 1.1) * 4)));
        if (!catalyst) {
          milestoneTag = '입주 물량 부담';
          catalyst = `[${pointYear}년 수급] 입주 ${matchedSupply.households.toLocaleString('ko-KR')}세대 (적정 수요 대비 공급 과잉 구간)`;
        } else {
          catalyst += ` · 입주 ${matchedSupply.households.toLocaleString('ko-KR')}세대 소화 구간`;
        }
      } else if (ratio <= 0.9) {
        weight += 0.9;
        if (!catalyst) {
          milestoneTag = '입주 물량 해소';
          catalyst = `[${pointYear}년 수급] 입주 ${matchedSupply.households.toLocaleString('ko-KR')}세대 (공급 감소로 수급 개선)`;
        } else {
          catalyst += ` · 공급 감소 수급 개선`;
        }
      }
    }

    if (!catalyst && matchedAnn.length > 0) {
      const ann = matchedAnn[0];
      weight += ann.impact === '긍정' ? 1.1 : ann.impact === '부정' ? -0.3 : 0.4;
      if (ann.impact === '부정') shockDelta -= 1.5;
      milestoneTag = '공고·고시';
      kwPool.push(ann.source, ann.title);
      catalyst = `[${ann.source}] ${ann.title}`;
    }

    if (!catalyst) {
      if (offset === 60 && data.forecast5Y?.catalyst) {
        milestoneTag = '5년 목표 도달';
        catalyst = data.forecast5Y.catalyst;
      } else if (offset === 120 && data.forecast10Y?.catalyst) {
        milestoneTag = '10년 장기 목표';
        catalyst = data.forecast10Y.catalyst;
      } else if (offset <= 12) {
        milestoneTag = supplyImproving ? '수급 정상화' : '단기 물량 소화';
        catalyst = supplyImproving
          ? '인근 잔여 물량 순차 소진 및 인프라 공정률 상승 구간'
          : '단기 입주 물량 소화 및 분양가 민감도 지속 구간';
      } else if (offset <= 36) {
        milestoneTag = '인프라 가시화';
        catalyst = infraNames[0]
          ? `${infraNames[0]} 추진 가시화 및 ${supplyImproving ? '신규 공급 감소' : '공급 균형 탐색'}`
          : '핵심 인프라 단계별 공정 진척 반영';
      } else if (offset <= 60) {
        milestoneTag = '배후 수요 성숙';
        catalyst =
          data.forecast5Y?.catalyst ||
          '중장기 산업·교통 인프라 정착 및 배후 주거 수요 성숙기 전망';
      } else {
        milestoneTag = '10년 장기 성장';
        catalyst =
          data.forecast10Y?.catalyst ||
          '2035/2040 도시기본계획 및 광역교통망 정착에 따른 장기 주거지 성숙 구간';
      }
    } else if (offset === 60 && data.forecast5Y?.catalyst) {
      catalyst = `${catalyst} · ${data.forecast5Y.catalyst}`;
    } else if (offset === 120 && data.forecast10Y?.catalyst) {
      catalyst = `${catalyst} · ${data.forecast10Y.catalyst}`;
    }

    futureMetas.push({
      offset,
      pointYear,
      weight: Math.max(0.2, weight),
      shockDelta,
      milestoneTag,
      catalyst,
      source: pickMatchingSource(sources, kwPool),
    });
  }

  const totalWeight1To5 =
    futureMetas.slice(0, 10).reduce((acc, m) => acc + m.weight, 0) || 1;
  const totalWeight6To10 =
    futureMetas.slice(10, 20).reduce((acc, m) => acc + m.weight, 0) || 1;
  let runningWeight1To5 = 0;
  let runningWeight6To10 = 0;

  // 국토부 과거 10년 연도별 실거래가 추이 맵
  const tradeByYear = new Map<number, { avg84: number; count: number }>();
  for (const pt of data.officialData?.yearlyTradeAvg84 || []) {
    tradeByYear.set(pt.year, { avg84: pt.avg84, count: pt.count });
  }
  const latestTradeAvg84 = data.officialData?.aptTradeAvg84 || 0;
  const events10Y = data.historicalEvents10Y || [];

  for (let offset = -120; offset <= 120; offset += 6) {
    const yearMonth = formatYearMonth(baseDate, offset);
    const pointYear = Number(yearMonth.slice(0, 4));
    const label = formatOffsetLabel(offset);

    if (offset < 0) {
      // 과거 10년: 국토부 실거래가 + 청약홈 이력 + 연도별 부동산 정책 + 지역별 10년 고시·보도·커뮤니티 변곡점 합산
      const stepsBack = Math.abs(offset) / 6; // 1 ~ 20
      const locDelta = Math.min(11, Math.round(stepsBack * (avgInfraProgress > 60 ? 0.45 : 0.28)));
      let policyDelta = Math.min(7, Math.round(stepsBack * (curPolicy >= 14 ? 0.32 : 0.2)));
      let priceDelta = unsoldDecreasing
        ? Math.min(6, Math.round(stepsBack * 0.2))
        : -Math.min(5, Math.round(stepsBack * 0.16));
      let sentDelta = Math.min(6, Math.round(stepsBack * 0.22));

      const realTradeYear = tradeByYear.get(pointYear);
      const realYearStat = histByYear.get(pointYear);
      const hasRealDataForYear = Boolean(
        realTradeYear || (realYearStat && realYearStat.complexes > 0)
      );

      // 1) 해당 연도 실제 대한민국 부동산 정책(규제/완화/대출) 반영 — 실측 연도는 정책 가중 0.3x 감쇠
      const yearPolicyTier = getPolicyTierForYear(data.region, pointYear);
      const policyCtx = getPolicyContextForYear(pointYear, isMetro, yearPolicyTier);
      const policyWeight = hasRealDataForYear ? 0.3 : 0.6;
      const macroWeight = hasRealDataForYear ? 0.3 : 0.5;
      policyDelta -= Math.round(policyCtx.policyScoreDelta * policyWeight);
      sentDelta -= Math.round(policyCtx.macroSentimentDelta * macroWeight);

      // 2) 해당 연도 지역별 실제 고시·공고·보도자료·커뮤니티 변곡점 반영
      const matchedEvent = events10Y.find((ev) => ev.year === pointYear);
      if (matchedEvent) {
        const impact = Math.max(-5, Math.min(5, Math.round(matchedEvent.scoreImpact)));
        if (matchedEvent.eventType === '고시·공고' || matchedEvent.eventType === '인프라') {
          policyDelta -= impact;
        } else {
          sentDelta -= impact;
        }
      }

      if (realTradeYear && latestTradeAvg84 > 0) {
        // 해당 연도 실제 국토부 실거래가와 현재 시세 간 격차를 가격·수급 점수 궤적에 직접 반영
        const tradeDiffPct =
          ((latestTradeAvg84 - realTradeYear.avg84) / latestTradeAvg84) * 100;
        priceDelta = Math.max(-5, Math.min(6, Math.round(tradeDiffPct * 0.18)));
      }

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

      const formatManwon = (v: number) => {
        const eok = Math.floor(v / 10000);
        const man = v % 10000;
        return man > 0 ? `${eok}억 ${man.toLocaleString('ko-KR')}만` : `${eok}억`;
      };

      const parts: string[] = [];
      if (matchedEvent) {
        parts.push(`[${matchedEvent.eventType} ${pointYear}년] ${matchedEvent.title}`);
      }
      if (realTradeYear) {
        const isPerPyeongType =
          data.propertyType === 'land' ||
          data.propertyType === 'factory_warehouse' ||
          data.propertyType === 'data_center' ||
          data.propertyType === 'commercial';
        const priceDesc = isPerPyeongType
          ? `평당 ${Math.round(realTradeYear.avg84 / 30).toLocaleString('ko-KR')}만 원`
          : data.propertyType === 'villa'
          ? `59㎡ ${formatManwon(Math.round(realTradeYear.avg84 * 0.7))}`
          : data.propertyType === 'officetel'
          ? `오피스텔 ${formatManwon(realTradeYear.avg84)}`
          : `84㎡ ${formatManwon(realTradeYear.avg84)}`;
        parts.push(
          `[국토부 실거래 ${pointYear}년] ${priceDesc} (${realTradeYear.count}건)`
        );
      }
      if (realYearStat) {
        parts.push(
          `[청약홈 ${pointYear}년] ${realYearStat.complexes}개 단지 · 1순위 마감 ${realYearStat.closeRate}% (${realYearStat.avgComp}:1)`
        );
      }
      parts.push(`[정책] ${policyCtx.label}`);

      let catalyst = parts.join(' · ');
      if (!catalyst) {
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
        } else {
          catalyst = '기초 생활권 및 시장 시세 형성기';
        }
      }

      const pastSource =
        offset >= -12 ? pickMatchingSource(sources, [catalyst, data.region]) : undefined;

      const milestoneTag =
        realTradeYear && realYearStat
          ? '국토부 실거래+청약홈'
          : realTradeYear
          ? '국토부 실거래'
          : realYearStat
          ? '청약홈 실데이터'
          : '과거 이력';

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
        milestoneTag,
        sourceTitle: pastSource?.title,
        sourceUrl: pastSource?.url,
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
        milestoneTag: '실시간 기준',
        sourceTitle: sources[0]?.title,
        sourceUrl: sources[0]?.url,
      });
    } else {
      // 미래 6개월 ~ +10년(+120개월) 예측 (1~5년차: forecast5Y, 6~10년차: forecast10Y 연동)
      const stepsForward = offset / 6; // 1 ~ 20
      const meta = futureMetas[stepsForward - 1];
      const forecast5Y = data.forecast5Y;
      const forecast10Y = data.forecast10Y;

      let loc = curLoc;
      let price = curPrice;
      let policy = curPolicy;
      let sent = curSent;
      let total = curTotal;

      if (forecast5Y && Number.isFinite(forecast5Y.targetScore)) {
        const clampedTarget5Y = Math.min(89, Math.max(25, Math.round(forecast5Y.targetScore)));
        const clampedTarget10Y =
          forecast10Y && Number.isFinite(forecast10Y.targetScore)
            ? Math.min(92, Math.max(25, Math.round(forecast10Y.targetScore)))
            : clampedTarget5Y;

        let targetTotal: number;
        if (stepsForward <= 10) {
          runningWeight1To5 += meta.weight;
          const progress = stepsForward === 10 ? 1 : runningWeight1To5 / totalWeight1To5;
          const baseTotal = curTotal + (clampedTarget5Y - curTotal) * progress;
          // 5년 종착점(stepsForward===10)은 유지하되 중간 입주과잉·부정고시 구간은 비단조 조정 반영
          const shock = stepsForward === 10 ? 0 : Math.round(meta.shockDelta);
          targetTotal = Math.min(89, Math.max(25, Math.round(baseTotal + shock)));
        } else {
          runningWeight6To10 += meta.weight;
          const progress = stepsForward === 20 ? 1 : runningWeight6To10 / totalWeight6To10;
          const baseTotal = clampedTarget5Y + (clampedTarget10Y - clampedTarget5Y) * progress;
          const shock = stepsForward === 20 ? 0 : Math.round(meta.shockDelta);
          targetTotal = Math.min(92, Math.max(25, Math.round(baseTotal + shock)));
        }
        const delta = targetTotal - curTotal;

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
        // forecast5Y가 없는 경우에도 임의 상승 없이 수급 개선/부담만 보수적으로 반영
        const supplyShift = supplyImproving
          ? Math.min(2, Math.round(stepsForward * 0.15))
          : unsoldDecreasing
          ? 0
          : -Math.min(2, Math.round(stepsForward * 0.18));

        loc = curLoc;
        price = Math.min(30, Math.max(5, curPrice + supplyShift));
        policy = curPolicy;
        sent = curSent;
        total = Math.min(92, Math.max(25, loc + price + policy + sent));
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
        catalyst: meta.catalyst,
        milestoneTag: meta.milestoneTag,
        sourceTitle: meta.source?.title,
        sourceUrl: meta.source?.url,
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
  milestoneTag?: string;
  sourceTitle?: string;
  sourceUrl?: string;
} {
  const rawOffset =
    (targetYear - baseDate.getFullYear()) * 12 + (targetMonth - (baseDate.getMonth() + 1));
  const clampedOffset = Math.min(120, Math.max(-120, rawOffset));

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

  const chosen = ratio >= 0.5 ? upper : lower;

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
    catalyst: chosen.catalyst,
    milestoneTag: chosen.milestoneTag,
    sourceTitle: chosen.sourceTitle,
    sourceUrl: chosen.sourceUrl,
  };
}
