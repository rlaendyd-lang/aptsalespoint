'use client';

import Image from 'next/image';
import { useMemo } from 'react';
import { ArrowRight, Compass, HeartHandshake, MapPin, ShieldCheck, Wallet } from 'lucide-react';
import {
  getPersonalAssetMeta,
  PERSONAL_LIFESTYLES,
  PersonalLifestyleId,
  TRANSACTION_TYPES,
} from '@/lib/propertyTypes';
import { PersonalAssetType, TransactionType } from '@/types/analysis';

interface PersonalHeroSectionProps {
  assetType: PersonalAssetType;
  transactionType: TransactionType;
  lifestyleId: PersonalLifestyleId;
  onSelectLifestyle: (id: PersonalLifestyleId) => void;
  annualIncomeManwon: number;
  cashManwon: number;
  onChangeIncome: (val: number) => void;
  onChangeCash: (val: number) => void;
  onOpenRecommend: () => void;
  onQuickSearch: (region: string) => void;
}

const POPULAR_NEIGHBORHOODS = [
  '서울특별시 강남구 개포동',
  '경기도 성남시 분당구 정자동',
  '서울특별시 마포구 아현동',
  '경기도 수원시 영통구 영통동',
];

function formatKoreanMoney(manwon: number): string {
  const eok = Math.floor(manwon / 10000);
  const rem = manwon % 10000;
  if (eok > 0 && rem > 0) return `${eok}억 ${rem.toLocaleString('ko-KR')}만`;
  if (eok > 0) return `${eok}억`;
  return `${rem.toLocaleString('ko-KR')}만`;
}

/**
 * 일반 개인(실거주·내집마련·전월세) 전용 미검색 첫 화면 Hero
 * - 시행사 용어(지번·사업성·개발후보지)를 완전히 배제하고 내 상황·예산·맞춤 동네 찾기로 구성합니다.
 */
export default function PersonalHeroSection({
  assetType,
  transactionType,
  lifestyleId,
  onSelectLifestyle,
  annualIncomeManwon,
  cashManwon,
  onChangeIncome,
  onChangeCash,
  onOpenRecommend,
  onQuickSearch,
}: PersonalHeroSectionProps) {
  const assetMeta = getPersonalAssetMeta(assetType);
  const txMeta =
    TRANSACTION_TYPES.find((t) => t.id === transactionType) || TRANSACTION_TYPES[0];
  const txLabel =
    assetType === 'commercial' && transactionType === 'rent'
      ? txMeta.commercialLabel || '임대·월세'
      : txMeta.label;
  const estimatedBudget = useMemo(() => {
    // 연봉 기준 보수적 주담대 한도(DSR 40%, 30년 만기, 금리 4.0% 가정 약 5.2배) + 보유 현금
    const maxLoan = Math.round(annualIncomeManwon * 5.2);
    return {
      maxLoan,
      totalBudget: cashManwon + maxLoan,
    };
  }, [annualIncomeManwon, cashManwon]);

  return (
    <section className="rounded-3xl border border-sky-200/80 bg-gradient-to-br from-sky-50/90 via-white to-blue-50/60 p-5 sm:p-7 shadow-[0_10px_32px_rgba(2,132,199,0.08)] space-y-5">
      {/* 상단 헤드라인 + 3D 일러스트 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2 max-w-xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-[11px] font-extrabold text-sky-700">
            <HeartHandshake className="h-3.5 w-3.5" />
            {assetMeta.emoji} {assetMeta.label} · {txLabel} 맞춤 가이드
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 leading-snug">
            {assetType === 'apt'
              ? '어느 동네로 이사·내집마련을 알아보세요?'
              : assetType === 'commercial'
              ? '어느 상권의 상가 분양·매입을 알아보세요?'
              : assetType === 'land'
              ? '어느 지역의 토지 매입을 알아보세요?'
              : `어느 동네의 ${assetMeta.label} ${txLabel}을 알아보세요?`}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {assetType === 'commercial'
              ? '고분양가 거품·공실 위험·임대수익률(캡레이트)·대출(RTI)까지 꼼꼼히 따져드립니다.'
              : assetType === 'land'
              ? '맹지·개발제한(그린벨트)·농지/임야 전용·공시지가 대비 급매 여부까지 바로 확인하세요.'
              : '전세 안전·실거래 시세·내 대출/수익률·5~10년 뒤 변화까지 한눈에 확인하세요.'}
          </p>
        </div>

        <Image
          src="/assets/hero-building-3d.jpg"
          alt="우리 가족 새 보금자리 일러스트"
          width={112}
          height={112}
          className="w-16 h-16 sm:w-28 sm:h-28 rounded-2xl object-cover border border-sky-200 shadow-sm shrink-0"
        />
      </div>

      {/* 1. 선택 유형별 상황/관심사 */}
      {assetType === 'apt' ? (
        <div className="space-y-2">
          <span className="block text-xs font-extrabold text-slate-800">
            1. 지금 나의 주거 상황은 무엇인가요?
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {PERSONAL_LIFESTYLES.map((item) => {
              const active = lifestyleId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectLifestyle(item.id)}
                  className={`text-left rounded-2xl border p-3 transition active:scale-[0.99] ${
                    active
                      ? 'border-2 border-sky-600 bg-white shadow-sm ring-2 ring-sky-500/15'
                      : 'border-slate-200 bg-white/80 hover:border-sky-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-slate-900">
                    <span>{item.emoji}</span>
                    <span className="truncate">{item.shortLabel}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-1">
                    {item.subtitle}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <span className="block text-xs font-extrabold text-slate-800">
            1. {assetMeta.label}({txLabel}) 핵심 점검 포인트
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {assetMeta.focusChips.map((chip) => (
              <div
                key={chip}
                className="rounded-2xl border border-sky-200 bg-white/90 px-3 py-2.5 text-xs font-extrabold text-sky-900 shadow-sm"
              >
                ✓ {chip}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. 내 예산 빠른 계산 바 */}
      <div className="rounded-2xl border border-sky-200/80 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
            <Wallet className="h-4 w-4 text-sky-600" />
            2. 내 예상 예산 미리 맞춰보기 (선택)
          </span>
          <span className="rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[11px] font-extrabold text-sky-700 tabular-nums">
            예상 가용 자금 약 {formatKoreanMoney(estimatedBudget.totalBudget)}원
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] font-bold text-slate-600">
              <span>연봉 (부부합산)</span>
              <span className="text-sky-700 font-extrabold tabular-nums">
                {formatKoreanMoney(annualIncomeManwon)}원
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
                {formatKoreanMoney(cashManwon)}원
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

      {/* 3. 메인 CTA + 인기 동네 바로 보기 */}
      <div className="space-y-3">
        <button
          type="button"
          onClick={onOpenRecommend}
          className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 rounded-2xl bg-sky-600 px-5 py-3 text-sm sm:text-base font-extrabold text-white shadow-md hover:bg-sky-500 active:scale-[0.99] transition"
        >
          <Compass className="h-5 w-5" />
          <span>
            내 예산·조건 맞춤 {assetMeta.label} 유망 동네 TOP 5 찾기
          </span>
          <ArrowRight className="h-4 w-4" />
        </button>

        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[11px] font-bold text-slate-500 mr-1 flex items-center gap-1">
            <MapPin className="h-3 w-3 text-sky-600" />
            많이 찾는 동네:
          </span>
          {POPULAR_NEIGHBORHOODS.map((addr) => (
            <button
              key={addr}
              type="button"
              onClick={() => onQuickSearch(addr)}
              className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-sky-400 hover:text-sky-700 transition"
            >
              {addr.split(' ').slice(-2).join(' ')}
            </button>
          ))}
        </div>

        <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-sky-600 shrink-0" />
          국토부 실거래·브이월드·학군·경매 공적 데이터를 바탕으로 과장 없는 보수적 점수를 제공합니다.
        </p>
      </div>
    </section>
  );
}
