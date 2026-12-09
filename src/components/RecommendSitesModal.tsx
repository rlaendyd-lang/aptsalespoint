'use client';

import { useState } from 'react';
import {
  Compass,
  ExternalLink,
  MapPin,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { getScoreGradeInfo } from '@/lib/scoring';
import { RecommendedSite } from '@/types/analysis';

interface RecommendSitesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectRegion: (region: string) => void;
}

const AREA_SCOPES = [
  '전국',
  '수도권 남부 (용인·평택·안성·화성)',
  '수도권 북부·서부 (파주·고양·김포·인천)',
  '충청권 (아산·천안·청주·대전·세종)',
  '영남·호남·강원',
];

const STRATEGY_FOCUS = [
  '산단·대기업 일자리 배후 + 저평가',
  '신설 철도·고속도로 IC 예정지 인접',
  '향후 3년 입주물량 부족(공급 공백) 지역',
];

/**
 * 미개발 유망 후보지 추천 & 토지이음(용도지역·건폐율·용적률) 바로가기 모달
 */
export default function RecommendSitesModal({
  isOpen,
  onClose,
  onSelectRegion,
}: RecommendSitesModalProps) {
  const [areaScope, setAreaScope] = useState(AREA_SCOPES[1]);
  const [focus, setFocus] = useState(STRATEGY_FOCUS[0]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sites, setSites] = useState<RecommendedSite[]>([]);
  const [copiedNotice, setCopiedNotice] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleRecommend = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/recommend-sites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ areaScope, focus }),
      });
      const json = (await res.json()) as {
        sites?: RecommendedSite[];
        error?: string;
      };
      if (!res.ok || !json.sites) {
        throw new Error(json.error || '후보지를 불러오지 못했습니다.');
      }
      setSites(json.sites);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '오류가 발생했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenTojiEum = (addressText: string) => {
    try {
      navigator.clipboard?.writeText(addressText);
      setCopiedNotice(`"${addressText}" 복사됨! 토지이음 검색창에 붙여넣기 하세요.`);
      setTimeout(() => setCopiedNotice(null), 4000);
    } catch {
      // 클립보드 미지원 시 무시
    }
    window.open(
      'https://www.eum.go.kr/web/ar/lu/luLandDet.jsp',
      '_blank',
      'noopener,noreferrer'
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl border border-[#334155] bg-[#0F172A] shadow-2xl animate-fadeIn"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 헤더 */}
        <div className="flex items-center justify-between gap-3 border-b border-[#334155] bg-[#1E293B] px-4 py-4 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-white">
                유망 개발 후보지 추천
              </h2>
              <p className="text-xs sm:text-sm text-slate-300">
                아직 개발이 덜 된 유망 입지 찾기 · 토지이음 바로 확인
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-xl border border-[#475569] bg-[#0F172A] p-2.5 text-slate-300 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 본문 */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {/* 권역 및 전략 선택 */}
          <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 space-y-3">
            <div className="space-y-2">
              <label className="block text-sm font-bold text-white">
                1. 어느 권역을 찾아볼까요?
              </label>
              <div className="flex flex-wrap gap-2">
                {AREA_SCOPES.map((area) => (
                  <button
                    key={area}
                    type="button"
                    onClick={() => setAreaScope(area)}
                    className={`min-h-[42px] rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                      areaScope === area
                        ? 'border-emerald-400 bg-emerald-500 text-slate-950 font-extrabold'
                        : 'border-[#475569] bg-[#0F172A] text-slate-200 hover:border-slate-400'
                    }`}
                  >
                    {area}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="block text-sm font-bold text-white">
                2. 어떤 조건으로 찾을까요?
              </label>
              <div className="flex flex-wrap gap-2">
                {STRATEGY_FOCUS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setFocus(item)}
                    className={`min-h-[42px] rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                      focus === item
                        ? 'border-sky-400 bg-sky-500 text-slate-950 font-extrabold'
                        : 'border-[#475569] bg-[#0F172A] text-slate-200 hover:border-slate-400'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleRecommend}
              disabled={isLoading}
              className="w-full min-h-[52px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-base font-extrabold text-slate-950 transition hover:bg-emerald-400 active:scale-[0.99] disabled:opacity-50"
            >
              <Sparkles className={`h-5 w-5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>
                {isLoading
                  ? '유망 후보지 5곳을 실시간 찾는 중...'
                  : '유망 개발 후보지 5곳 추천받기'}
              </span>
            </button>
          </div>

          {copiedNotice && (
            <div className="rounded-xl border border-emerald-400/50 bg-emerald-500/20 p-3 text-sm font-bold text-emerald-200">
              {copiedNotice}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-3.5 text-sm text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* 추천 결과 리스트 */}
          {sites.length > 0 && (
            <div className="space-y-3">
              {sites.map((site, idx) => {
                const grade = getScoreGradeInfo(site.expectedScore);
                return (
                  <div
                    key={idx}
                    className="rounded-2xl border border-[#475569] bg-[#1E293B] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-lg bg-emerald-500/20 px-2.5 py-0.5 text-xs font-extrabold text-emerald-300">
                            후보 {idx + 1}
                          </span>
                          <h3 className="text-lg font-extrabold text-white">
                            {site.region}
                          </h3>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-sky-300 flex items-center gap-1">
                          <MapPin className="h-4 w-4 shrink-0" />
                          <span>검토 추천 일대: {site.sampleAreaHint}</span>
                        </p>
                      </div>

                      <span
                        className={`rounded-xl border px-3 py-1.5 text-sm font-extrabold tabular-nums ${grade.bgClass} ${grade.borderClass} ${grade.colorClass}`}
                      >
                        예상 {site.expectedScore}점 ({grade.grade})
                      </span>
                    </div>

                    <div className="space-y-2 rounded-xl border border-[#334155] bg-[#0F172A]/80 p-3.5 text-sm text-slate-200">
                      <p>
                        <strong className="text-emerald-300">• 개발 호재:</strong>{' '}
                        {site.catalystSummary}
                      </p>
                      <p>
                        <strong className="text-sky-300">• 수급·가격:</strong>{' '}
                        {site.supplyGapReason}
                      </p>
                      <p>
                        <strong className="text-amber-300">• 권장 분양가(84㎡):</strong>{' '}
                        {site.recommendedPrice84}
                      </p>
                      <p>
                        <strong className="text-rose-300">• 토지이음 확인 포인트:</strong>{' '}
                        {site.landCheckTip}
                      </p>
                    </div>

                    {/* 액션 버튼 2개: 정밀 점수 보기 + 토지이음 바로가기 */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectRegion(site.region);
                          onClose();
                        }}
                        className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-400"
                      >
                        <Search className="h-4 w-4" />
                        <span>이 동네 정밀 점수 보기</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleOpenTojiEum(`${site.region} ${site.sampleAreaHint}`)
                        }
                        className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/60 bg-amber-500/15 px-3 py-2.5 text-sm font-extrabold text-amber-200 hover:bg-amber-500/25"
                      >
                        <span>토지이음 용도·건폐율·용적률 확인</span>
                        <ExternalLink className="h-4 w-4 shrink-0" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
