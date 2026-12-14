'use client';

import { useMemo, useState } from 'react';
import { Calculator, CheckCircle2, Info, Wallet } from 'lucide-react';
import { RegionAnalysisResult } from '@/types/analysis';

interface PersonalBudgetLoanCardProps {
  data: RegionAnalysisResult;
  assetType?: 'apt' | 'villa';
  transactionType?: 'presale' | 'purchase' | 'rent';
  annualIncomeManwon: number;
  cashManwon: number;
  onChangeIncome: (val: number) => void;
  onChangeCash: (val: number) => void;
}

function formatMoney(manwon: number): string {
  const rounded = Math.round(manwon);
  const eok = Math.floor(rounded / 10000);
  const rem = rounded % 10000;
  if (eok > 0 && rem > 0) return `${eok}억 ${rem.toLocaleString('ko-KR')}만`;
  if (eok > 0) return `${eok}억`;
  return `${rem.toLocaleString('ko-KR')}만`;
}

/**
 * 일반 개인용 모드 전용: 내 연봉·현금 기준 실제 대출 한도·월 상환액·매수/전세 가능 판정 카드
 */
export default function PersonalBudgetLoanCard({
  data,
  assetType = 'apt',
  transactionType = 'purchase',
  annualIncomeManwon,
  cashManwon,
  onChangeIncome,
  onChangeCash,
}: PersonalBudgetLoanCardProps) {
  const [isSpecialBenefit, setIsSpecialBenefit] = useState(true);
  const [interestRate, setInterestRate] = useState(3.8);

  const nearbyMedian84 =
    data.officialData?.aptTradeAvg84 ||
    data.priceBenchmark?.nearbyNewAvg84 ||
    data.priceBenchmark?.nearbyOldAvg84 ||
    data.priceBenchmark?.defaultTargetPrice84 ||
    50000;
  const realJeonseRatio = data.officialData?.jeonseRatioPercent;

  const calc = useMemo(() => {
    // 스트레스 DSR 40% 기준 연간 원리금 한도 (특례 시 금리 소폭 우대/DSR 유연 가정)
    const effectiveRate = Math.max(2.2, interestRate - (isSpecialBenefit ? 0.5 : 0));
    const monthlyRate = effectiveRate / 100 / 12;
    const months = 360; // 30년 만기
    const maxAnnualPayment = annualIncomeManwon * 0.4;
    const maxMonthlyPayment = maxAnnualPayment / 12;

    // 원리금균등 역산: P = PMT * (1 - (1+r)^-n) / r
    const factor =
      (1 - Math.pow(1 + monthlyRate, -months)) / monthlyRate;
    const dsrLoanLimit = Math.round(maxMonthlyPayment * factor);
    const ltvLimit = Math.round(nearbyMedian84 * (isSpecialBenefit ? 0.8 : 0.7));
    const maxLoan = Math.min(dsrLoanLimit, ltvLimit);
    const totalPower = cashManwon + maxLoan;

    // 실제 목표 매수 시 필요 대출액 기준 월 상환액
    const neededLoan = Math.max(0, nearbyMedian84 - cashManwon);
    const actualLoan = Math.min(neededLoan, maxLoan);
    const expectedMonthly = Math.round(actualLoan / factor);

    const gap = totalPower - nearbyMedian84;
    const smallAptEstimate = Math.round(nearbyMedian84 * 0.72);
    const jeonseRatioUsed =
      typeof realJeonseRatio === 'number' && realJeonseRatio > 0
        ? realJeonseRatio / 100
        : 0.58;
    const jeonseEstimate = Math.round(nearbyMedian84 * jeonseRatioUsed);
    const unitName = assetType === 'villa' ? '빌라·다세대' : '84㎡(34평)';

    let verdict: {
      tone: 'emerald' | 'amber' | 'rose';
      title: string;
      detail: string;
    };
    if (transactionType === 'rent') {
      const jeonseGap = cashManwon + Math.min(30000, Math.round(annualIncomeManwon * 4)) - jeonseEstimate;
      verdict =
        jeonseGap >= 0
          ? {
              tone: 'emerald',
              title: `현재 예산으로 이 동네 전세(약 ${formatMoney(jeonseEstimate)}원대) 가능해요`,
              detail: `보유 현금과 전세자금대출 여력을 합하면 동네 예상 전세가(실측 전세가율 ${Math.round(
                jeonseRatioUsed * 100
              )}% 기준)에 충분히 진입할 수 있습니다.`,
            }
          : {
              tone: 'amber',
              title: `전세 보증금 약 ${formatMoney(Math.abs(jeonseGap))}원 부족 — 보증부 월세·소형 추천`,
              detail: `무리한 대출보다는 반전세(보증부 월세) 또는 인접 동네 실거래 전세가를 함께 비교해 보세요.`,
            };
    } else if (gap >= 0) {
      verdict = {
        tone: 'emerald',
        title: `현재 예산으로 이 동네 ${unitName} 매수 가능해요`,
        detail: `예상 가용 자금(${formatMoney(totalPower)}원)이 동네 평균 실거래(${formatMoney(nearbyMedian84)}원)보다 약 ${formatMoney(gap)}원 여유 있습니다.`,
      };
    } else if (totalPower >= smallAptEstimate) {
      verdict = {
        tone: 'amber',
        title:
          assetType === 'villa'
            ? '소형 빌라·신축 외곽 타입 매수를 추천해요'
            : '59㎡(25평) 또는 소형 평형 매수를 추천해요',
        detail: `대표 평형 기준으로는 약 ${formatMoney(Math.abs(gap))}원 부족하지만, 소형 평형(약 ${formatMoney(smallAptEstimate)}원)은 충분히 노려볼 수 있습니다.`,
      };
    } else {
      verdict = {
        tone: 'rose',
        title: `현재 예산으로는 전세(약 ${formatMoney(jeonseEstimate)}원대)가 안전해요`,
        detail: `무리한 영끌보다는 전세자금대출을 활용하거나 인접 가성비 동네를 함께 살펴보시는 것을 권장합니다.`,
      };
    }

    return {
      effectiveRate,
      maxLoan,
      totalPower,
      expectedMonthly,
      verdict,
      jeonseEstimate,
    };
  }, [annualIncomeManwon, cashManwon, interestRate, isSpecialBenefit, nearbyMedian84]);

  const verdictStyle = {
    emerald: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    amber: 'border-amber-200 bg-amber-50 text-amber-900',
    rose: 'border-rose-200 bg-rose-50 text-rose-900',
  }[calc.verdict.tone];

  return (
    <section className="rounded-3xl border border-sky-200/80 bg-white p-4 sm:p-6 shadow-[0_6px_24px_rgba(2,132,199,0.06)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wallet className="h-5 w-5 text-sky-600" />
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
              내 연봉 · 현금 기준 대출 & 구매력 계산기
            </h3>
            <p className="text-[11px] text-slate-500">
              이 동네 84㎡ 기준 시세 약 {formatMoney(nearbyMedian84)}원 대비 바로 계산합니다
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsSpecialBenefit((prev) => !prev)}
          className={`rounded-full border px-3 py-1 text-[11px] font-extrabold transition ${
            isSpecialBenefit
              ? 'border-sky-600 bg-sky-600 text-white'
              : 'border-slate-200 bg-slate-50 text-slate-600'
          }`}
        >
          {isSpecialBenefit ? '✓ 생애최초·신혼 특례 적용' : '일반 주담대 기준'}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
        <div className="space-y-1">
          <div className="flex justify-between text-xs font-bold text-slate-700">
            <span>연봉 (세전)</span>
            <span className="text-sky-700 font-extrabold tabular-nums">
              {formatMoney(annualIncomeManwon)}원
            </span>
          </div>
          <input
            type="range"
            min={3000}
            max={20000}
            step={500}
            value={annualIncomeManwon}
            onChange={(e) => onChangeIncome(Number(e.target.value))}
            className="w-full range-sky"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-xs font-bold text-slate-700">
            <span>보유 현금</span>
            <span className="text-sky-700 font-extrabold tabular-nums">
              {formatMoney(cashManwon)}원
            </span>
          </div>
          <input
            type="range"
            min={3000}
            max={100000}
            step={1000}
            value={cashManwon}
            onChange={(e) => onChangeCash(Number(e.target.value))}
            className="w-full range-sky"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-xs font-bold text-slate-700">
            <span>기준 대출금리</span>
            <span className="text-sky-700 font-extrabold tabular-nums">
              연 {interestRate.toFixed(1)}%
            </span>
          </div>
          <input
            type="range"
            min={2.8}
            max={5.5}
            step={0.1}
            value={interestRate}
            onChange={(e) => setInterestRate(Number(e.target.value))}
            className="w-full range-sky"
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5 text-center">
        <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3">
          <span className="block text-[10px] font-bold text-slate-500">최대 대출 한도</span>
          <span className="text-sm sm:text-base font-black text-sky-700 tabular-nums">
            {formatMoney(calc.maxLoan)}원
          </span>
        </div>
        <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3">
          <span className="block text-[10px] font-bold text-slate-500">총 가용 예산</span>
          <span className="text-sm sm:text-base font-black text-slate-900 tabular-nums">
            {formatMoney(calc.totalPower)}원
          </span>
        </div>
        <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3">
          <span className="block text-[10px] font-bold text-slate-500">예상 월 상환액</span>
          <span className="text-sm sm:text-base font-black text-indigo-700 tabular-nums">
            월 {calc.expectedMonthly.toLocaleString('ko-KR')}만
          </span>
        </div>
      </div>

      <div className={`rounded-2xl border p-3.5 space-y-1 ${verdictStyle}`}>
        <p className="text-xs sm:text-sm font-extrabold flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {calc.verdict.title}
        </p>
        <p className="text-xs leading-relaxed opacity-90">{calc.verdict.detail}</p>
      </div>

      <p className="flex items-center gap-1 text-[11px] text-slate-500">
        <Info className="h-3.5 w-3.5 shrink-0 text-sky-600" />
        <Calculator className="h-3.5 w-3.5 shrink-0 text-sky-600" />
        DSR 40%·30년 원리금균등·적용금리 {calc.effectiveRate.toFixed(1)}% 기준 참고용 추정치입니다.
      </p>
    </section>
  );
}
