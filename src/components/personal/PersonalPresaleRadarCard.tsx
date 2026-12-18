'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ExternalLink,
  Flame,
  MapPin,
  Search,
  Sparkles,
  Target,
} from 'lucide-react';
import { PresaleNoticeItem } from '@/app/api/upcoming-presales/route';
import { calculateStressDsrProfile } from '@/lib/loanPrograms';
import { parseEncryptedResponse } from '@/lib/payloadCipher';
import {
  evaluateUserSubscription,
  UserSubscriptionProfile,
} from '@/lib/subscriptionEligibility';

interface PersonalPresaleRadarCardProps {
  currentRegion?: string;
  profile: UserSubscriptionProfile;
  annualIncomeManwon: number;
  cashManwon: number;
  onSelectRegionForAnalysis: (region: string) => void;
}

const PRESALE_SCOPES = [
  '서울 전체 (25개 자치구)',
  '경기 남부 (판교·분당·용인·수원·동탄·평택)',
  '경기 북부·인천 (고양·파주·김포·인천)',
  '충청권 (대전·세종·천안·아산·청주)',
  '부산·울산·경남',
  '대구·경북',
  '전국',
];

function inferDefaultScope(region?: string): string {
  if (!region) return PRESALE_SCOPES[0];
  if (region.includes('서울')) return PRESALE_SCOPES[0];
  if (/인천|고양|파주|김포|의정부|양주|남양주/.test(region)) return PRESALE_SCOPES[2];
  if (/경기|수원|용인|성남|화성|평택|안성|과천|하남/.test(region)) return PRESALE_SCOPES[1];
  if (/충남|충북|대전|세종|천안|아산|청주/.test(region)) return PRESALE_SCOPES[3];
  if (/부산|울산|경남/.test(region)) return PRESALE_SCOPES[4];
  if (/대구|경북/.test(region)) return PRESALE_SCOPES[5];
  return PRESALE_SCOPES[0];
}

/**
 * 일반 개인용 모드 전용:
 * 향후 분양 예정·사업 예고 단지(월별·예상 분양가) + 무순위 추가모집(줍줍) + 내 특공/가점/예산 공략 전략 카드
 */
export default function PersonalPresaleRadarCard({
  currentRegion,
  profile,
  annualIncomeManwon,
  cashManwon,
  onSelectRegionForAnalysis,
}: PersonalPresaleRadarCardProps) {
  const [areaScope, setAreaScope] = useState(() => inferDefaultScope(currentRegion));
  const [filterTab, setFilterTab] = useState<'all' | 'upcoming' | 'additional'>('all');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [items, setItems] = useState<PresaleNoticeItem[]>([]);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);

  // 관심 지역(currentRegion)이 변경되면 권역 필터를 자동으로 동기화
  useEffect(() => {
    if (currentRegion) {
      setAreaScope(inferDefaultScope(currentRegion));
    }
  }, [currentRegion]);

  const subEval = useMemo(() => evaluateUserSubscription(profile), [profile]);
  const estimatedBudgetManwon = useMemo(() => {
    const regionForDsr = areaScope === '전국' ? '수도권' : areaScope;
    const dsrProfile = calculateStressDsrProfile({
      region: regionForDsr,
      rateType: 'variable',
      nominalRatePercent: 4.0,
      propertyPriceManwon: cashManwon + annualIncomeManwon * 4,
    });
    const monthlyRate = dsrProfile.dsrScreeningRatePercent / 100 / 12;
    const maxMonthlyPay = (annualIncomeManwon * 0.4) / 12;
    const dsrFactor = (1 - Math.pow(1 + monthlyRate, -360)) / monthlyRate;
    const dsrLimit = Math.round(maxMonthlyPay * dsrFactor);
    return cashManwon + dsrLimit;
  }, [annualIncomeManwon, cashManwon, areaScope]);

  const handleFetchPresales = async (forceRefresh = false, overrideScope?: string) => {
    const targetScope = overrideScope ?? areaScope;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/upcoming-presales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          areaScope: targetScope,
          regionHint: currentRegion || '',
          housingTrack: profile.housingTrack,
          savingsTotalManwon: profile.savingsTotalManwon,
          incomePercentTier: profile.incomePercentTier,
          generalScore: subEval.generalScore,
          multiChildScore: subEval.multiChildScore,
          hasMultiChild: profile.minorChildrenCount >= 2,
          hasNewborn: profile.hasNewbornOrFetus,
          isNewlywed: profile.marriageYears <= 7,
          isFirstLife: profile.isFirstTimeBuyer,
          budgetManwon: estimatedBudgetManwon,
          forceRefresh,
        }),
      });
      const json = await parseEncryptedResponse<{
        error?: string;
        items?: PresaleNoticeItem[];
      }>(res);
      if (!res.ok) {
        throw new Error(json.error || '분양 예정 정보 조회에 실패했습니다.');
      }
      setItems(json.items || []);
      setHasLoadedOnce(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '조회 중 오류가 발생했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  const visibleItems = useMemo(() => {
    if (filterTab === 'all') return items;
    return items.filter((it) => it.category === filterTab);
  }, [items, filterTab]);

  const upcomingCount = items.filter((i) => i.category === 'upcoming').length;
  const additionalCount = items.filter((i) => i.category === 'additional').length;

  return (
    <section className="rounded-3xl border border-sky-200/90 bg-white p-4 sm:p-6 shadow-[0_6px_24px_rgba(2,132,199,0.08)] space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[10px] font-extrabold text-sky-700">
            <Calendar className="h-3 w-3" />
            청약홈 공고 + 사업예고 실시간 조회
          </span>
          <h3 className="text-base sm:text-lg font-black text-slate-900">
            분양 예정 · 사업 예고 & 추가모집(줍줍) 내 공략 전략
          </h3>
          <p className="text-xs text-slate-500">
            몇 월에 어디서 얼마에 분양하는지, 잔여세대 추가모집은 어디인지 찾고 내 점수(일반 {subEval.generalScore}점
            {profile.minorChildrenCount >= 2 ? ` · 다자녀 ${subEval.multiChildScore}점` : ''}) 기준 전략을 매칭합니다.
          </p>
        </div>
      </div>

      {/* 권역 선택 + 조회 버튼 */}
      <div className="rounded-2xl border border-sky-100 bg-sky-50/40 p-3.5 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {PRESALE_SCOPES.map((sc) => (
            <button
              key={sc}
              type="button"
              disabled={isLoading}
              onClick={() => {
                setAreaScope(sc);
                void handleFetchPresales(false, sc);
              }}
              className={`rounded-xl px-2.5 py-1.5 text-xs font-bold transition disabled:opacity-50 ${
                areaScope === sc
                  ? 'border-2 border-sky-600 bg-white text-sky-700 shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:border-sky-300'
              }`}
            >
              {sc}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => handleFetchPresales(hasLoadedOnce)}
          disabled={isLoading}
          className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-white hover:bg-sky-500 disabled:opacity-50 transition shadow-sm"
        >
          <Sparkles className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
          <span>
            {isLoading
              ? '청약홈 공고와 분양 예정 단지를 찾는 중...'
              : hasLoadedOnce
              ? '선택 권역 분양예정 · 추가모집 다시 불러오기'
              : '분양 예정 · 사업 예고 · 추가모집(줍줍) 조회하기'}
          </span>
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* 필터 탭 & 결과 카드 */}
      {hasLoadedOnce && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-1 rounded-2xl border border-slate-200 bg-slate-50 p-1">
            <button
              type="button"
              onClick={() => setFilterTab('all')}
              className={`rounded-xl py-2 text-xs font-extrabold transition ${
                filterTab === 'all'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              전체 ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('upcoming')}
              className={`rounded-xl py-2 text-xs font-extrabold transition ${
                filterTab === 'upcoming'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              📅 분양 예정 ({upcomingCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('additional')}
              className={`rounded-xl py-2 text-xs font-extrabold transition ${
                filterTab === 'additional'
                  ? 'bg-amber-500 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              🔥 추가모집 ({additionalCount})
            </button>
          </div>

          {visibleItems.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-500">
              선택한 조건에 해당하는 단지가 없습니다. 권역이나 탭을 바꿔보세요.
            </div>
          ) : (
            <div className="space-y-2.5">
              {visibleItems.map((it) => {
                const isAdd = it.category === 'additional';
                return (
                  <div
                    key={it.id}
                    className={`rounded-2xl border p-4 space-y-2.5 ${
                      isAdd
                        ? 'border-amber-200 bg-amber-50/40'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                              isAdd
                                ? 'bg-amber-500 text-white'
                                : 'bg-sky-600 text-white'
                            }`}
                          >
                            {isAdd ? <Flame className="h-3 w-3" /> : <Calendar className="h-3 w-3" />}
                            {it.scheduleLabel}
                          </span>
                          <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                            {it.isOfficialApplyhome ? '✓ 청약홈 실공고' : it.supplyNature}
                          </span>
                        </div>

                        <h4 className="text-sm sm:text-base font-black text-slate-900">
                          {it.complexName}
                        </h4>
                        <p className="text-xs text-slate-600 flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-sky-600 shrink-0" />
                          <span>{it.location}</span>
                          <span className="text-slate-300">·</span>
                          <span className="font-semibold">{it.scaleLabel}</span>
                        </p>
                      </div>

                      <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-right">
                        <span className="block text-[10px] font-bold text-sky-700">
                          예상·공고 분양가
                        </span>
                        <span className="text-xs sm:text-sm font-black text-sky-900">
                          {it.priceLabel}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed">{it.highlight}</p>

                    {/* 내 상황 맞춤 공략 전략 */}
                    <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-3 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-sky-900">
                          <Target className="h-3.5 w-3.5 text-sky-600" />
                          내 상황 추천 전형: {it.recommendedTrack}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-700 leading-relaxed">
                        {it.personalStrategy}
                      </p>
                      {typeof it.estimatedPriceManwon === 'number' && it.estimatedPriceManwon > 0 ? (
                        (() => {
                          const down10 = Math.round(it.estimatedPriceManwon * 0.1);
                          const down20 = Math.round(it.estimatedPriceManwon * 0.2);
                          if (cashManwon < down10) {
                            return (
                              <p className="text-[11px] font-bold text-rose-700">
                                • 계약금(10% · 약 {down10.toLocaleString('ko-KR')}만) 현금 부족 — 선당후곰 주의
                              </p>
                            );
                          }
                          if (cashManwon < down20) {
                            return (
                              <p className="text-[11px] font-bold text-amber-700">
                                • 계약금 10% 가능(20% 단지·발코니 확장비 추가 현금 주의)
                              </p>
                            );
                          }
                          return null;
                        })()
                      ) : (
                        <p className="text-[10px] text-slate-500">
                          • 모집공고문 확정 분양가 확인 후 계약금(10~20%) 및 잔금 DSR 점검 필요
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {it.isOfficialApplyhome || isAdd ? (
                          <>
                            <a
                              href="https://www.applyhome.co.kr"
                              target="_blank"
                              rel="noopener noreferrer"
                              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-extrabold text-white shadow-sm transition ${
                                isAdd
                                  ? 'bg-amber-500 hover:bg-amber-400'
                                  : 'bg-sky-600 hover:bg-sky-500'
                              }`}
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              청약홈 바로 신청하기
                            </a>
                            {it.sourceUrl && it.sourceUrl !== 'https://www.applyhome.co.kr' && (
                              <a
                                href={it.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-sky-300 hover:text-sky-700 transition"
                              >
                                공고문
                              </a>
                            )}
                          </>
                        ) : (
                          <a
                            href={it.sourceUrl || 'https://www.applyhome.co.kr'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-700 hover:bg-sky-100 transition"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            청약홈 일정 확인
                          </a>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectRegionForAnalysis(it.location)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-slate-800 transition"
                      >
                        <Search className="h-3 w-3" />
                        이 동네 입지·전세안전 정밀 분석
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
