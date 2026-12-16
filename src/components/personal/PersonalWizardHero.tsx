'use client';

import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  MapPin,
  Search,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { calculateStressDsrProfile } from '@/lib/loanPrograms';
import { getPersonalAssetMeta, PERSONAL_ASSETS } from '@/lib/propertyTypes';
import { PersonalAssetType, TransactionType } from '@/types/analysis';

interface PersonalWizardHeroProps {
  assetType: PersonalAssetType;
  transactionType: TransactionType;
  annualIncomeManwon: number;
  cashManwon: number;
  onSelectAssetType: (asset: PersonalAssetType) => void;
  onSelectTransactionType: (tx: TransactionType) => void;
  onChangeIncome: (val: number) => void;
  onChangeCash: (val: number) => void;
  onOpenRecommend: () => void;
  onOpenSpecialTab: () => void;
  onQuickSearch: (region: string) => void;
  onFocusSearchBar: () => void;
}

function formatMoney(manwon: number): string {
  const eok = Math.floor(manwon / 10000);
  const rem = manwon % 10000;
  if (eok > 0 && rem > 0) return `${eok}억 ${rem.toLocaleString('ko-KR')}만`;
  if (eok > 0) return `${eok}억`;
  return `${rem.toLocaleString('ko-KR')}만`;
}

interface Step2Option {
  tx: TransactionType;
  emoji: string;
  title: string;
  desc: string;
}

function getStep2Options(assetType: PersonalAssetType): Step2Option[] {
  if (assetType === 'land') {
    return [
      {
        tx: 'purchase',
        emoji: '🏡',
        title: '내 집 짓기 · 전원/주말용 땅 사기',
        desc: '맹지·도로접도·건축 가능 여부를 먼저 체크합니다',
      },
      {
        tx: 'purchase',
        emoji: '📈',
        title: '미래 가치 보고 장기 투자 땅 사기',
        desc: '공시지가 대비 급매·교통/개발 호재를 봅니다',
      },
    ];
  }
  if (assetType === 'commercial') {
    return [
      {
        tx: 'presale',
        emoji: '🏗️',
        title: '새 상가 분양받기',
        desc: '고분양가 거품·배후세대·예상 수익률 체크',
      },
      {
        tx: 'purchase',
        emoji: '🏪',
        title: '기존 상가 사기 (매입)',
        desc: '임차인 승계·대출(RTI)·공실 위험 체크',
      },
      {
        tx: 'rent',
        emoji: '🔑',
        title: '상가 임차(창업) 얻기',
        desc: '적정 월세·권리금·상가임대차보호법 체크',
      },
    ];
  }
  if (assetType === 'apt') {
    return [
      {
        tx: 'presale',
        emoji: '📝',
        title: '새 아파트 분양 · 청약(특공) 받기',
        desc: '다자녀·신혼·생애최초 특공 + 분양예정·줍줍 찾기',
      },
      {
        tx: 'purchase',
        emoji: '🏠',
        title: '기존 아파트 사기 (매매)',
        desc: '실거래 시세·내 연봉 대출 한도·학군 분석',
      },
      {
        tx: 'rent',
        emoji: '🔑',
        title: '전세 · 월세 구하기',
        desc: '깡통전세 위험·보증보험·생활권 체크',
      },
    ];
  }
  return [
    {
      tx: 'presale',
      emoji: '🏗️',
      title:
        assetType === 'house'
          ? '신축 단독·타운하우스 분양·매입'
          : `새 ${getPersonalAssetMeta(assetType).label} 분양받기`,
      desc:
        assetType === 'house'
          ? '택지·전원주택 분양가 적정성·도로접도 체크'
          : '분양가 적정성·공급과잉·예상 수익성 체크',
    },
    {
      tx: 'purchase',
      emoji: '🏠',
      title: `기존 ${getPersonalAssetMeta(assetType).label} 사기 (매매)`,
      desc: '급매 시세·수익률·위반건축물·대출 한도',
    },
    {
      tx: 'rent',
      emoji: '🔑',
      title: '전세 · 월세 구하기',
      desc: 'HUG 126% 보증보험·선순위 근저당 안전 확인',
    },
  ];
}

const POPULAR_BY_ASSET: Record<PersonalAssetType, string[]> = {
  apt: ['서울특별시 강남구 개포동', '경기도 성남시 분당구 정자동', '서울특별시 마포구 아현동'],
  officetel: ['서울특별시 영등포구 여의도동', '서울특별시 마포구 공덕동', '경기도 성남시 분당구 정자동'],
  villa: ['서울특별시 마포구 연남동', '서울특별시 동작구 사당동', '서울특별시 관악구 신림동'],
  commercial: ['서울특별시 강남구 개포동', '경기도 성남시 분당구 정자동', '서울특별시 마포구 공덕동'],
  house: ['서울특별시 성북구 성북동', '경기도 용인시 수지구', '경기도 양평군 양평읍'],
  land: ['경기도 안성시 원곡면', '경기도 용인시 처인구', '충청남도 아산시 탕정면'],
};

/**
 * 스마트폰 최적화 20고개(Step 1 → Step 2 → Step 3) 집중 위저드
 * - 한 번에 한 가지 질문만 보여줘서 복잡한 메뉴 혼선을 완전히 없앱니다.
 */
export default function PersonalWizardHero({
  assetType,
  transactionType,
  annualIncomeManwon,
  cashManwon,
  onSelectAssetType,
  onSelectTransactionType,
  onChangeIncome,
  onChangeCash,
  onOpenRecommend,
  onOpenSpecialTab,
  onQuickSearch,
  onFocusSearchBar,
}: PersonalWizardHeroProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [step2ChoiceIdx, setStep2ChoiceIdx] = useState<number>(0);
  const [inlineRegion, setInlineRegion] = useState('');

  const assetMeta = getPersonalAssetMeta(assetType);
  const step2Options = getStep2Options(assetType);
  const selectedStep2 = step2Options[step2ChoiceIdx] || step2Options[0];
  // 스트레스 DSR 3단계(수도권 보수 기본값) 반영 현실적 가용 예산
  const dsrProfile = calculateStressDsrProfile({
    region: '수도권',
    rateType: 'variable',
    nominalRatePercent: 4.0,
    propertyPriceManwon: cashManwon + annualIncomeManwon * 4,
  });
  const monthlyRate = dsrProfile.dsrScreeningRatePercent / 100 / 12;
  const maxMonthlyPay = (annualIncomeManwon * 0.4) / 12;
  const dsrFactor = (1 - Math.pow(1 + monthlyRate, -360)) / monthlyRate;
  const estimatedBudget = cashManwon + Math.round(maxMonthlyPay * dsrFactor);

  return (
    <section className="rounded-3xl border border-sky-200/90 bg-gradient-to-br from-sky-50/80 via-white to-blue-50/50 p-5 sm:p-7 shadow-[0_10px_32px_rgba(2,132,199,0.08)] space-y-5">
      {/* 상단 진행 스텝 표시 & 이전 선택 요약 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {[1, 2, 3].map((s) => (
            <span
              key={s}
              className={`inline-flex items-center justify-center rounded-full px-2.5 py-0.5 text-[11px] font-extrabold transition ${
                step === s
                  ? 'bg-sky-600 text-white shadow-sm'
                  : step > s
                  ? 'bg-sky-100 text-sky-700'
                  : 'bg-slate-100 text-slate-400'
              }`}
            >
              {s}단계
            </span>
          ))}
        </div>

        {step > 1 && (
          <button
            type="button"
            onClick={() => setStep((prev) => (prev === 3 ? 2 : 1))}
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:border-sky-300 hover:text-sky-700 transition"
          >
            <ArrowLeft className="h-3 w-3" />
            이전 질문
          </button>
        )}
      </div>

      {/* STEP 1: 무엇을 알아보고 계신가요? (6가지 중 1개만 고르기 + 1초 바로 탐색 숏컷) */}
      {step === 1 && (
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200/80 bg-amber-50/80 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-800">
                질문 1 / 3 · 공적 데이터 입지·상권 검증
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-slate-900">
                어느 동네·상권의 안전성과 가치를 검증해 볼까요?
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                개별 호가 매물 대신 국토부 실거래·전세안전·학군·공매/경매 데이터를 유형별로 정밀 검증합니다.
              </p>
            </div>
            <img
              src="/assets/hero-building-3d.jpg"
              alt="우리 동네 3D 보금자리"
              className="w-14 h-14 sm:w-20 sm:h-20 rounded-2xl object-cover border border-sky-200 shadow-sm shrink-0"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {PERSONAL_ASSETS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectAssetType(item.id);
                  if (!item.allowedTransactions.includes(transactionType)) {
                    onSelectTransactionType(item.allowedTransactions[0]);
                  }
                  setStep2ChoiceIdx(0);
                  setStep(2);
                }}
                className="group text-left rounded-2xl border border-slate-200 bg-white p-4 hover:border-sky-500 hover:shadow-md active:scale-[0.98] transition space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-2xl">{item.emoji}</span>
                  <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-sky-600 group-hover:translate-x-0.5 transition" />
                </div>
                <p className="text-sm sm:text-base font-black text-slate-900">{item.label}</p>
                <p className="text-[11px] text-slate-500 line-clamp-1">{item.subtitle}</p>
              </button>
            ))}
          </div>

          {/* 1초 법칙: 3단계 강제 없이 인기 동네·검색·TOP 5 즉시 진입 */}
          <div className="rounded-2xl border border-sky-100 bg-white/85 p-3 space-y-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <span className="shrink-0 text-[11px] font-extrabold text-sky-700">
                바로 보기:
              </span>
              {(POPULAR_BY_ASSET[assetType] || POPULAR_BY_ASSET.apt).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => onQuickSearch(loc)}
                  className="shrink-0 rounded-full border border-sky-200 bg-sky-50/70 px-2.5 py-1 text-[11px] font-bold text-sky-800 hover:bg-sky-100 transition"
                >
                  {loc}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onFocusSearchBar}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-extrabold text-slate-700 hover:border-sky-300 hover:text-sky-700 transition"
              >
                <Search className="h-3.5 w-3.5" />
                동네 직접 검색하기
              </button>
              <button
                type="button"
                onClick={onOpenRecommend}
                className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-sky-500 transition"
              >
                <Award className="h-3.5 w-3.5" />
                내 예산 유망 동네 TOP 5
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: 어떻게 구하시나요? (방금 고른 유형에 해당하는 선택지만 표시) */}
      {step === 2 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5">
              <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-extrabold text-sky-800">
                {assetMeta.emoji} {assetMeta.label} 선택됨
              </span>
              <span className="text-xs font-extrabold text-sky-700">질문 2 / 3</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900">
              {assetMeta.label}, 어떤 방식으로 알아보세요?
            </h2>
          </div>

          <div className="space-y-2.5">
            {step2Options.map((opt, idx) => (
              <button
                key={`${opt.tx}-${idx}`}
                type="button"
                onClick={() => {
                  onSelectTransactionType(opt.tx);
                  setStep2ChoiceIdx(idx);
                  setStep(3);
                }}
                className="group w-full text-left rounded-2xl border border-slate-200 bg-white p-4 hover:border-sky-500 hover:shadow-md active:scale-[0.99] transition flex items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <span className="text-2xl shrink-0">{opt.emoji}</span>
                  <div>
                    <p className="text-sm sm:text-base font-black text-slate-900">{opt.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">{opt.desc}</p>
                  </div>
                </div>
                <ArrowRight className="h-5 w-5 text-slate-300 group-hover:text-sky-600 shrink-0 transition" />
              </button>
            ))}
          </div>

          {/* 1초 법칙: 3단계 강제 없이 인기 동네·검색·TOP 5 즉시 진입 */}
          <div className="rounded-2xl border border-sky-100 bg-white/85 p-3 space-y-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <span className="shrink-0 text-[11px] font-extrabold text-sky-700">
                바로 보기:
              </span>
              {(POPULAR_BY_ASSET[assetType] || POPULAR_BY_ASSET.apt).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => onQuickSearch(loc)}
                  className="shrink-0 rounded-full border border-sky-200 bg-sky-50/70 px-2.5 py-1 text-[11px] font-bold text-sky-800 hover:bg-sky-100 transition"
                >
                  {loc}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onFocusSearchBar}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-extrabold text-slate-700 hover:border-sky-300 hover:text-sky-700 transition"
              >
                <Search className="h-3.5 w-3.5" />
                동네 직접 검색하기
              </button>
              <button
                type="button"
                onClick={onOpenRecommend}
                className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-sky-500 transition"
              >
                <Award className="h-3.5 w-3.5" />
                내 예산 유망 동네 TOP 5
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: 선택 완료! 이제 딱 맞는 맞춤 액션 실행 */}
      {step === 3 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <span className="block text-xs font-extrabold text-sky-700">
              질문 3 / 3 · 예산 설정 & 데이터 검증 시작
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-600 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
                <CheckCircle2 className="h-3 w-3" />
                {assetMeta.emoji} {assetMeta.label} · {selectedStep2.title}
              </span>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="text-[11px] font-bold text-sky-700 underline underline-offset-2"
              >
                처음부터 다시 고르기
              </button>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900">
              내 조건만 맞추면 바로 찾아드립니다
            </h2>
          </div>

          {/* 내 예산 빠른 입력 */}
          <div className="rounded-2xl border border-sky-200/80 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                <Wallet className="h-4 w-4 text-sky-600" />
                내 예상 예산 (연봉+현금 · 일반 주담대 기준)
              </span>
              <span className="rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-xs font-black text-sky-700 tabular-nums">
                일반 약 {formatMoney(estimatedBudget)}원 (특례 시 최대 +{formatMoney(Math.round(annualIncomeManwon * 2.4))}원)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-slate-600">
                  <span>연봉 (부부합산)</span>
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
                <div className="flex justify-between text-[11px] font-bold text-slate-600">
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
            </div>
          </div>

          {/* 선택한 유형·방식에 딱 맞는 핵심 액션 버튼 2~3개 */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onOpenRecommend}
              className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 rounded-2xl bg-sky-600 px-5 py-3 text-sm sm:text-base font-extrabold text-white shadow-md hover:bg-sky-500 active:scale-[0.99] transition"
            >
              <Compass className="h-5 w-5" />
              <span>내 예산에 맞는 {assetMeta.label} 지역 TOP 5 추천받기</span>
            </button>

            <div className="space-y-2">
              <button
                type="button"
                onClick={onOpenSpecialTab}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-2xl border border-sky-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-extrabold text-sky-800 hover:bg-sky-50 transition"
              >
                {assetType === 'apt' && transactionType === 'presale' ? (
                  <>
                    <Award className="h-4 w-4 text-sky-600" />
                    <span>내 청약·특공(다자녀) & 무순위(줍줍) 찾기</span>
                  </>
                ) : (
                  <>
                    <ClipboardCheck className="h-4 w-4 text-sky-600" />
                    <span>{assetMeta.label} 계약 전 필수 체크리스트</span>
                  </>
                )}
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (inlineRegion.trim()) {
                    onQuickSearch(inlineRegion.trim());
                  } else {
                    onFocusSearchBar();
                  }
                }}
                className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 pl-3 focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-100 transition"
              >
                <Search className="h-4 w-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={inlineRegion}
                  onChange={(e) => setInlineRegion(e.target.value)}
                  placeholder={`직접 동네 입력 (예: 개포동) → ${assetMeta.label} 바로 검증`}
                  className="w-full bg-transparent text-xs sm:text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-sky-700 transition"
                >
                  바로 검증
                </button>
              </form>
            </div>
          </div>

          {/* 해당 유형 인기 지역 바로 분석 */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] font-bold text-slate-500 mr-1 flex items-center gap-1">
              <MapPin className="h-3 w-3 text-sky-600" />
              바로 분석해보기:
            </span>
            {(POPULAR_BY_ASSET[assetType] || POPULAR_BY_ASSET.apt).map((addr) => (
              <button
                key={addr}
                type="button"
                onClick={() => onQuickSearch(addr)}
                className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-sky-400 hover:text-sky-700 transition"
              >
                <Sparkles className="inline h-3 w-3 text-sky-500 mr-0.5" />
                {addr.split(' ').slice(-2).join(' ')}
              </button>
            ))}
          </div>

          {/* 1초 법칙: 3단계 강제 없이 인기 동네·검색·TOP 5 즉시 진입 */}
          <div className="rounded-2xl border border-sky-100 bg-white/85 p-3 space-y-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <span className="shrink-0 text-[11px] font-extrabold text-sky-700">
                바로 보기:
              </span>
              {(POPULAR_BY_ASSET[assetType] || POPULAR_BY_ASSET.apt).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => onQuickSearch(loc)}
                  className="shrink-0 rounded-full border border-sky-200 bg-sky-50/70 px-2.5 py-1 text-[11px] font-bold text-sky-800 hover:bg-sky-100 transition"
                >
                  {loc}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onFocusSearchBar}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-extrabold text-slate-700 hover:border-sky-300 hover:text-sky-700 transition"
              >
                <Search className="h-3.5 w-3.5" />
                동네 직접 검색하기
              </button>
              <button
                type="button"
                onClick={onOpenRecommend}
                className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-sky-500 transition"
              >
                <Award className="h-3.5 w-3.5" />
                내 예산 유망 동네 TOP 5
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
