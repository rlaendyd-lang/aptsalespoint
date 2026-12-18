'use client';

import Image from 'next/image';
import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  ChevronDown,
  ChevronUp,
  Compass,
  Handshake,
  Home,
  KeyRound,
  PlayCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import { searchKoreaRegions } from '@/data/koreaRegions';
import type { UserMode } from '@/components/ModeSelectorModal';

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
  userMode?: UserMode;
  personalAssetLabel?: string;
  onOpenModeSelector?: () => void;
}

/**
 * 모바일 퍼스트 슬림 상단 검색 · 액션 · 즐겨찾기 바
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
  userMode = 'pro',
  personalAssetLabel = '🏢 아파트',
  onOpenModeSelector,
}: RegionSearchBarProps) {
  void onOpenReport;
  const isPersonal = userMode === 'personal';
  const isPartner = userMode === 'partner';
  const [query, setQuery] = useState(isSampleData ? '' : currentRegion);
  const [lotAddress, setLotAddress] = useState(currentLotAddress);
  const [isLotOpen, setIsLotOpen] = useState(Boolean(currentLotAddress));
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [formattedTime, setFormattedTime] = useState<string>('');

  // 서버/클라이언트 타임존 차이로 인한 Hydration Mismatch 방지
  useEffect(() => {
    if (!analyzedAt) {
      setFormattedTime('');
      return;
    }
    setFormattedTime(
      new Date(analyzedAt).toLocaleString('ko-KR', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    );
  }, [analyzedAt]);

  // 외부(유망 후보지 추천 등)에서 지역이 바뀔 때 검색창·지번창 자동 동기화 (초기 샘플 상태는 빈 검색창 유지)
  useEffect(() => {
    setQuery(isSampleData ? '' : currentRegion);
    setLotAddress(currentLotAddress);
    if (currentLotAddress) {
      setIsLotOpen(true);
    }
  }, [currentRegion, currentLotAddress, isSampleData]);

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

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-2.5 sm:p-4 shadow-[0_6px_24px_rgba(15,23,42,0.06)] space-y-2">
      {/* 컴팩트 1줄 헤더 */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`h-9 w-9 shrink-0 overflow-hidden rounded-xl shadow-sm ${
              isPersonal ? 'ring-1 ring-sky-200' : isPartner ? 'ring-1 ring-indigo-300' : ''
            }`}
          >
            <Image
              src="/assets/brand-logo.jpg"
              alt="랜드 인사이트 로고"
              width={36}
              height={36}
              className={`h-full w-full object-cover scale-[1.08] transition ${
                isPersonal
                  ? 'hue-rotate-[68deg] saturate-[1.35] brightness-[1.02]'
                  : isPartner
                    ? 'hue-rotate-[-78deg] saturate-[1.35] brightness-[1.04]'
                    : ''
              }`}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                랜드 인사이트
              </h1>
              {formattedTime && (
                <span className="hidden sm:inline text-[11px] text-slate-400 tabular-nums">
                  {formattedTime}
                </span>
              )}
            </div>
            <p
              className={`text-[10px] sm:text-[11px] font-bold truncate ${
                isPersonal ? 'text-sky-700' : isPartner ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {isPersonal
                ? '집값 · 전세안전 · 학군 · 대출 · 미래가치 AI 진단'
                : isPartner
                  ? '토지작업 · 지주공동 · 블라인드 딜 · 성과보수 AI'
                  : '부동산 개발 · 입지 · 분양성 · 사업수지 AI'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenModeSelector && (
            <button
              type="button"
              onClick={onOpenModeSelector}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-extrabold active:scale-95 transition ${
                isPersonal
                  ? 'border-sky-300 bg-sky-50 text-sky-700 hover:bg-sky-100'
                  : isPartner
                    ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
              title="개인용 / 기업·개발자용 / 토지작업·공동개발 모드 전환"
            >
              {isPersonal ? (
                <>
                  <Home className="h-3 w-3 shrink-0" />
                  <span>개인용</span>
                </>
              ) : isPartner ? (
                <>
                  <Handshake className="h-3 w-3 shrink-0" />
                  <span>공동개발</span>
                </>
              ) : (
                <>
                  <Building2 className="h-3 w-3 shrink-0" />
                  <span>기업용</span>
                </>
              )}
            </button>
          )}
          {showAdminTools && onOpenApiKeys && (
            <button
              type="button"
              onClick={onOpenApiKeys}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold active:scale-95 transition ${
                apiKeyAlertCount > 0
                  ? 'border-rose-200 bg-rose-50 text-rose-700 animate-pulse'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
              title="API 키 유효기간 및 재발급 관리"
            >
              <KeyRound className="h-3.5 w-3.5 shrink-0" />
              <span>API</span>
              {apiKeyAlertCount > 0 && (
                <span className="rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white">
                  {apiKeyAlertCount}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenGuide}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 hover:bg-amber-100 active:scale-95 transition"
          >
            <PlayCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
            <span>사용법</span>
          </button>
        </div>
      </div>

      {/* 지역 검색 1줄 + 지번 토글 */}
      <form onSubmit={handleSubmit} className="space-y-2">
        <div className="relative flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onFocus={() => setIsDropdownOpen(true)}
              onBlur={() => setTimeout(() => setIsDropdownOpen(false), 180)}
              onChange={(e) => {
                setQuery(e.target.value);
                setIsDropdownOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setIsDropdownOpen(false);
                }
              }}
              placeholder={
                isPersonal
                  ? `[${personalAssetLabel} · 데이터 검증] 동네·상권 입력 → 국토부 실거래·경매·미래점수`
                  : '지역 또는 주소를 입력하세요'
              }
              disabled={isLoading}
              className={`w-full h-[46px] rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 ${
                query ? (!isSampleData && isCached ? 'pr-20' : 'pr-8') : 'pr-3'
              } text-sm sm:text-base font-semibold text-slate-900 placeholder:text-[13px] sm:placeholder:text-sm placeholder:text-slate-400 ${
                isPersonal ? 'focus:border-sky-500' : 'focus:border-emerald-500'
              } focus:bg-white focus:outline-none disabled:opacity-60`}
            />
            {query && !isSampleData && isCached && (
              <span className="pointer-events-none absolute right-9 top-1/2 -translate-y-1/2 rounded-md border border-sky-200/80 bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-700">
                최근
              </span>
            )}
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setIsDropdownOpen(false);
                }}
                aria-label="검색어 지우기"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}

            {/* 자동완성 드롭다운 */}
            {isDropdownOpen && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-56 overflow-y-auto dark-scrollbar rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
                <div className="flex items-center justify-between px-2.5 py-1 border-b border-slate-100 text-[11px] text-slate-400">
                  <span>추천 지역 선택</span>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setIsDropdownOpen(false);
                    }}
                    className="font-bold text-slate-500 hover:text-slate-800 px-1"
                  >
                    닫기 ✕
                  </button>
                </div>
                {suggestions.map((opt) => (
                  <button
                    key={opt.fullName}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectSuggestion(opt.fullName);
                    }}
                    className="flex w-full min-h-[42px] items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold text-slate-800 hover:bg-emerald-50"
                  >
                    <span className="truncate">{opt.fullName}</span>
                    <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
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
            className={`h-[46px] shrink-0 rounded-xl px-4 sm:px-5 text-sm font-extrabold text-white transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 shadow-sm ${
              isPersonal
                ? 'bg-sky-600 hover:bg-sky-500'
                : 'bg-emerald-600 hover:bg-emerald-500'
            }`}
          >
            분석
          </button>
        </div>

        {!isPersonal && isLotOpen && (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 animate-fadeIn">
            <input
              type="text"
              value={lotAddress}
              onChange={(e) => setLotAddress(e.target.value)}
              placeholder="지번 입력 (예: 칠곡리 123-4)"
              disabled={isLoading}
              className="flex-1 min-w-0 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
            />
            {lotAddress && (
              <button
                type="button"
                onClick={() => setLotAddress('')}
                className="text-slate-400 hover:text-slate-700 p-0.5"
                aria-label="지번 지우기"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </form>

      {/* 빠른 액션 + 지번 토글 통합 컴팩트 바 (모바일에서도 모든 버튼이 잘리지 않도록 wrap 허용) */}
      <div className="relative">
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          {!isPersonal && (
            <button
              type="button"
              onClick={() => setIsLotOpen((prev) => !prev)}
              className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition active:scale-95 ${
                lotAddress || isLotOpen
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {isLotOpen ? (
                <ChevronUp className="h-3 w-3 text-emerald-600" />
              ) : (
                <ChevronDown className="h-3 w-3 text-slate-400" />
              )}
              <span>{lotAddress ? `지번: ${lotAddress}` : '상세 지번'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenRecommend}
            className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-extrabold whitespace-nowrap transition active:scale-95 ${
              isPersonal
                ? 'border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
            }`}
          >
            <Compass className={`h-3 w-3 ${isPersonal ? 'text-sky-600' : 'text-emerald-600'}`} />
            <span>{isPersonal ? '맞춤 동네 추천' : '유망 후보지'}</span>
          </button>

          {currentRegion && (
            <>
              <button
                type="button"
                onClick={() => onTogglePin(currentRegion)}
                className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap transition active:scale-95 ${
                  isPinned
                    ? 'border-amber-200 bg-amber-50 text-amber-700'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Star className={`h-3 w-3 ${isPinned ? 'fill-amber-400 text-amber-500' : 'text-slate-400'}`} />
                <span>
                  {isPersonal
                    ? isPinned
                      ? '찜함'
                      : '찜하기'
                    : isPinned
                    ? '저장됨'
                    : '관심 저장'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onSearch(currentRegion, true, lotAddress.trim())}
                disabled={isLoading}
                className="shrink-0 inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 whitespace-nowrap transition active:scale-95 hover:bg-slate-100 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${isPersonal ? 'text-sky-600' : 'text-emerald-600'} ${
                    isLoading ? 'animate-spin' : ''
                  }`}
                />
                <span>새로 분석</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onOpenReliability}
            className="shrink-0 inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 whitespace-nowrap transition active:scale-95 hover:bg-slate-100"
          >
            <ShieldCheck className="h-3 w-3 text-sky-600" />
            <span>점수 기준</span>
          </button>
        </div>
      </div>

      {/* 자주 보는 관심 지역 칩 (모바일은 하단 관심지역 탭으로 통합해 상단 높이 압축, sm 이상에서만 노출) */}
      {pinnedRegions.length > 0 && (
        <div className="hidden sm:block relative pt-2 border-t border-slate-100">
          <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pr-6">
            <span className="shrink-0 text-[11px] font-bold text-slate-400 mr-0.5">
              {isPersonal ? '찜한 동네' : '관심'}
            </span>
            {pinnedRegions.map((region) => {
              const active = region === currentRegion;
              return (
                <button
                  key={region}
                  type="button"
                  onClick={() => handleChipClick(region)}
                  disabled={isLoading}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap transition ${
                    active
                      ? isPersonal
                        ? 'bg-sky-600 text-white font-extrabold shadow-sm'
                        : 'bg-emerald-600 text-white font-extrabold shadow-sm'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  {region}
                </button>
              );
            })}
          </div>
          <div className="pointer-events-none absolute inset-y-2 right-0 w-7 bg-gradient-to-l from-white to-transparent" />
        </div>
      )}
    </section>
  );
}
