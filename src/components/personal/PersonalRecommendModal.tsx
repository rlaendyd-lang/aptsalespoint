'use client';

import { useState } from 'react';
import {
  Compass,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  getPersonalAssetMeta,
  getPropertyTypeMeta,
  PERSONAL_ASSETS,
  TRANSACTION_TYPES,
} from '@/lib/propertyTypes';
import { parseEncryptedResponse } from '@/lib/payloadCipher';
import { getScoreGradeInfo } from '@/lib/scoring';
import {
  PersonalAssetType,
  PropertyType,
  RecommendedSite,
  TransactionType,
} from '@/types/analysis';

interface PersonalRecommendModalProps {
  isOpen: boolean;
  assetType: PersonalAssetType;
  transactionType: TransactionType;
  subscriptionFocusHint?: string | null;
  budgetManwon?: number;
  onSelectAssetType: (id: PersonalAssetType) => void;
  onSelectTransactionType: (tx: TransactionType) => void;
  onClose: () => void;
  onSelectRegion: (
    region: string,
    futureOverride?: {
      currentScore?: number;
      targetScore: number;
      catalyst: string;
      targetScore10Y?: number;
    },
    propertyType?: PropertyType,
    representativeLot?: string
  ) => void;
}

const AREA_SCOPES = [
  '서울 전체 (25개 자치구)',
  '서울 강남·서초·송파·강동',
  '서울 마포·용산·성동·광진·중구',
  '서울 영등포·양천·강서·구로·관악',
  '서울 노원·도봉·성북·은평·동대문',
  '수도권 남부 (판교·분당·용인·수원·동탄·평택)',
  '수도권 북부·서부 (파주·고양·김포·인천)',
  '충청권 (아산·천안·청주·대전·세종)',
  '부산·울산·경남',
  '대구·경북',
  '호남권 (광주·전남·전북)',
  '강원·제주권',
  '전국',
];

const CONDITIONS_BY_ASSET: Record<PersonalAssetType, string[]> = {
  apt: [
    '우수 학군·예체능·AI교육 + 저평가 주거지',
    '신설 교통망(GTX·전철) 호재 + 출퇴근 편리',
    '향후 3년 신축 공급 부족(집값 방어) 지역',
    '전세가율 안정·보증금 안심 실거주 유망지',
  ],
  officetel: [
    '초역세권 직주근접·월세 수익률 5%+ 유망지',
    '공급과잉 적은 오피스텔 실수요 탄탄 지역',
    '전세가율 안정·HUG 보증보험 안전 지역',
  ],
  villa: [
    '도보 5분 역세권·HUG 126% 전세안전 지역',
    '모아타운·재개발 노후도 기대 신축/구축',
    '전세가율 70% 이하 깡통전세 안전 가성비 지역',
  ],
  commercial: [
    '배후 3,000세대+ 항아리상권·공실 적은 상가',
    '역세권 코너 유동인구·임대수익률 5%+ 지역',
    '신도시·교통망 개통 수혜 상권 저평가 구역',
  ],
  house: [
    '대학가·역세권 월세수익 다가구·단독 유망지',
    '대지지분 높고 조용한 주거·타운하우스 입지',
    '향후 정비사업·도로 개통 가치 상승 지역',
  ],
  land: [
    '맹지 아닌 도로 접도·계획관리/주거지 급매',
    '공시지가 대비 저평가(3배 이하) 전원·신축 부지',
    '광역철도·IC 신설 인접 장기 보유 유망 토지',
  ],
};

/**
 * 일반 개인용 모드 전용: 내 상황·조건 맞춤 살기 좋은 동네 TOP 5 추천 모달
 * - 시행사/개발자용 땅값 계산기·다필지 합필·공장/데이터센터 요소를 완전히 배제했습니다.
 */
function formatBudgetLabel(manwon: number): string {
  const eok = Math.floor(manwon / 10000);
  const rem = manwon % 10000;
  if (eok > 0 && rem > 0) return `${eok}억 ${rem.toLocaleString('ko-KR')}만`;
  if (eok > 0) return `${eok}억`;
  return `${rem.toLocaleString('ko-KR')}만`;
}

export default function PersonalRecommendModal({
  isOpen,
  assetType,
  transactionType,
  subscriptionFocusHint,
  budgetManwon,
  onSelectAssetType,
  onSelectTransactionType,
  onClose,
  onSelectRegion,
}: PersonalRecommendModalProps) {
  const assetMeta = getPersonalAssetMeta(assetType);
  const conditionsList = CONDITIONS_BY_ASSET[assetType] || CONDITIONS_BY_ASSET.apt;
  const [areaScope, setAreaScope] = useState(AREA_SCOPES[0]);
  const [condition, setCondition] = useState(conditionsList[0]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sites, setSites] = useState<RecommendedSite[]>([]);
  const [excludedRegions, setExcludedRegions] = useState<string[]>([]);

  if (!isOpen) return null;

  const activeCondition = conditionsList.includes(condition)
    ? condition
    : conditionsList[0];

  const handleFind = async (excludePrev = false) => {
    setIsLoading(true);
    setErrorMsg(null);
    const nextExcluded = excludePrev
      ? Array.from(new Set([...excludedRegions, ...sites.map((s) => s.region)]))
      : [];
    if (excludePrev) {
      setExcludedRegions(nextExcluded);
    } else {
      setExcludedRegions([]);
    }

    const txMeta = TRANSACTION_TYPES.find((t) => t.id === transactionType);
    const txLabel =
      assetType === 'commercial' && transactionType === 'rent'
        ? txMeta?.commercialLabel || '임대·월세'
        : txMeta?.label || '매매';

    try {
      const res = await fetch('/api/recommend-sites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          areaScope,
          focus: subscriptionFocusHint
            ? `[${assetMeta.label} · ${txLabel}] ${activeCondition} (${subscriptionFocusHint})`
            : `[${assetMeta.label} · ${txLabel}] ${activeCondition}`,
          propertyType: assetMeta.mappedPropertyType,
          userMode: 'personal',
          budgetManwon: budgetManwon || undefined,
          excludeRegions: nextExcluded,
        }),
      });
      const json = await parseEncryptedResponse<{
        error?: string;
        sites?: RecommendedSite[];
      }>(res);
      if (!res.ok) {
        throw new Error(json.error || '맞춤 동네 추천에 실패했습니다.');
      }
      setSites(json.sites || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '추천 요청 중 오류가 발생했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  const modalTitle =
    assetType === 'commercial'
      ? '내 조건 맞춤 유망 상권 TOP 5'
      : assetType === 'land'
      ? '내 조건 맞춤 유망 토지·부지 TOP 5'
      : '내 조건 맞춤 살기 좋은 동네 TOP 5';
  const findButtonLabel =
    assetType === 'commercial'
      ? '맞춤 유망 상권 5곳 찾기'
      : assetType === 'land'
      ? '맞춤 유망 토지 5곳 찾기'
      : '맞춤 살기 좋은 동네 5곳 찾기';
  const resultCtaLabel =
    assetType === 'commercial'
      ? '이 상권 실거래·공실·수익률 검증'
      : assetType === 'land'
      ? '이 지역 공시지가·규제·공매 검증'
      : '이 동네 실데이터·학군·전세안전 검증';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={modalTitle}
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
    >
      <div className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-3xl border border-sky-200 bg-white p-5 sm:p-6 shadow-2xl space-y-5">
        {/* 헤더 */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[11px] font-extrabold text-sky-700">
              <Compass className="h-3.5 w-3.5" />
              실측 데이터 · 보수적 채점 기반
            </span>
            <h2 className="text-lg sm:text-xl font-black text-slate-900">
              {modalTitle}
            </h2>
            {typeof budgetManwon === 'number' && budgetManwon > 0 && (
              <p className="text-[11px] font-bold text-sky-700">
                💰 반영된 예상 가용 자금: 약 {formatBudgetLabel(budgetManwon)}원 (연봉+현금 기준)
              </p>
            )}
            {subscriptionFocusHint && (
              <p className="text-[11px] font-bold text-sky-700">
                🎯 반영된 청약 조건: {subscriptionFocusHint}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 조건 선택 */}
        <div className="rounded-2xl border border-sky-100 bg-sky-50/40 p-4 space-y-4">
          <div className="space-y-1.5">
            <span className="block text-xs font-extrabold text-slate-800">
              1. 찾으시는 부동산 유형 · 거래 방식
            </span>
            <div className="flex flex-wrap gap-1.5">
              {PERSONAL_ASSETS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectAssetType(item.id);
                    if (!item.allowedTransactions.includes(transactionType)) {
                      onSelectTransactionType(item.allowedTransactions[0]);
                    }
                    setSites([]);
                  }}
                  className={`text-left rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    assetType === item.id
                      ? 'border-2 border-sky-600 bg-white text-sky-700 shadow-sm'
                      : 'border border-slate-200 bg-white text-slate-700 hover:border-sky-300'
                  }`}
                >
                  {item.emoji} {item.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {TRANSACTION_TYPES.filter((tx) =>
                assetMeta.allowedTransactions.includes(tx.id)
              ).map((tx) => (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => {
                    onSelectTransactionType(tx.id);
                    setSites([]);
                  }}
                  className={`rounded-full px-3 py-1 text-[11px] font-extrabold transition ${
                    transactionType === tx.id
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'border border-slate-200 bg-white text-slate-600 hover:border-sky-300'
                  }`}
                >
                  {assetType === 'commercial' && tx.id === 'rent'
                    ? tx.commercialLabel
                    : tx.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-extrabold text-slate-800">
              2. 희망 생활권
            </span>
            <div className="flex flex-wrap gap-1.5">
              {AREA_SCOPES.map((area) => (
                <button
                  key={area}
                  type="button"
                  onClick={() => setAreaScope(area)}
                  className={`text-left rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    areaScope === area
                      ? 'border-2 border-sky-600 bg-white text-sky-700 shadow-sm'
                      : 'border border-slate-200 bg-white text-slate-700 hover:border-sky-300'
                  }`}
                >
                  {area}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-extrabold text-slate-800">
              3. 가장 중요하게 보는 기준
            </span>
            <div className="flex flex-wrap gap-1.5">
              {conditionsList.map((cond) => (
                <button
                  key={cond}
                  type="button"
                  onClick={() => setCondition(cond)}
                  className={`text-left rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    activeCondition === cond
                      ? 'border-2 border-sky-600 bg-white text-sky-700 shadow-sm'
                      : 'border border-slate-200 bg-white text-slate-700 hover:border-sky-300'
                  }`}
                >
                  {cond}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleFind(false)}
            disabled={isLoading}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-sky-500 disabled:opacity-50 transition"
          >
            <Sparkles className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
            <span>
              {isLoading ? '실측 데이터 기반으로 찾는 중...' : findButtonLabel}
            </span>
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700">
            {errorMsg}
          </div>
        )}

        {/* 추천 결과 카드 */}
        {sites.length > 0 && (
          <div className="space-y-3">
            {sites.map((site, idx) => {
              const curGrade = getScoreGradeInfo(site.currentScore);
              const futGrade = getScoreGradeInfo(site.futureScore5Y);
              const diff = site.futureScore5Y - site.currentScore;
              const verifiedCount = [
                /국토부 실거래/.test(site.supplyGapReason || ''),
                /브이월드 실조회/.test(site.developabilityCheck || ''),
                /선행지표 실측/.test(site.scoreJumpReason || ''),
              ].filter(Boolean).length;

              return (
                <div
                  key={`${site.region}-${idx}`}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                          추천 {idx + 1}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                          <ShieldCheck className="h-3 w-3" />
                          실측 {verifiedCount}/3종 · 보수적 채점
                        </span>
                      </div>
                      <h3 className="mt-1 text-base font-black text-slate-900 flex items-center gap-1">
                        <MapPin className="h-4 w-4 text-sky-600 shrink-0" />
                        {site.region}
                      </h3>
                      <p className="text-xs text-slate-500">
                        추천 생활권: {site.sampleAreaHint}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                      <span
                        className={`rounded-xl border px-2.5 py-1 text-xs font-bold ${curGrade.bgClass} ${curGrade.borderClass} ${curGrade.colorClass}`}
                      >
                        현재 {site.currentScore}점
                      </span>
                      <span className="text-slate-400 font-bold">→</span>
                      <span
                        className={`rounded-xl border px-2.5 py-1 text-xs font-extrabold ${futGrade.bgClass} ${futGrade.borderClass} ${futGrade.colorClass}`}
                      >
                        5년 뒤 {site.futureScore5Y}점 ({diff >= 0 ? `+${diff}` : diff})
                      </span>
                      {site.futureScore10Y && (
                        <span className="rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-extrabold text-indigo-700">
                          10년 뒤 {site.futureScore10Y}점
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3 text-xs text-slate-700 leading-relaxed">
                    <strong className="text-sky-800 block mb-0.5">
                      왜 살기 좋고 미래 가치가 오를까요?
                    </strong>
                    {site.scoreJumpReason}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-xs font-bold text-slate-600">
                      참고 {getPropertyTypeMeta(assetMeta.mappedPropertyType).recommendedPriceTitle}:{' '}
                      <strong className="text-slate-900">{site.recommendedPrice84}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectRegion(
                          site.region,
                          {
                            currentScore: site.currentScore,
                            targetScore: site.futureScore5Y,
                            catalyst: site.scoreJumpReason,
                            targetScore10Y: site.futureScore10Y,
                          },
                          assetMeta.mappedPropertyType,
                          site.representativeLot
                        );
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-sky-500 transition"
                    >
                      <Search className="h-3.5 w-3.5" />
                      {resultCtaLabel}
                    </button>
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => handleFind(true)}
              disabled={isLoading}
              className="w-full rounded-xl border border-sky-200 bg-sky-50 py-2.5 text-xs font-extrabold text-sky-700 hover:bg-sky-100 transition"
            >
              다른 동네 5곳 더 추천받기
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
