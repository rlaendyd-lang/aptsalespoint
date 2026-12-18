'use client';

import { useMemo, useState } from 'react';
import { Calculator, CheckCircle2, ChevronDown, Info, Wallet } from 'lucide-react';
import { calculateStressDsrProfile } from '@/lib/loanPrograms';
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
  const [isSpecialBenefit, setIsSpecialBenefit] = useState(false);
  const [interestRate, setInterestRate] = useState(3.8);
  const [rateTypeUi, setRateTypeUi] = useState<'variable' | 'mixed' | 'periodic' | 'fixed'>('variable');
  const [deductRoomDeposit, setDeductRoomDeposit] = useState(false); // 방 공제(소액임차보증금) 차감 여부
  const [existingMonthlyDebtManwon, setExistingMonthlyDebtManwon] = useState(0); // 기존 보유 대출 월 원리금 상환액
  const [showExistingDebtInput, setShowExistingDebtInput] = useState(false);
  const [showDsrDetail, setShowDsrDetail] = useState(false);

  const nearbyMedian84 =
    transactionType === 'presale'
      ? data.priceBenchmark?.defaultTargetPrice84 ||
        data.officialData?.aptTradeAvg84 ||
        data.priceBenchmark?.nearbyNewAvg84 ||
        data.priceBenchmark?.nearbyOldAvg84 ||
        50000
      : data.officialData?.aptTradeAvg84 ||
        data.priceBenchmark?.nearbyNewAvg84 ||
        data.priceBenchmark?.nearbyOldAvg84 ||
        data.priceBenchmark?.defaultTargetPrice84 ||
        50000;
  // 은행 주담대 실무상 실거래가 대비 보수적 담보인정 추정가 (93%, KB시세·한국부동산원 하위/일반평균 근사치)
  const bankAppraisedPrice = Math.round(nearbyMedian84 * 0.93);
  const realJeonseRatio = data.officialData?.jeonseRatioPercent;

  // 지역별 주택임대차보호법 최우선변제금 (방 공제) 자동 산정 (만 원)
  const roomDeductionManwon = useMemo(() => {
    const r = data.region || '';
    if (/서울/.test(r)) return 5500;
    if (/수원|성남|안양|부천|광명|과천|의왕|군포|시흥|인천|하남|용인|화성|고양|남양주|세종/.test(r)) {
      return 4800;
    }
    if (/부산|대구|광주|대전|울산/.test(r)) return 2800;
    return 2500;
  }, [data.region]);

  // 강남3구·용산구 규제지역 자동 판별 (LTV 50%)
  const isRegulatedSpeculationZone = /서울.*(강남|서초|송파|용산)/.test(data.region || '');

  const calc = useMemo(() => {
    // 9억 초과 고가 주택은 생애최초·신혼 특례 LTV 80% 및 금리 우대 자동 제외
    const specialEligible = isSpecialBenefit && nearbyMedian84 <= 90000;
    // 순수고정 선택 시 estimateLoanRate와 동일하게 명목금리 +0.3%p, 주기형 +0.15%p 반영
    const fixedRatePremium = rateTypeUi === 'fixed' ? 0.3 : rateTypeUi === 'periodic' ? 0.15 : 0;
    const effectiveRate = Math.max(
      2.2,
      interestRate + fixedRatePremium - (specialEligible ? 0.5 : 0)
    );
    const dsrProfile = calculateStressDsrProfile({
      region: data.region,
      rateType: rateTypeUi,
      nominalRatePercent: effectiveRate,
      propertyPriceManwon: nearbyMedian84,
    });

    const months = 360; // 30년 만기
    const maxAnnualPayment = annualIncomeManwon * 0.4;
    // 기존 보유 대출 월 원리금 상환액을 DSR 40% 월 가용 한도에서 선차감
    const maxMonthlyPayment = Math.max(0, maxAnnualPayment / 12 - existingMonthlyDebtManwon);

    // 한도 산출(DSR 심사금리) vs 실제 월 상환액(명목 적용금리) 분리 계산
    const dsrMonthlyRate = dsrProfile.dsrScreeningRatePercent / 100 / 12;
    const nominalMonthlyRate = effectiveRate / 100 / 12;
    const dsrFactor = (1 - Math.pow(1 + dsrMonthlyRate, -months)) / dsrMonthlyRate;
    const nominalFactor = (1 - Math.pow(1 + nominalMonthlyRate, -months)) / nominalMonthlyRate;

    const dsrLoanLimit = Math.round(maxMonthlyPayment * dsrFactor);
    const ltvRate = specialEligible ? 0.8 : isRegulatedSpeculationZone ? 0.5 : 0.7;
    const grossLtvLimitRaw = Math.round(bankAppraisedPrice * ltvRate);
    // 생애최초 LTV 80% 및 정책특례 대출 한도 상한(최대 6억 원) 반영
    const grossLtvLimit = specialEligible
      ? Math.min(60000, grossLtvLimitRaw)
      : grossLtvLimitRaw;
    const appliedRoomDeduction = deductRoomDeposit ? roomDeductionManwon : 0;
    const ltvLimit = Math.max(0, grossLtvLimit - appliedRoomDeduction);
    const maxLoan = Math.min(dsrLoanLimit, ltvLimit);
    // 시세 9억 이하 일반 모드일 때 특례(80%, 6억 상한) 적용 시 추가 한도 비교 계산
    const specialBonusLoanDiff =
      !isSpecialBenefit && nearbyMedian84 <= 90000
        ? Math.max(
            0,
            Math.min(
              dsrLoanLimit,
              Math.max(0, Math.min(60000, Math.round(bankAppraisedPrice * 0.8)) - appliedRoomDeduction)
            ) - maxLoan
          )
        : 0;
    const totalPower = cashManwon + maxLoan;

    // 실제 목표 매수 시 필요 대출액 기준 월 상환액 (명목금리 기준)
    const neededLoan = Math.max(0, nearbyMedian84 - cashManwon);
    const actualLoan = Math.min(neededLoan, maxLoan);
    const expectedMonthly = Math.round(actualLoan / nominalFactor);

    const gap = totalPower - nearbyMedian84;
    const smallAptEstimate = Math.round(nearbyMedian84 * 0.72);
    const jeonseRatioUsed =
      typeof realJeonseRatio === 'number' && realJeonseRatio > 0
        ? realJeonseRatio / 100
        : 0.58;
    const jeonseEstimate = Math.round(nearbyMedian84 * jeonseRatioUsed);
    const unitName = assetType === 'villa' ? '빌라·다세대' : '84㎡(34평)';

    // 청약(presale) 단계별 자금 산출 (계약금 10% · 중도금 60% · 잔금 스트레스 DSR)
    const presaleDownPayment = Math.round(nearbyMedian84 * 0.1);
    const presaleInterimLoan = Math.round(nearbyMedian84 * 0.6);
    const presaleInterimInterest = Math.round(
      presaleInterimLoan * (effectiveRate / 100) * 0.5 * 2.5
    );
    const presaleNeededBalanceLoan = Math.max(0, nearbyMedian84 - cashManwon);

    let verdict: {
      tone: 'emerald' | 'amber' | 'rose';
      title: string;
      detail: string;
    };
    if (transactionType === 'rent') {
      // 전세대출은 연소득 4배(최대 3억)와 임차보증금 80% LTV 중 작은 값으로 상한 제한
      const jeonseLoanCap = Math.min(
        30000,
        Math.round(annualIncomeManwon * 4),
        Math.round(jeonseEstimate * 0.8)
      );
      const jeonseGap = cashManwon + jeonseLoanCap - jeonseEstimate;
      const monthlyRentEquivalent = Math.round(
        (Math.max(0, jeonseEstimate - cashManwon) * (effectiveRate / 100)) / 12
      );
      verdict =
        jeonseGap >= 0
          ? {
              tone: 'emerald',
              title: `현재 예산으로 이 동네 전세(약 ${formatMoney(jeonseEstimate)}원대) 가능해요`,
              detail: `보유 현금과 전세자금대출 여력을 합하면 동네 예상 전세가(실측 전세가율 ${Math.round(
                jeonseRatioUsed * 100
              )}% 기준 · 전세대출 월 이자 약 ${monthlyRentEquivalent.toLocaleString('ko-KR')}만 원)에 충분히 진입할 수 있습니다.`,
            }
          : {
              tone: 'amber',
              title: `전세 보증금 약 ${formatMoney(Math.abs(jeonseGap))}원 부족 — 보증부 월세·소형 추천`,
              detail: `무리한 대출보다는 반전세(보증부 월세) 또는 인접 동네 실거래 전세가를 함께 비교해 보세요.`,
            };
    } else if (transactionType === 'presale') {
      if (cashManwon < presaleDownPayment) {
        verdict = {
          tone: 'rose',
          title: `계약금(10% · 약 ${formatMoney(presaleDownPayment)}원) 현금 부족 — 선당후곰 주의`,
          detail: `청약 당첨 직후 계약금 ${formatMoney(presaleDownPayment)}원은 대출 없이 현금 납부가 필요합니다(현재 ${formatMoney(
            presaleDownPayment - cashManwon
          )}원 부족).`,
        };
      } else if (presaleNeededBalanceLoan > maxLoan) {
        verdict = {
          tone: 'amber',
          title: `계약금은 가능하나 입주 잔금 대출이 약 ${formatMoney(
            presaleNeededBalanceLoan - maxLoan
          )}원 부족해요`,
          detail: `중도금(60% · 추정 이자 약 ${formatMoney(presaleInterimInterest)}원) 이후 입주 시 스트레스 DSR 한도(${formatMoney(
            maxLoan
          )}원) 초과 위험이 있어 소형 평형·자금 버퍼를 검토하세요.`,
        };
      } else {
        verdict = {
          tone: 'emerald',
          title: `계약금·중도금·잔금(DSR 적용)까지 안정적으로 청약 가능해요`,
          detail: `계약금(10% · ${formatMoney(presaleDownPayment)}원) 현금 충족 및 입주 시 스트레스 DSR 한도(${formatMoney(
            maxLoan
          )}원) 이내입니다(중도금 추정 이자 약 ${formatMoney(presaleInterimInterest)}원 별도).`,
        };
      }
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
      specialEligible,
      specialBonusLoanDiff,
      ltvRate,
      appliedRoomDeduction,
      dsrProfile,
      dsrLoanLimit,
      ltvLimit,
      maxLoan,
      totalPower,
      expectedMonthly,
      verdict,
      jeonseEstimate,
    };
  }, [
    annualIncomeManwon,
    cashManwon,
    interestRate,
    isSpecialBenefit,
    nearbyMedian84,
    bankAppraisedPrice,
    deductRoomDeposit,
    existingMonthlyDebtManwon,
    roomDeductionManwon,
    isRegulatedSpeculationZone,
    assetType,
    transactionType,
    realJeonseRatio,
    data.region,
    rateTypeUi,
  ]);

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
              국토부 실거래가와 은행 담보 인정 예상가를 함께 비교해 실제 가능한 대출을 계산합니다
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* 금리유형 1행 컴팩트 세그먼트 */}
          <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-bold">
            {(
              [
                { id: 'variable', label: '변동' },
                { id: 'mixed', label: '혼합' },
                { id: 'periodic', label: '주기' },
                { id: 'fixed', label: '고정' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRateTypeUi(opt.id)}
                className={`rounded-full px-2.5 py-1 transition ${
                  rateTypeUi === opt.id
                    ? 'bg-sky-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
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
            {isSpecialBenefit ? '✓ 생애최초·특례(80%)' : isRegulatedSpeculationZone ? '일반·규제지역(50%)' : '일반 무주택(70%)'}
          </button>

          <button
            type="button"
            onClick={() => setDeductRoomDeposit((prev) => !prev)}
            title="은행 보증보험(MCI/MCG)에 가입하지 않으면 지역별 세입자 최우선변제금(방 공제)만큼 대출 한도가 줄어듭니다"
            className={`rounded-full border px-3 py-1 text-[11px] font-extrabold transition ${
              deductRoomDeposit
                ? 'border-amber-500 bg-amber-500 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-sky-300'
            }`}
          >
            {deductRoomDeposit
              ? `✓ 방 공제 -${formatMoney(roomDeductionManwon)}`
              : '방 공제 미차감 (보증보험)'}
          </button>
          <button
            type="button"
            onClick={() => setShowExistingDebtInput((prev) => !prev)}
            className={`rounded-full border px-3 py-1 text-[11px] font-extrabold transition ${
              existingMonthlyDebtManwon > 0
                ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-sky-300'
            }`}
          >
            {existingMonthlyDebtManwon > 0
              ? `기존대출 월 ${existingMonthlyDebtManwon}만 차감`
              : '+ 기존 보유 대출 입력'}
          </button>
        </div>
      </div>

      {showExistingDebtInput && (
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-slate-700">
            기존 보유 대출 월 원리금 상환액 (DSR 40% 선차감)
          </span>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              max={1000}
              step={5}
              value={existingMonthlyDebtManwon}
              onChange={(e) =>
                setExistingMonthlyDebtManwon(Math.max(0, Number(e.target.value) || 0))
              }
              className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-right text-xs font-extrabold text-slate-900 tabular-nums"
            />
            <span className="font-bold text-slate-600">만 원/월</span>
          </div>
        </div>
      )}

      {calc.specialBonusLoanDiff > 0 && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] font-bold text-sky-800 flex flex-wrap items-center justify-between gap-2">
          <span>
            💡 시세 9억 이하 주택입니다. 생애최초·특례(80% · 최대 6억) 적용 시 대출 한도가 약{' '}
            <strong className="text-sky-700">+{formatMoney(calc.specialBonusLoanDiff)}원</strong> 늘어납니다.
          </span>
        </div>
      )}

      {/* 국토부 실거래 vs 은행 담보인정 예상가 병행 비교표 (초보자 직관 설명) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-2xl border border-sky-100 bg-sky-50/40 p-3">
        <div className="rounded-xl bg-white border border-slate-200/80 px-3 py-2 flex items-center justify-between gap-2">
          <div>
            <span className="block text-[11px] font-extrabold text-slate-700">
              국토부 실거래 평균
            </span>
            <span className="block text-[10px] text-slate-500">최근 실제 거래된 가격</span>
          </div>
          <span className="text-sm font-black text-slate-900 tabular-nums">
            약 {formatMoney(nearbyMedian84)}원
          </span>
        </div>
        <div className="rounded-xl bg-white border border-sky-200 px-3 py-2 flex items-center justify-between gap-2">
          <div>
            <span className="block text-[11px] font-extrabold text-sky-800">
              은행 담보 인정 예상가 (93%)
            </span>
            <span className="block text-[10px] text-slate-500">
              은행은 안전하게 조금 낮춰 계산해요 (LTV {Math.round(calc.ltvRate * 100)}%)
            </span>
          </div>
          <span className="text-sm font-black text-sky-700 tabular-nums">
            약 {formatMoney(bankAppraisedPrice)}원
          </span>
          <button
            type="button"
            onClick={() => setShowExistingDebtInput((prev) => !prev)}
            className={`rounded-full border px-3 py-1 text-[11px] font-extrabold transition ${
              existingMonthlyDebtManwon > 0
                ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-sky-300'
            }`}
          >
            {existingMonthlyDebtManwon > 0
              ? `기존대출 월 ${existingMonthlyDebtManwon}만 차감`
              : '+ 기존 보유 대출 입력'}
          </button>
        </div>
      </div>

      {showExistingDebtInput && (
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-slate-700">
            기존 보유 대출 월 원리금 상환액 (DSR 40% 선차감)
          </span>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              max={1000}
              step={5}
              value={existingMonthlyDebtManwon}
              onChange={(e) =>
                setExistingMonthlyDebtManwon(Math.max(0, Number(e.target.value) || 0))
              }
              className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-right text-xs font-extrabold text-slate-900 tabular-nums"
            />
            <span className="font-bold text-slate-600">만 원/월</span>
          </div>
        </div>
      )}

      {calc.specialBonusLoanDiff > 0 && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] font-bold text-sky-800 flex flex-wrap items-center justify-between gap-2">
          <span>
            💡 시세 9억 이하 주택입니다. 생애최초·특례(80% · 최대 6억) 적용 시 대출 한도가 약{' '}
            <strong className="text-sky-700">+{formatMoney(calc.specialBonusLoanDiff)}원</strong> 늘어납니다.
          </span>
        </div>
      )}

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
          <button
            type="button"
            onClick={() => setShowExistingDebtInput((prev) => !prev)}
            className={`rounded-full border px-3 py-1 text-[11px] font-extrabold transition ${
              existingMonthlyDebtManwon > 0
                ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-sky-300'
            }`}
          >
            {existingMonthlyDebtManwon > 0
              ? `기존대출 월 ${existingMonthlyDebtManwon}만 차감`
              : '+ 기존 보유 대출 입력'}
          </button>
        </div>
      </div>

      {showExistingDebtInput && (
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-slate-700">
            기존 보유 대출 월 원리금 상환액 (DSR 40% 선차감)
          </span>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              max={1000}
              step={5}
              value={existingMonthlyDebtManwon}
              onChange={(e) =>
                setExistingMonthlyDebtManwon(Math.max(0, Number(e.target.value) || 0))
              }
              className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-right text-xs font-extrabold text-slate-900 tabular-nums"
            />
            <span className="font-bold text-slate-600">만 원/월</span>
          </div>
        </div>
      )}

      {calc.specialBonusLoanDiff > 0 && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] font-bold text-sky-800 flex flex-wrap items-center justify-between gap-2">
          <span>
            💡 시세 9억 이하 주택입니다. 생애최초·특례(80% · 최대 6억) 적용 시 대출 한도가 약{' '}
            <strong className="text-sky-700">+{formatMoney(calc.specialBonusLoanDiff)}원</strong> 늘어납니다.
          </span>
        </div>
      )}

      <div className="grid grid-cols-3 gap-2.5 text-center">
        <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3">
          <span className="block text-[10px] font-bold text-slate-500">최대 대출 한도</span>
          <span className="text-sm sm:text-base font-black text-sky-700 tabular-nums">
            {formatMoney(calc.maxLoan)}원
          </span>
          <span className="mt-0.5 block text-[10px] font-bold text-amber-700">
            DSR +{calc.dsrProfile.appliedStressSpreadPercent}%p 반영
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
          <button
            type="button"
            onClick={() => setShowExistingDebtInput((prev) => !prev)}
            className={`rounded-full border px-3 py-1 text-[11px] font-extrabold transition ${
              existingMonthlyDebtManwon > 0
                ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-sky-300'
            }`}
          >
            {existingMonthlyDebtManwon > 0
              ? `기존대출 월 ${existingMonthlyDebtManwon}만 차감`
              : '+ 기존 보유 대출 입력'}
          </button>
        </div>
      </div>

      {showExistingDebtInput && (
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-slate-700">
            기존 보유 대출 월 원리금 상환액 (DSR 40% 선차감)
          </span>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              max={1000}
              step={5}
              value={existingMonthlyDebtManwon}
              onChange={(e) =>
                setExistingMonthlyDebtManwon(Math.max(0, Number(e.target.value) || 0))
              }
              className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-right text-xs font-extrabold text-slate-900 tabular-nums"
            />
            <span className="font-bold text-slate-600">만 원/월</span>
          </div>
        </div>
      )}

      {calc.specialBonusLoanDiff > 0 && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] font-bold text-sky-800 flex flex-wrap items-center justify-between gap-2">
          <span>
            💡 시세 9억 이하 주택입니다. 생애최초·특례(80% · 최대 6억) 적용 시 대출 한도가 약{' '}
            <strong className="text-sky-700">+{formatMoney(calc.specialBonusLoanDiff)}원</strong> 늘어납니다.
          </span>
        </div>
      )}

      <div className={`rounded-2xl border p-3.5 space-y-1 ${verdictStyle}`}>
        <p className="text-xs sm:text-sm font-extrabold flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {calc.verdict.title}
        </p>
        <p className="text-xs leading-relaxed opacity-90">{calc.verdict.detail}</p>
      </div>

      <div className="space-y-1.5">
        <button
          type="button"
          onClick={() => setShowDsrDetail((prev) => !prev)}
          className="w-full flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-left text-[11px] text-slate-600 hover:bg-slate-100/70 transition"
        >
          <span className="flex items-center gap-1.5 font-semibold truncate">
            <Info className="h-3.5 w-3.5 shrink-0 text-sky-600" />
            <Calculator className="h-3.5 w-3.5 shrink-0 text-sky-600" />
            <span>
              스트레스 DSR 심사 {calc.dsrProfile.dsrScreeningRatePercent}% · 월납 {calc.effectiveRate.toFixed(1)}%
            </span>
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${
              showDsrDetail ? 'rotate-180' : ''
            }`}
          />
        </button>
        {showDsrDetail && (
          <div className="rounded-xl border border-sky-100 bg-sky-50/50 px-3 py-2 text-[11px] text-slate-600 space-y-0.5">
            <p>
              • {calc.dsrProfile.summaryNote} · 연봉 한도(DSR) {formatMoney(calc.dsrLoanLimit)}원 / 집값 한도(LTV{' '}
              {Math.round(calc.ltvRate * 100)}%
              {calc.appliedRoomDeduction > 0
                ? ` - 방 공제 ${formatMoney(calc.appliedRoomDeduction)}`
                : ''}
              ) {formatMoney(calc.ltvLimit)}원 중 적은 금액 적용
            </p>
            <p>
              • 실제 은행 창구에서는 <strong>KB부동산 시세(일반/하위평균)</strong>를 기준으로 심사하므로 약간의 차이가 날 수 있습니다.
              {isSpecialBenefit && !calc.specialEligible
                ? ' (시세 9억 초과로 특례 LTV 80% 미적용)'
                : ''}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
