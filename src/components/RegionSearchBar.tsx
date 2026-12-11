'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Compass,
  FileSpreadsheet,
  Info,
  KeyRound,
  MapPin,
  PlayCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import { searchKoreaRegions } from '@/data/koreaRegions';

interface RegionSearchBarProps {
  currentRegion: string;
  currentLotAddress?: string;
  pinnedRegions: string[];
  isLoading: boolean;
  isCached?: boolean;
  isSampleData?: boolean;
  analyzedAt?: string;
  onSearch: (region: string, forceRefresh?: boolean, lotAddress?: string) => void;
  onTogglePin: (region: string) => void;
  onOpenReliability: () => void;
  onOpenReport: () => void;
  onOpenRecommend: () => void;
  onOpenGuide: () => void;
  onOpenApiKeys?: () => void;
  apiKeyAlertCount?: number;
  showAdminTools?: boolean;
}

/**
 * 70세 어르신 아이폰 맞춤: 큰 글씨, 넓은 터치 영역, 쉬운 안내 문구
 */
export default function RegionSearchBar({
  currentRegion,
  currentLotAddress = '',
  pinnedRegions,
  isLoading,
  isCached,
  isSampleData,
  analyzedAt,
  onSearch,
  onTogglePin,
  onOpenReliability,
  onOpenReport,
  onOpenRecommend,
  onOpenGuide,
  onOpenApiKeys,
  apiKeyAlertCount = 0,
  showAdminTools = false,
}: RegionSearchBarProps) {
  const [query, setQuery] = useState(currentRegion);
  const [lotAddress, setLotAddress] = useState(currentLotAddress);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  // 외부(유망 후보지 추천 등)에서 지역이 바뀔 때 검색창·지번창 자동 동기화
  useEffect(() => {
    setQuery(currentRegion);
    setLotAddress(currentLotAddress);
  }, [currentRegion, currentLotAddress]);

  const isPinned = pinnedRegions.includes(currentRegion);

  const suggestions = useMemo(() => {
    if (!query.trim()) return [];
    return searchKoreaRegions(query, 25);
  }, [query]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed || isLoading) return;
    setIsDropdownOpen(false);
    onSearch(trimmed, false, lotAddress.trim());
  };

  const handleSelectSuggestion = (fullName: string) => {
    setQuery(fullName);
    setIsDropdownOpen(false);
  };

  const handleChipClick = (region: string) => {
    if (isLoading) return;
    setQuery(region);
    setLotAddress('');
    setIsDropdownOpen(false);
    onSearch(region, false, '');
  };

  const formattedTime = analyzedAt
    ? new Date(analyzedAt).toLocaleString('ko-KR', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  return (
    <section className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 sm:p-5 shadow-lg space-y-4">
      {/* 타이틀 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
            <MapPin className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-white leading-tight">
              랜드 인사이트
            </h1>
            <p className="text-xs sm:text-sm text-slate-300">
              실전 부동산 개발 · 입지·지적도·사업수지 AI
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSampleData && (
            <span className="rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-200">
              기본 예시
            </span>
          )}
          {isCached && !isSampleData && (
            <span className="rounded-full border border-sky-400/50 bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-200">
              최근 조회
            </span>
          )}
          {formattedTime && (
            <span className="text-xs text-slate-300 tabular-nums">{formattedTime}</span>
          )}
          {showAdminTools && onOpenApiKeys && (
            <button
              type="button"
              onClick={onOpenApiKeys}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold active:scale-95 transition ${
                apiKeyAlertCount > 0
                  ? 'border-rose-400/70 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30 animate-pulse'
                  : 'border-slate-600 bg-slate-800/70 text-slate-200 hover:border-emerald-400/60 hover:text-emerald-200'
              }`}
              title="API 키 유효기간 및 재발급 관리"
            >
              <KeyRound className="h-3.5 w-3.5 shrink-0" />
              <span>API 키</span>
              {apiKeyAlertCount > 0 && (
                <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                  {apiKeyAlertCount}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenGuide}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/60 bg-amber-500/20 px-3 py-1.5 text-xs sm:text-sm font-extrabold text-amber-200 hover:bg-amber-500/30 active:scale-95 transition"
          >
            <PlayCircle className="h-4 w-4 shrink-0 text-amber-300" />
            <span>사용법</span>
          </button>
        </div>
      </div>

      {/* 지역 검색 & 지번 입력 */}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="relative flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-300" />
            <input
              type="text"
              value={query}
              onFocus={() => setIsDropdownOpen(true)}
              onBlur={() => setTimeout(() => setIsDropdownOpen(false), 180)}
              onChange={(e) => {
                setQuery(e.target.value);
                setIsDropdownOpen(true);
              }}
              placeholder="동네 이름 입력 (예: 원곡면, 탕정면)"
              disabled={isLoading}
              className="w-full min-h-[52px] rounded-xl border-2 border-[#475569] bg-[#0F172A] py-3 pl-11 pr-10 text-base font-medium text-white placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none disabled:opacity-60"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setIsDropdownOpen(false);
                }}
                aria-label="검색어 지우기"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-300 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            )}

            {/* 자동완성 드롭다운 */}
            {isDropdownOpen && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-72 overflow-y-auto rounded-xl border-2 border-emerald-500/50 bg-[#0F172A] p-1.5 shadow-2xl">
                <div className="px-3 py-1.5 text-xs font-bold text-emerald-300">
                  아래에서 정확한 동네를 눌러주세요
                </div>
                {suggestions.map((opt) => (
                  <button
                    key={opt.fullName}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectSuggestion(opt.fullName);
                    }}
                    className="flex w-full min-h-[48px] items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-base font-semibold text-white hover:bg-emerald-500/20"
                  >
                    <span>{opt.fullName}</span>
                    <span className="shrink-0 rounded-md bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
                      {opt.type}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={isLoading || !query.trim()}
            className="min-h-[52px] shrink-0 rounded-xl bg-emerald-500 px-6 py-3 text-base font-extrabold text-slate-950 transition hover:bg-emerald-400 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            점수 보기
          </button>
        </div>

        {/* 선택적 상세 지번 입력 */}
        <div className="rounded-xl border border-[#475569] bg-[#0F172A]/75 p-3 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <span className="shrink-0 text-sm font-bold text-slate-200">
              상세 지번 <span className="text-slate-400 font-normal">(모르면 비워두세요)</span>
            </span>
            <input
              type="text"
              value={lotAddress}
              onChange={(e) => setLotAddress(e.target.value)}
              placeholder="예: 칠곡리 123-4"
              disabled={isLoading}
              className="flex-1 min-h-[44px] rounded-lg border border-[#475569] bg-[#1E293B] px-3 py-2 text-base text-white placeholder:text-slate-400 focus:border-sky-400 focus:outline-none disabled:opacity-60"
            />
          </div>

          <p className="flex items-start gap-2 text-sm leading-relaxed text-slate-300">
            <Info className="h-4 w-4 shrink-0 text-amber-400 mt-1" />
            <span>
              지번을 안 넣어도 점수는 나옵니다. 다만 주변{' '}
              <strong className="text-amber-300">하수처리장·소각장 등 기피시설 거리</strong>를
              정확히 보려면 지번을 넣는 것이 좋습니다.
            </span>
          </p>
        </div>
      </form>

      {/* 크고 단순한 4개 주요 액션 버튼 (작은 화면·큰 글씨에서도 줄바꿈 깨짐 방지) */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onTogglePin(currentRegion)}
          className={`min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2.5 text-sm font-bold whitespace-nowrap transition ${
            isPinned
              ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
              : 'border-[#475569] bg-[#0F172A] text-slate-200 hover:border-slate-400'
          }`}
        >
          <Star className={`h-4 w-4 shrink-0 ${isPinned ? 'fill-amber-400 text-amber-400' : ''}`} />
          <span>{isPinned ? '관심 동네 됨' : '관심 동네 저장'}</span>
        </button>

        <button
          type="button"
          onClick={() => onSearch(currentRegion, true, lotAddress.trim())}
          disabled={isLoading}
          className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-2.5 text-sm font-bold text-emerald-300 whitespace-nowrap transition hover:bg-emerald-500/25 active:scale-[0.98] disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 shrink-0 ${isLoading ? 'animate-spin' : ''}`} />
          <span>새로 분석</span>
        </button>

        <button
          type="button"
          onClick={onOpenReliability}
          className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/50 bg-sky-500/15 px-2.5 py-2.5 text-sm font-bold text-sky-200 whitespace-nowrap transition hover:bg-sky-500/25 active:scale-[0.98]"
        >
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>점수 기준</span>
        </button>

        <button
          type="button"
          onClick={onOpenReport}
          className="min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-500/15 px-2.5 py-2.5 text-sm font-bold text-amber-200 whitespace-nowrap transition hover:bg-amber-500/25 active:scale-[0.98]"
        >
          <FileSpreadsheet className="h-4 w-4 shrink-0" />
          <span>내 보고서</span>
        </button>

        <button
          type="button"
          onClick={onOpenRecommend}
          className="col-span-2 min-h-[50px] inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-400/60 bg-gradient-to-r from-emerald-500/20 to-sky-500/20 px-3 py-2.5 text-base font-extrabold text-emerald-200 whitespace-nowrap transition hover:from-emerald-500/30 hover:to-sky-500/30 active:scale-[0.99]"
        >
          <Compass className="h-5 w-5 shrink-0 text-emerald-300" />
          <span>유망 개발 후보지 추천</span>
        </button>
      </div>

      {/* 자주 보는 관심 지역 칩 */}
      {pinnedRegions.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-slate-700/80">
          <span className="block text-sm font-bold text-slate-300">
            자주 보는 동네 (누르면 바로 이동)
          </span>
          <div className="flex flex-wrap gap-2">
            {pinnedRegions.map((region) => {
              const active = region === currentRegion;
              return (
                <button
                  key={region}
                  type="button"
                  onClick={() => handleChipClick(region)}
                  disabled={isLoading}
                  className={`min-h-[42px] rounded-full px-3.5 py-2 text-sm font-semibold transition ${
                    active
                      ? 'bg-emerald-500 text-slate-950 font-extrabold shadow-sm'
                      : 'border border-[#475569] bg-[#0F172A] text-slate-200 hover:border-slate-400'
                  }`}
                >
                  {region}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
