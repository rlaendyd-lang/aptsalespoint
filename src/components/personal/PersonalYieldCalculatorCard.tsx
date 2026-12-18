'use client';

import { useMemo, useState } from 'react';
import { Calculator, CheckCircle2, Info, Landmark } from 'lucide-react';
import {
  PersonalAssetType,
  RegionAnalysisResult,
  TransactionType,
} from '@/types/analysis';

interface PersonalYieldCalculatorCardProps {
  data: RegionAnalysisResult;
  assetType: PersonalAssetType;
  transactionType: TransactionType;
  cashManwon: number;
}

function formatMoney(manwon: number): string {
  const rounded = Math.round(manwon);
  const sign = rounded < 0 ? '-' : '';
  const abs = Math.abs(rounded);
  const eok = Math.floor(abs / 10000);
  const rem = abs % 10000;
  if (eok > 0 && rem > 0) return `${sign}${eok}억 ${rem.toLocaleString('ko-KR')}만`;
  if (eok > 0) return `${sign}${eok}억`;
  return `${sign}${rem.toLocaleString('ko-KR')}만`;
}

/**
 * 개인용 오피스텔·상가·단독·토지 전용:
 * 임대수익률(캡레이트)·대출이자·공실 버팀력 또는 토지 취득세·공시지가 괴리율 실시간 계산기
 */
export default function PersonalYieldCalculatorCard({
  data,
  assetType,
  transactionType,
  cashManwon,
}: PersonalYieldCalculatorCardProps) {
  const defaultPrice =
    assetType === 'commercial'
      ? Math.max(35000, Math.round((data.officialData?.aptTradeAvg84 ?? 55000) * 0.85))
      : assetType === 'land'
      ? Math.max(20000, (data.officialData?.landAvgPerPyeongManwon ?? 300) * 100)
      : assetType === 'house'
      ? Math.max(30000, data.officialData?.aptTradeAvg84 ?? 65000)
      : Math.max(18000, Math.round((data.officialData?.aptTradeAvg84 ?? 45000) * 0.55));

  const [purchasePrice, setPurchasePrice] = useState<number>(defaultPrice);
  const [deposit, setDeposit] = useState<number>(
    assetType === 'commercial' ? 4000 : 2000
  );
  const [monthlyRent, setMonthlyRent] = useState<number>(
    assetType === 'commercial' ? 240 : 105
  );
  const [ltvPercent, setLtvPercent] = useState<number>(
    assetType === 'land' ? 50 : 60
  );
  const [interestRate, setInterestRate] = useState<number>(4.5);
  const [isFarmland, setIsFarmland] = useState<boolean>(false);

  // 수익형(오피스텔·상가·단독) 계산: 보수적 20년 원리금 분할상환 + OpEx(공실·관리비 10%) 기본, 이자만 거치 비교 병기
  const yieldCalc = useMemo(() => {
    const rawLoanAmount = Math.round((purchasePrice * ltvPercent) / 100);
    // 대출+보증금 합산이 매매가의 85%를 넘지 않도록 레버리지 상한 가드 적용
    const maxLeverageTotal = Math.round(purchasePrice * 0.85);
    const loanAmount = Math.max(0, Math.min(rawLoanAmount, maxLeverageTotal - deposit));
    const acqTaxRate = assetType === 'house' ? 0.011 : 0.046;
    const acqTax = Math.round(purchasePrice * acqTaxRate);
    // 최소 자기자본 15% 분모 방어로 수백 % 수익률 왜곡 차단
    const minEquityFloor = Math.max(1000, Math.round(purchasePrice * 0.15));
    const actualCashNeeded = Math.max(
      minEquityFloor,
      purchasePrice - loanAmount - deposit + acqTax
    );
    const annualRent = monthlyRent * 12;
    const grossYield = Number(((annualRent / purchasePrice) * 100).toFixed(2));
    const opExMonthly = Math.round(monthlyRent * 0.1); // 공실·수선·관리비 10%
    const effectiveMonthlyRent = monthlyRent - opExMonthly;

    // 20년(240개월) 원리금 균등 분할상환 월 납입액
    const mRate = interestRate / 100 / 12;
    const amortMonths = 240;
    const monthlyAmortPayment =
      loanAmount > 0 && mRate > 0
        ? Math.round((loanAmount * mRate) / (1 - Math.pow(1 + mRate, -amortMonths)))
        : 0;
    const monthlyInterestOnly = Math.round((loanAmount * (interestRate / 100)) / 12);

    // 기본 보수 순현금흐름(20년 원리금 + OpEx 10% 차감) vs 이자 거치 단순 비교
    const monthlyNetCash = effectiveMonthlyRent - monthlyAmortPayment;
    const monthlyInterestOnlyNet = monthlyRent - monthlyInterestOnly;
    const netYield = Number(
      (((monthlyNetCash * 12) / actualCashNeeded) * 100).toFixed(2)
    );
    const interestOnlyYield = Number(
      (((monthlyInterestOnlyNet * 12) / actualCashNeeded) * 100).toFixed(2)
    );
    const vacancy3MonthCost = monthlyAmortPayment * 3;
    const rtiRatio =
      monthlyInterestOnly > 0
        ? Number((monthlyRent / monthlyInterestOnly).toFixed(2))
        : 9.9;

    return {
      loanAmount,
      acqTaxRate,
      acqTax,
      actualCashNeeded,
      grossYield,
      monthlyInterest: monthlyAmortPayment,
      monthlyInterestOnly,
      monthlyNetCash,
      netYield,
      interestOnlyYield,
      opExMonthly,
      vacancy3MonthCost,
      rtiRatio,
      isCashEnough: cashManwon >= actualCashNeeded,
    };
  }, [purchasePrice, ltvPercent, assetType, deposit, monthlyRent, interestRate, cashManwon]);

  // 토지 매입 계산
  const landCalc = useMemo(() => {
    const loanAmount = Math.round((purchasePrice * ltvPercent) / 100);
    const acqTaxRate = isFarmland ? 0.034 : 0.046;
    const acqTax = Math.round(purchasePrice * acqTaxRate);
    const requiredCash = purchasePrice - loanAmount + acqTax;
    const monthlyInterest = Math.round((loanAmount * (interestRate / 100)) / 12);
    const officialPerPyeong = data.officialData?.vworldLandInfo?.officialLandPricePerPyeongManwon;
    const marketPerPyeong = data.officialData?.landAvgPerPyeongManwon;
    const ratio =
      officialPerPyeong && marketPerPyeong
        ? Number((marketPerPyeong / officialPerPyeong).toFixed(1))
        : null;

    return {
      loanAmount,
      acqTaxRate,
      acqTax,
      requiredCash,
      monthlyInterest,
      ratio,
      isCashEnough: cashManwon >= requiredCash,
    };
  }, [purchasePrice, ltvPercent, isFarmland, interestRate, data.officialData, cashManwon]);

  if (assetType === 'land') {
    return (
      <section className="rounded-3xl border border-sky-200/80 bg-white p-4 sm:p-6 shadow-[0_6px_24px_rgba(2,132,199,0.06)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Landmark className="h-5 w-5 text-sky-600" />
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                개인 토지 매입 · 취득세 · 대출 계산기
              </h3>
              <p className="text-[11px] text-slate-500">
                농지/일반 지목별 취득세와 토지담보대출(LTV)을 바로 계산합니다
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsFarmland((v) => !v)}
            className={`rounded-full border px-3 py-1 text-[11px] font-extrabold transition ${
              isFarmland
                ? 'border-sky-600 bg-sky-600 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}
          >
            {isFarmland ? '지목: 농지 (취득세 3.4%)' : '지목: 대지·임야 (취득세 4.6%)'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="space-y-1">
            <div className="flex justify-between text-xs font-bold text-slate-700">
              <span>토지 매입가</span>
              <span className="text-sky-700 font-extrabold tabular-nums">
                {formatMoney(purchasePrice)}원
              </span>
            </div>
            <input
              type="range"
              min={5000}
              max={Math.max(300000, Math.round(defaultPrice * 2))}
              step={1000}
              value={purchasePrice}
              onChange={(e) => setPurchasePrice(Number(e.target.value))}
              className="w-full range-sky"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs font-bold text-slate-700">
              <span>토지 대출 (LTV)</span>
              <span className="text-sky-700 font-extrabold tabular-nums">{ltvPercent}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={60}
              step={5}
              value={ltvPercent}
              onChange={(e) => setLtvPercent(Number(e.target.value))}
              className="w-full range-sky"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs font-bold text-slate-700">
              <span>예상 대출금리</span>
              <span className="text-sky-700 font-extrabold tabular-nums">
                연 {interestRate.toFixed(1)}%
              </span>
            </div>
            <input
              type="range"
              min={3.2}
              max={6.5}
              step={0.1}
              value={interestRate}
              onChange={(e) => setInterestRate(Number(e.target.value))}
              className="w-full range-sky"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
          <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3">
            <span className="block text-[10px] font-bold text-slate-500">예상 토지대출</span>
            <span className="text-sm font-black text-sky-700 tabular-nums">
              {formatMoney(landCalc.loanAmount)}원
            </span>
          </div>
          <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3">
            <span className="block text-[10px] font-bold text-slate-500">예상 취득세</span>
            <span className="text-sm font-black text-slate-900 tabular-nums">
              {formatMoney(landCalc.acqTax)}원
            </span>
          </div>
          <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3">
            <span className="block text-[10px] font-bold text-slate-500">실제 필요 현금</span>
            <span className="text-sm font-black text-indigo-700 tabular-nums">
              {formatMoney(landCalc.requiredCash)}원
            </span>
          </div>
          <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3">
            <span className="block text-[10px] font-bold text-slate-500">월 이자 부담</span>
            <span className="text-sm font-black text-slate-900 tabular-nums">
              월 {landCalc.monthlyInterest.toLocaleString('ko-KR')}만
            </span>
          </div>
        </div>

        <div
          className={`rounded-2xl border p-3.5 space-y-1 ${
            landCalc.isCashEnough
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <p className="text-xs sm:text-sm font-extrabold flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {landCalc.isCashEnough
              ? `보유 현금(${formatMoney(cashManwon)}원)으로 취득세 포함 매입 가능해요`
              : `보유 현금보다 약 ${formatMoney(landCalc.requiredCash - cashManwon)}원 부족해요`}
          </p>
          <p className="text-xs opacity-90">
            {landCalc.ratio
              ? `이 지역 평균 토지 실거래가는 공시지가 대비 약 ${landCalc.ratio}배 수준입니다. 맹지(도로 미접촉) 및 농지취득자격 여부를 꼭 함께 확인하세요.`
              : '토지는 환금성이 낮으므로 4m 이상 도로 접도 여부와 건축 가능 용도지역을 확인한 뒤 매입하세요.'}
          </p>
        </div>
      </section>
    );
  }

  // 상가 임차·장사하기(임대인 아닌 세입자) 전용 계산기
  if (assetType === 'commercial' && transactionType === 'rent') {
    const convertedDeposit = deposit + monthlyRent * 100; // 환산보증금 = 보증금 + (월세 × 100)
    const isSeoul = /서울/.test(data.region);
    const limitManwon = isSeoul ? 90000 : /경기|인천|부산/.test(data.region) ? 69000 : 54000;
    const isProtected = convertedDeposit <= limitManwon;
    const estBreakEvenSales = Math.round(monthlyRent * 7.5); // 통상 임대료 비중 13% 역산 손익분기 매출

    return (
      <section className="rounded-3xl border border-sky-200/80 bg-white p-4 sm:p-6 shadow-[0_6px_24px_rgba(2,132,199,0.06)] space-y-4">
        <div className="flex items-center gap-2">
          <Calculator className="h-5 w-5 text-sky-600" />
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
              상가 가게 얻기 · 월세 부담 & 상가법 보호 계산기
            </h3>
            <p className="text-[11px] text-slate-500">
              보증금과 월세를 넣으면 상가임대차보호법(10년 갱신권) 대상 여부와 필요 매출을 바로 계산합니다
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="space-y-1">
            <div className="flex justify-between text-xs font-bold text-slate-700">
              <span>가게 보증금</span>
              <span className="text-sky-700 font-extrabold tabular-nums">{formatMoney(deposit)}원</span>
            </div>
            <input
              type="range"
              min={500}
              max={30000}
              step={500}
              value={deposit}
              onChange={(e) => setDeposit(Number(e.target.value))}
              className="w-full range-sky"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs font-bold text-slate-700">
              <span>월세 (관리비 별도)</span>
              <span className="text-sky-700 font-extrabold tabular-nums">
                월 {monthlyRent.toLocaleString('ko-KR')}만
              </span>
            </div>
            <input
              type="range"
              min={50}
              max={800}
              step={10}
              value={monthlyRent}
              onChange={(e) => setMonthlyRent(Number(e.target.value))}
              className="w-full range-sky"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3">
            <span className="block text-[10px] font-bold text-slate-500">환산보증금 (보증금+월세×100)</span>
            <span className="text-base font-black text-sky-700 tabular-nums">
              {formatMoney(convertedDeposit)}원
            </span>
          </div>
          <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3">
            <span className="block text-[10px] font-bold text-slate-500">상가임대차법 보호</span>
            <span className={`text-base font-black ${isProtected ? 'text-sky-700' : 'text-amber-700'}`}>
              {isProtected ? '환산보증금 이내 (보호)' : '초과 (특약 확인 필수)'}
            </span>
          </div>
          <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3">
            <span className="block text-[10px] font-bold text-slate-500">권장 최소 월 매출</span>
            <span className="text-base font-black text-slate-900 tabular-nums">
              월 {formatMoney(estBreakEvenSales)}원+
            </span>
          </div>
        </div>

        <div
          className={`rounded-2xl border p-3.5 space-y-1 ${
            isProtected ? 'border-sky-200 bg-sky-50 text-sky-900' : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <p className="text-xs sm:text-sm font-extrabold flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {isProtected
              ? `환산보증금이 지역 기준(${formatMoney(limitManwon)}원) 이내라 법적 보호(임대료 5% 상한 등)를 받기 유리합니다`
              : `환산보증금이 지역 기준(${formatMoney(limitManwon)}원)을 넘어 월세 인상 상한 제한이 적용되지 않을 수 있습니다`}
          </p>
          <p className="text-xs opacity-90">
            월세({monthlyRent}만 원)가 매출의 약 13%를 넘지 않으려면 최소 월 {formatMoney(estBreakEvenSales)}원 이상 매출이 나오는 자리인지 꼭 확인하세요.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-3xl border border-sky-200/80 bg-white p-4 sm:p-6 shadow-[0_6px_24px_rgba(2,132,199,0.06)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calculator className="h-5 w-5 text-sky-600" />
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
              {assetType === 'commercial'
                ? '상가 임대수익률 · 대출이자(RTI) · 공실 계산기'
                : assetType === 'officetel'
                ? '오피스텔 임대수익률 · 실투자금 계산기'
                : '단독·다가구 월세수익 · 대출 계산기'}
            </h3>
            <p className="text-[11px] text-slate-500">
              {transactionType === 'presale'
                ? '분양가와 예상 월세를 넣어 고분양가 여부와 실제 수익률을 검증하세요'
                : '매입가와 보증금·월세를 조절해 세후 순수익률과 공실 버팀력을 확인하세요'}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
        <div className="space-y-1">
          <div className="flex justify-between text-xs font-bold text-slate-700">
            <span>{transactionType === 'presale' ? '분양가' : '매입가'}</span>
            <span className="text-sky-700 font-extrabold tabular-nums">
              {formatMoney(purchasePrice)}원
            </span>
          </div>
          <input
            type="range"
            min={10000}
            max={200000}
            step={1000}
            value={purchasePrice}
            onChange={(e) => setPurchasePrice(Number(e.target.value))}
            className="w-full range-sky"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-xs font-bold text-slate-700">
            <span>예상 보증금</span>
            <span className="text-sky-700 font-extrabold tabular-nums">
              {formatMoney(deposit)}원
            </span>
          </div>
          <input
            type="range"
            min={500}
            max={30000}
            step={500}
            value={deposit}
            onChange={(e) => setDeposit(Number(e.target.value))}
            className="w-full range-sky"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-xs font-bold text-slate-700">
            <span>예상 월세</span>
            <span className="text-sky-700 font-extrabold tabular-nums">
              월 {monthlyRent.toLocaleString('ko-KR')}만
            </span>
          </div>
          <input
            type="range"
            min={40}
            max={800}
            step={10}
            value={monthlyRent}
            onChange={(e) => setMonthlyRent(Number(e.target.value))}
            className="w-full range-sky"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between text-xs font-bold text-slate-700">
            <span>대출(LTV {ltvPercent}%) / 금리</span>
            <span className="text-sky-700 font-extrabold tabular-nums">
              {interestRate.toFixed(1)}%
            </span>
          </div>
          <div className="flex gap-2">
            <input
              type="range"
              min={0}
              max={70}
              step={5}
              value={ltvPercent}
              onChange={(e) => setLtvPercent(Number(e.target.value))}
              className="w-1/2 range-sky"
            />
            <input
              type="range"
              min={3.0}
              max={6.5}
              step={0.1}
              value={interestRate}
              onChange={(e) => setInterestRate(Number(e.target.value))}
              className="w-1/2 range-sky"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
        <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3">
          <span className="block text-[10px] font-bold text-slate-500">총 임대수익률</span>
          <span className="text-base font-black text-sky-700 tabular-nums">
            연 {yieldCalc.grossYield}%
          </span>
        </div>
        <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3">
          <span className="block text-[10px] font-bold text-slate-500">내 현금(대출 제외) 연 수익률</span>
          <span
            className={`text-base font-black tabular-nums ${
              yieldCalc.netYield >= 4.5 ? 'text-sky-700' : 'text-amber-700'
            }`}
          >
            연 {yieldCalc.netYield}%
          </span>
        </div>
        <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3">
          <span className="block text-[10px] font-bold text-slate-500">매달 남는 돈(세전)</span>
          <span className="text-base font-black text-slate-900 tabular-nums">
            월 {yieldCalc.monthlyNetCash.toLocaleString('ko-KR')}만
          </span>
        </div>
        <div className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3">
          <span className="block text-[10px] font-bold text-slate-500">실제 필요 현금</span>
          <span className="text-base font-black text-indigo-700 tabular-nums">
            {formatMoney(yieldCalc.actualCashNeeded)}원
          </span>
        </div>
      </div>

      <div
        className={`rounded-2xl border p-3.5 space-y-1 ${
          yieldCalc.netYield >= 4.5 && yieldCalc.rtiRatio >= 1.5
            ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
            : 'border-amber-200 bg-amber-50 text-amber-900'
        }`}
      >
        <p className="text-xs sm:text-sm font-extrabold flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {yieldCalc.netYield >= 4.5
            ? `대출 포함 실투자 순수익률 연 ${yieldCalc.netYield}%로 양호한 수익 구간입니다`
            : `이자 차감 순수익률이 연 ${yieldCalc.netYield}%로 낮아 분양·매입가 네고가 필요합니다`}
        </p>
        <p className="text-xs opacity-90">
          [보수 기준: 20년 원리금 분할상환 + 공실·관리비 10%({yieldCalc.opExMonthly}만)] 예상 대출 {formatMoney(yieldCalc.loanAmount)}원(월 원리금 {yieldCalc.monthlyInterest}만 원 · 이자만 거치 시 연 {yieldCalc.interestOnlyYield}%) ·
          3개월 버팀 비용 약 {yieldCalc.vacancy3MonthCost.toLocaleString('ko-KR')}만 원
          {assetType === 'commercial'
            ? ` · 은행 대출 심사(RTI) ${yieldCalc.rtiRatio}배 (${yieldCalc.rtiRatio >= 1.5 ? '1.5배↑ 양호' : '1.5배 미만 주의'})`
            : ''}
        </p>
      </div>

      <p className="flex items-center gap-1 text-[11px] text-slate-500">
        <Info className="h-3.5 w-3.5 shrink-0 text-sky-600" />
        취득세 {(yieldCalc.acqTaxRate * 100).toFixed(1)}%(약 {formatMoney(yieldCalc.acqTax)}원) 포함 기준이며, 관리비·부가세·공실 기간을 보수적으로 감안하세요.
      </p>
    </section>
  );
}
