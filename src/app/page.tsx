'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { parseEncryptedResponse } from '@/lib/payloadCipher';
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Gauge,
  KeyRound,
  Printer,
  RefreshCw,
} from 'lucide-react';
import ApiKeyExpiryModal from '@/components/ApiKeyExpiryModal';
import DashboardSkeleton from '@/components/DashboardSkeleton';
import DetailTabs from '@/components/DetailTabs';
import DiscoMapExplorer from '@/components/DiscoMapExplorer';
import HistoryTrendChart from '@/components/HistoryTrendChart';
import InteractiveSimulator from '@/components/InteractiveSimulator';
import MassingPlanner from '@/components/MassingPlanner';
import MonitoringReportModal from '@/components/MonitoringReportModal';
import PrintableSummarySheet from '@/components/PrintableSummarySheet';
import RecommendSitesModal from '@/components/RecommendSitesModal';
import RegionSearchBar from '@/components/RegionSearchBar';
import ReliabilityModal from '@/components/ReliabilityModal';
import ScoreOverviewCard from '@/components/ScoreOverviewCard';
import TimelineAndForecast from '@/components/TimelineAndForecast';
import VideoGuideModal from '@/components/VideoGuideModal';
import {
  ANSEONG_WONGOK_HISTORY,
  ANSEONG_WONGOK_SAMPLE,
  DEFAULT_PINNED_REGIONS,
} from '@/data/sampleRegions';
import { buildBaselineDailySnapshots, createTodaySnapshot } from '@/lib/reportGenerator';
import { getPropertyTypeMeta, PROPERTY_TYPES } from '@/lib/propertyTypes';
import {
  DEFAULT_PROJECT_OPTIONS,
  DEFAULT_WEIGHTS,
  getScoreGradeInfo,
  simulateScores,
} from '@/lib/scoring';
import type { ApiKeyMonitorSummary } from '@/lib/apiKeyMonitor';
import {
  DailySnapshot,
  HistoryPoint,
  ProjectOptionConfig,
  PropertyType,
  RegionAnalysisResult,
  WeightConfig,
} from '@/types/analysis';

const PINNED_STORAGE_KEY = 'ai_realestate_pinned_regions_v1';
const HISTORY_STORAGE_KEY = 'ai_realestate_history_v1';
const DAILY_SNAPSHOTS_KEY = 'ai_realestate_daily_snapshots_v1';
const CLIENT_REGION_CACHE_KEY = 'ai_realestate_client_cache_v1';
const CLIENT_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6시간 클라이언트 즉시 캐시

export default function HomePage() {
  const [currentData, setCurrentData] = useState<RegionAnalysisResult>(ANSEONG_WONGOK_SAMPLE);
  const [pinnedRegions, setPinnedRegions] = useState<string[]>(DEFAULT_PINNED_REGIONS);
  const [historyMap, setHistoryMap] = useState<Record<string, HistoryPoint[]>>({
    [ANSEONG_WONGOK_SAMPLE.region]: ANSEONG_WONGOK_HISTORY,
  });
  const [dailySnapshotsMap, setDailySnapshotsMap] = useState<
    Record<string, DailySnapshot[]>
  >(() => ({
    [ANSEONG_WONGOK_SAMPLE.region]: buildBaselineDailySnapshots(ANSEONG_WONGOK_SAMPLE),
  }));
  const [analysisCacheMap, setAnalysisCacheMap] = useState<
    Record<string, RegionAnalysisResult>
  >({
    [ANSEONG_WONGOK_SAMPLE.region]: ANSEONG_WONGOK_SAMPLE,
  });

  const [targetPrice84, setTargetPrice84] = useState<number>(
    ANSEONG_WONGOK_SAMPLE.priceBenchmark.defaultTargetPrice84
  );
  const [weights, setWeights] = useState<WeightConfig>(DEFAULT_WEIGHTS);
  const [projectOptions, setProjectOptions] =
    useState<ProjectOptionConfig>(DEFAULT_PROJECT_OPTIONS);
  const [propertyType, setPropertyType] = useState<PropertyType>('apt_large');
  const [quickLotInput, setQuickLotInput] = useState<string>('');

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [loadingStep, setLoadingStep] = useState<number>(0);
  const [isReliabilityOpen, setIsReliabilityOpen] = useState<boolean>(false);
  const [isReportOpen, setIsReportOpen] = useState<boolean>(false);
  const [isRecommendOpen, setIsRecommendOpen] = useState<boolean>(false);
  const [isGuideOpen, setIsGuideOpen] = useState<boolean>(false);
  const [isApiKeysOpen, setIsApiKeysOpen] = useState<boolean>(false);
  const [isAdminMode, setIsAdminMode] = useState<boolean>(false);
  const [apiKeySummary, setApiKeySummary] = useState<ApiKeyMonitorSummary | null>(null);
  const [activeChapter, setActiveChapter] = useState<1 | 2 | 3 | 4>(1);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastFailedQuery, setLastFailedQuery] = useState<{
    region: string;
    forceRefresh: boolean;
    lotAddress?: string;
    propertyType?: PropertyType;
  } | null>(null);

  // 초기 마운트 시 localStorage에서 즐겨찾기, 히스토리, 일일 스냅샷 복원
  useEffect(() => {
    try {
      const savedPins = localStorage.getItem(PINNED_STORAGE_KEY);
      if (savedPins) {
        const parsed = JSON.parse(savedPins) as string[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setPinnedRegions(parsed);
        }
      }

      const savedHistory = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (savedHistory) {
        const parsedHist = JSON.parse(savedHistory) as Record<string, HistoryPoint[]>;
        if (parsedHist && typeof parsedHist === 'object') {
          setHistoryMap((prev) => ({ ...prev, ...parsedHist }));
        }
      }

      const savedDaily = localStorage.getItem(DAILY_SNAPSHOTS_KEY);
      if (savedDaily) {
        const parsedDaily = JSON.parse(savedDaily) as Record<string, DailySnapshot[]>;
        if (parsedDaily && typeof parsedDaily === 'object') {
          setDailySnapshotsMap((prev) => ({ ...prev, ...parsedDaily }));
        }
      }

      const rawClientCache = localStorage.getItem(CLIENT_REGION_CACHE_KEY);
      if (rawClientCache) {
        const parsedCache = JSON.parse(rawClientCache) as Record<
          string,
          { cachedAt: number; data: RegionAnalysisResult }
        >;
        const mapped: Record<string, RegionAnalysisResult> = {};
        for (const entry of Object.values(parsedCache)) {
          if (entry?.data?.region) {
            mapped[entry.data.region] = entry.data;
          }
        }
        setAnalysisCacheMap((prev) => ({ ...prev, ...mapped }));
      }
    } catch {
      // localStorage 접근 실패 시 기본값 유지
    }
  }, []);

  // 관리자 전용 모드(?admin=1)일 때만 API 키 유효기간 및 1개월 전 만료 임박 알림 상태 조회
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('admin') !== '1') return;
    setIsAdminMode(true);

    let active = true;
    fetch('/api/api-keys-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ApiKeyMonitorSummary | null) => {
        if (active && data && Array.isArray(data.items)) {
          setApiKeySummary(data);
        }
      })
      .catch(() => {
        // 백그라운드 점검 실패 시 무시
      });
    return () => {
      active = false;
    };
  }, []);

  // 로딩 중 단계별 진행률 타이머
  useEffect(() => {
    if (!isLoading) {
      setLoadingStep(0);
      return;
    }
    const t1 = setTimeout(() => setLoadingStep(1), 1800);
    const t2 = setTimeout(() => setLoadingStep(2), 4200);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [isLoading]);

  const upsertDailySnapshot = useCallback((analysis: RegionAnalysisResult) => {
    const todaySnap = createTodaySnapshot(analysis);
    setDailySnapshotsMap((prev) => {
      const existing = prev[analysis.region] || buildBaselineDailySnapshots(analysis);
      const filtered = existing.filter((s) => s.dateKey !== todaySnap.dateKey);
      const nextList = [...filtered, todaySnap].slice(-400);
      const nextMap = { ...prev, [analysis.region]: nextList };
      try {
        localStorage.setItem(DAILY_SNAPSHOTS_KEY, JSON.stringify(nextMap));
      } catch {
        // 무시
      }
      return nextMap;
    });
  }, []);

  const handleTogglePin = useCallback((region: string) => {
    setPinnedRegions((prev) => {
      const exists = prev.includes(region);
      const next = exists ? prev.filter((r) => r !== region) : [region, ...prev];
      try {
        localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // 무시
      }
      return next;
    });
  }, []);

  const handleSearch = useCallback(
    async (
      region: string,
      forceRefresh = false,
      lotAddress = '',
      futureOverride?: {
        currentScore?: number;
        targetScore: number;
        catalyst: string;
        targetScore10Y?: number;
      },
      overridePropertyType?: PropertyType,
      isRecommendedAutoAssemble = false
    ) => {
      const applyRecommendationOverride = (
        base: RegionAnalysisResult,
        isCachedFlag?: boolean
      ): RegionAnalysisResult => {
        if (!futureOverride) {
          return {
            ...base,
            isRecommendedAutoAssemble,
            ...(isCachedFlag !== undefined ? { isCached: isCachedFlag } : {}),
          };
        }

        // 추천 카드의 현재 점수·5년·10년 점수가 정밀 보기(1장·3장)와 100% 일치하도록 동기화
        let syncedScores = base.scores;

        if (
          typeof futureOverride.currentScore === 'number' &&
          Number.isFinite(futureOverride.currentScore)
        ) {
          const targetTotal = Math.min(95, Math.max(25, Math.round(futureOverride.currentScore)));
          const curSum =
            base.scores.locationInfra.score +
            base.scores.priceSupply.score +
            base.scores.policyDev.score +
            base.scores.sentimentMomentum.score;
          if (curSum > 0 && curSum !== targetTotal) {
            const loc = Math.min(30, Math.max(5, Math.round((base.scores.locationInfra.score / curSum) * targetTotal)));
            const price = Math.min(30, Math.max(5, Math.round((base.scores.priceSupply.score / curSum) * targetTotal)));
            const policy = Math.min(20, Math.max(4, Math.round((base.scores.policyDev.score / curSum) * targetTotal)));
            const sent = Math.min(20, Math.max(4, targetTotal - loc - price - policy));
            const syncedTotal = loc + price + policy + sent;
            const g = getScoreGradeInfo(syncedTotal);
            syncedScores = {
              locationInfra: { ...base.scores.locationInfra, score: loc },
              priceSupply: { ...base.scores.priceSupply, score: price },
              policyDev: { ...base.scores.policyDev, score: policy },
              sentimentMomentum: { ...base.scores.sentimentMomentum, score: sent },
              totalScore: syncedTotal,
              grade: g.grade,
              gradeDescription: g.description,
            };
          }
        }

        return {
          ...base,
          scores: syncedScores,
          forecast5Y: {
            targetScore: futureOverride.targetScore,
            catalyst: futureOverride.catalyst,
          },
          forecast10Y: futureOverride.targetScore10Y
            ? {
                targetScore: futureOverride.targetScore10Y,
                catalyst: futureOverride.catalyst,
              }
            : base.forecast10Y,
          isRecommendedAutoAssemble,
          ...(isCachedFlag !== undefined ? { isCached: isCachedFlag } : {}),
        };
      };
      const cleanRegion = region.trim();
      if (!cleanRegion) return;

      const activeType = overridePropertyType || propertyType;
      const baseKey = lotAddress.trim()
        ? `${cleanRegion}__${lotAddress.trim()}`
        : cleanRegion;
      const cacheKey = activeType === 'apt_large' ? baseKey : `${activeType}::${baseKey}`;

      // 클라이언트 6시간 캐시 확인 (새로 분석이 아닐 때 0.05초 즉시 표시)
      if (!forceRefresh) {
        try {
          const rawCache = localStorage.getItem(CLIENT_REGION_CACHE_KEY);
          if (rawCache) {
            const cacheObj = JSON.parse(rawCache) as Record<
              string,
              { cachedAt: number; data: RegionAnalysisResult }
            >;
            const entry = cacheObj[cacheKey];
            if (entry && Date.now() - entry.cachedAt < CLIENT_CACHE_TTL_MS) {
              const mergedCached = applyRecommendationOverride(entry.data, true);
              setCurrentData(mergedCached);
              setAnalysisCacheMap((prev) => ({
                ...prev,
                [mergedCached.region]: mergedCached,
              }));
              setTargetPrice84(mergedCached.priceBenchmark.defaultTargetPrice84);
              setWeights(DEFAULT_WEIGHTS);
              setErrorMessage(null);
              return;
            }
          }
        } catch {
          // 무시
        }
      }

      setIsLoading(true);
      setLoadingStep(0);
      setErrorMessage(null);
      setLastFailedQuery(null);

      try {
        const res = await fetch('/api/analyze-region', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            region: cleanRegion,
            lotAddress: lotAddress.trim() || undefined,
            forceRefresh,
            propertyType: activeType,
          }),
        });

        const payload = await parseEncryptedResponse<{
          result?: RegionAnalysisResult;
          history?: HistoryPoint[];
          error?: string;
        }>(res);

        if (!res.ok || !payload.result) {
          throw new Error(
            payload.error || '지역 데이터를 불러오는 데 실패했습니다. 잠시 후 다시 시도해 주세요.'
          );
        }

        const result = applyRecommendationOverride(payload.result);
        setCurrentData(result);
        setAnalysisCacheMap((prev) => ({ ...prev, [result.region]: result }));
        setTargetPrice84(result.priceBenchmark.defaultTargetPrice84);
        setWeights(DEFAULT_WEIGHTS);
        setActiveChapter(1);

        // 클라이언트 캐시 저장
        try {
          const rawCache = localStorage.getItem(CLIENT_REGION_CACHE_KEY);
          const cacheObj = rawCache
            ? (JSON.parse(rawCache) as Record<
                string,
                { cachedAt: number; data: RegionAnalysisResult }
              >)
            : {};
          cacheObj[cacheKey] = { cachedAt: Date.now(), data: result };
          localStorage.setItem(CLIENT_REGION_CACHE_KEY, JSON.stringify(cacheObj));
        } catch {
          // 무시
        }

        // 일일 스냅샷 자동 누적
        upsertDailySnapshot(result);

        // 시계열 히스토리 누적 저장 (서버 + localStorage)
        setHistoryMap((prev) => {
          const prevList = prev[result.region] || [];
          const now = new Date();
          const dateLabel = `${String(now.getMonth() + 1).padStart(2, '0')}/${String(
            now.getDate()
          ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
            now.getMinutes()
          ).padStart(2, '0')}`;

          const newPoint: HistoryPoint = {
            date: dateLabel,
            timestamp: Date.now(),
            totalScore: result.scores.totalScore,
            locationInfra: result.scores.locationInfra.score,
            priceSupply: result.scores.priceSupply.score,
            policyDev: result.scores.policyDev.score,
            sentimentMomentum: result.scores.sentimentMomentum.score,
          };

          const merged =
            payload.history && payload.history.length > prevList.length
              ? payload.history
              : [...prevList, newPoint].slice(-20);

          const nextMap = { ...prev, [result.region]: merged };
          try {
            localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(nextMap));
          } catch {
            // 무시
          }
          return nextMap;
        });
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : '알 수 없는 오류가 발생했습니다.';
        setErrorMessage(msg);
        setLastFailedQuery({
          region: cleanRegion,
          forceRefresh,
          lotAddress,
          propertyType: activeType,
        });
      } finally {
        setIsLoading(false);
      }
    },
    [propertyType, upsertDailySnapshot]
  );

  const handleRecordTodaySnapshot = useCallback(
    (region: string) => {
      if (region === currentData.region) {
        upsertDailySnapshot(currentData);
      } else {
        handleSearch(region, false);
      }
    },
    [currentData, handleSearch, upsertDailySnapshot]
  );

  const handleResetSimulation = useCallback(() => {
    setTargetPrice84(currentData.priceBenchmark.defaultTargetPrice84);
    setWeights(DEFAULT_WEIGHTS);
    setProjectOptions(DEFAULT_PROJECT_OPTIONS);
  }, [currentData]);

  // 실시간 시뮬레이션 점수 계산
  const simulation = useMemo(
    () => simulateScores(currentData, targetPrice84, weights, projectOptions),
    [currentData, targetPrice84, weights, projectOptions]
  );

  const isSimulated =
    targetPrice84 !== currentData.priceBenchmark.defaultTargetPrice84 ||
    projectOptions.isPriceCapApplied !== DEFAULT_PROJECT_OPTIONS.isPriceCapApplied ||
    projectOptions.scaleTier !== DEFAULT_PROJECT_OPTIONS.scaleTier ||
    projectOptions.brandTier !== DEFAULT_PROJECT_OPTIONS.brandTier ||
    weights.locationInfra !== DEFAULT_WEIGHTS.locationInfra ||
    weights.priceSupply !== DEFAULT_WEIGHTS.priceSupply ||
    weights.policyDev !== DEFAULT_WEIGHTS.policyDev ||
    weights.sentimentMomentum !== DEFAULT_WEIGHTS.sentimentMomentum;

  const currentHistory = historyMap[currentData.region] || [];

  return (
    <main className="min-h-screen bg-[#0F172A] text-slate-100 overflow-x-hidden pt-[env(safe-area-inset-top)] pb-[calc(2.5rem+env(safe-area-inset-bottom))] print:bg-white print:text-black print:p-0">
      <PrintableSummarySheet data={currentData} simulatedTotal={simulation.totalScore} />
      <div className="mx-auto max-w-3xl p-4 space-y-4 print:hidden">
        {/* ① 상단 지역 검색 & 즐겨찾기 바 */}
        <RegionSearchBar
          currentRegion={currentData.region}
          currentLotAddress={currentData.lotAddress}
          pinnedRegions={pinnedRegions}
          isLoading={isLoading}
          isCached={currentData.isCached}
          isSampleData={currentData.isSampleData}
          analyzedAt={currentData.analyzedAt}
          onSearch={handleSearch}
          onTogglePin={handleTogglePin}
          onOpenReliability={() => setIsReliabilityOpen(true)}
          onOpenReport={() => setIsReportOpen(true)}
          onOpenRecommend={() => setIsRecommendOpen(true)}
          onOpenGuide={() => setIsGuideOpen(true)}
          onOpenApiKeys={() => setIsApiKeysOpen(true)}
          apiKeyAlertCount={apiKeySummary?.alertCount || 0}
          showAdminTools={isAdminMode}
        />

        {/* ①-0 API 키 만료 1개월 전 사전 알림 배너 (관리자 전용 모드 ?admin=1 에서만 표시) */}
        {isAdminMode && apiKeySummary && apiKeySummary.alertCount > 0 && (
          <div
            role="alert"
            className="rounded-2xl border border-amber-400/60 bg-amber-500/15 p-3.5 sm:p-4 text-xs text-amber-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-300 mt-0.5 animate-pulse" />
              <div className="space-y-1">
                <p className="font-extrabold text-amber-200 text-xs sm:text-sm">
                  API 키 유효기간 만료 사전 알림 ({apiKeySummary.alertCount}건 확인 필요)
                </p>
                <p className="text-amber-100/90 leading-relaxed">
                  {[
                    ...apiKeySummary.expiredOrMissingItems.map(
                      (i) =>
                        `${i.name}(${i.status === 'missing' ? '미등록' : '만료됨'})`
                    ),
                    ...apiKeySummary.expiringSoonItems.map(
                      (i) => `${i.name}(D-${i.daysRemaining})`
                    ),
                  ].join(', ')}{' '}
                  — 서비스 중단을 막기 위해 미리 연장·재발급받아 적용해 주세요.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsApiKeysOpen(true)}
              className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 px-3.5 py-2 text-xs font-extrabold text-slate-950 transition"
            >
              <KeyRound className="h-3.5 w-3.5" />
              재발급·만료일 관리
            </button>
          </div>
        )}

        {/* ①-1 5대 부동산 유형 선택 바 (유형별 10년 실거래 API & 전용 채점 전환) */}
        <div className="rounded-2xl border border-[#334155] bg-[#1E293B]/90 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-200">
              부동산 유형 선택 (유형별 10년 실거래 API · 채점 기준 자동 전환)
            </span>
            <span className="text-[11px] text-emerald-300 font-semibold">
              {getPropertyTypeMeta(propertyType).description}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5">
            {PROPERTY_TYPES.map((pt) => {
              const active = propertyType === pt.id;
              return (
                <button
                  key={pt.id}
                  type="button"
                  disabled={isLoading}
                  onClick={() => {
                    setPropertyType(pt.id);
                    handleSearch(
                      currentData.region,
                      false,
                      currentData.lotAddress || '',
                      undefined,
                      pt.id
                    );
                  }}
                  className={`min-h-[40px] rounded-xl border px-2 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'border-emerald-400 bg-emerald-500 text-slate-950 font-extrabold shadow'
                      : 'border-[#334155] bg-[#0F172A] text-slate-300 hover:border-slate-500'
                  } disabled:opacity-50`}
                >
                  {pt.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* 에러 알림 배너 + 재시도 버튼 */}
        {errorMessage && (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-rose-300">실시간 분석 요청 오류</p>
                <p className="leading-relaxed">{errorMessage}</p>
              </div>
            </div>
            {lastFailedQuery && (
              <button
                type="button"
                onClick={() =>
                  handleSearch(
                    lastFailedQuery.region,
                    lastFailedQuery.forceRefresh,
                    lastFailedQuery.lotAddress || '',
                    undefined,
                    lastFailedQuery.propertyType
                  )
                }
                className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-500 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-400"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                재시도
              </button>
            )}
          </div>
        )}

        {/* 로딩 중 스켈레톤 또는 4단계 챕터 본문 */}
        {isLoading ? (
          <DashboardSkeleton stepIndex={loadingStep} />
        ) : (
          <>
            {/* 70대 어르신 맞춤: 4개 챕터 책장 넘기기 메뉴 */}
            <nav
              aria-label="분석 결과 챕터 이동"
              className="rounded-2xl border border-[#334155] bg-[#1E293B] p-2.5 shadow-lg"
            >
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  {
                    id: 1 as const,
                    step: '1장',
                    title: '종합 점수',
                    sub: '이 동네 몇 점?',
                    icon: Gauge,
                  },
                  {
                    id: 2 as const,
                    step: '2장',
                    title: '상세 근거',
                    sub: '시세·공고·전략',
                    icon: FileText,
                  },
                  {
                    id: 3 as const,
                    step: '3장',
                    title: '20년 예측',
                    sub: '과거10년·미래10년',
                    icon: CalendarClock,
                  },
                  {
                    id: 4 as const,
                    step: '4장',
                    title: '가설계·수지',
                    sub: '도면·예상 순이익',
                    icon: Building2,
                  },
                ].map((ch) => {
                  const Icon = ch.icon;
                  const active = activeChapter === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setActiveChapter(ch.id)}
                      className={`flex items-center gap-2.5 rounded-xl border p-3 text-left transition min-h-[60px] ${
                        active
                          ? 'border-emerald-400 bg-emerald-500 text-slate-950 shadow-md'
                          : 'border-[#334155] bg-[#0F172A] text-slate-200 hover:border-slate-500'
                      }`}
                    >
                      <Icon
                        className={`h-5 w-5 shrink-0 ${
                          active ? 'text-slate-950' : 'text-emerald-400'
                        }`}
                      />
                      <div className="min-w-0">
                        <span
                          className={`block text-[11px] font-extrabold ${
                            active ? 'text-slate-900' : 'text-emerald-400'
                          }`}
                        >
                          {ch.step} · {ch.title}
                        </span>
                        <span
                          className={`block text-xs font-bold truncate ${
                            active ? 'text-slate-950' : 'text-slate-300'
                          }`}
                        >
                          {ch.sub}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </nav>

            {/* 1장: 종합 분양성 점수 카드 */}
            {activeChapter === 1 && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
                  <strong className="text-emerald-300">1단계 · 현재 점수 확인:</strong>{' '}
                  <strong>{currentData.region}</strong>
                  {currentData.lotAddress ? ` (${currentData.lotAddress})` : ''}의{' '}
                  <strong>{getPropertyTypeMeta(propertyType).shortLabel}</strong> 기준 종합 점수는{' '}
                  <strong className="text-white">{simulation.totalScore}점</strong>입니다. 아래에서 왜 이 점수가 나왔는지 순서대로 확인하세요.
                </div>
                <ScoreOverviewCard
                  data={currentData}
                  simulatedTotal={simulation.totalScore}
                  adjustedPriceSupplyScore={simulation.adjustedPriceSupplyScore}
                  weightedBreakdown={simulation.weightedBreakdown}
                  isSimulated={isSimulated}
                  onResetSimulation={handleResetSimulation}
                />
              </div>
            )}

            {/* 2장: 상세 분석 탭 (공고·인프라·용도지역 / 시장·실거래·경쟁권 / 심리·전략) */}
            {activeChapter === 2 && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-sm text-sky-100">
                  <strong className="text-sky-300">2단계 · 점수 근거 검증:</strong> 1장에서 보신{' '}
                  <strong className="text-white">{simulation.totalScore}점</strong>을 결정한 실제{' '}
                  <strong>국토부 실거래가 · 용도지역 · 정부 공고 · 주변 거리</strong> 내역입니다.
                </div>
                <DetailTabs data={currentData} />
              </div>
            )}

            {/* 3장: 과거 10년 · 미래 10년 예측 시계열 + 누적 변화 차트 */}
            {activeChapter === 3 && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-violet-500/30 bg-violet-500/10 px-4 py-3 text-sm text-violet-100">
                  <strong className="text-violet-300">3단계 · 20년 가치 변화 확인:</strong> 2장에서 본 공고·입주물량·10년 실거래 흐름을 바탕으로, 현재{' '}
                  <strong className="text-white">{simulation.totalScore}점</strong>에서{' '}
                  {currentData.forecast5Y
                    ? `5년 뒤 ${currentData.forecast5Y.targetScore}점`
                    : '향후 5~10년'}
                  {currentData.forecast10Y
                    ? ` · 10년 뒤 ${currentData.forecast10Y.targetScore}점`
                    : ''}
                  까지 어떻게 변하는지 확인하세요.
                </div>
                <TimelineAndForecast data={currentData} />
                <HistoryTrendChart region={currentData.region} history={currentHistory} />
              </div>
            )}

            {/* 4장: 디스코 스타일 위성·지적도 탐색기 + 분양가·조건 시뮬레이터 + 지적도 터치 합필 가설계·사업수지 */}
            {activeChapter === 4 && (
              <div className="space-y-4">
                <DiscoMapExplorer
                  data={currentData}
                  onSelectLotForAnalysis={(lotAddr) => {
                    handleSearch(currentData.region, false, lotAddr, undefined, propertyType);
                  }}
                />
                {currentData.lotAddress && currentData.lotAddress.trim() ? (
                  <>
                    <div className="rounded-2xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 text-sm text-cyan-100">
                      <strong className="text-cyan-300">4단계 · 실전 가설계 &amp; 수익 계산:</strong>{' '}
                      지적도에서 주변 필지를 터치로 추가·합필해 실제 땅 모양 위에 건물을 올려보고{' '}
                      <strong>예상 세대수와 순이익</strong>을 바로 계산합니다.
                    </div>
                    <MassingPlanner data={currentData} />
                  </>
                ) : (
                  <div className="rounded-2xl border-2 border-amber-400/50 bg-[#1E293B] p-5 space-y-3">
                    <div className="space-y-1">
                      <h3 className="text-base sm:text-lg font-extrabold text-amber-300 flex items-center gap-2">
                        <Building2 className="h-5 w-5 shrink-0" />
                        상세 지번을 입력해야 가설계 도면과 예상 순이익이 열립니다
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        지금은 <strong>{currentData.region}</strong> 전체 평균으로 보고 계십니다. 정확한 땅 모양과 주변 필지를 터치로 묶어보려면 아래에 상세 지번(예: 칠곡리 285)을 입력해 주세요.
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={quickLotInput}
                        onChange={(e) => setQuickLotInput(e.target.value)}
                        placeholder="예: 칠곡리 285 (또는 쉼표로 여러 지번)"
                        className="flex-1 min-h-[48px] rounded-xl border border-[#475569] bg-[#0F172A] px-3.5 py-2 text-base font-bold text-white placeholder:text-slate-500"
                      />
                      <button
                        type="button"
                        disabled={!quickLotInput.trim()}
                        onClick={() => {
                          if (!quickLotInput.trim()) return;
                          handleSearch(
                            currentData.region,
                            false,
                            quickLotInput.trim(),
                            undefined,
                            propertyType
                          );
                        }}
                        className="min-h-[48px] rounded-xl bg-emerald-500 px-5 py-2.5 text-base font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
                      >
                        이 지번으로 가설계 열기
                      </button>
                    </div>
                  </div>
                )}

                <InteractiveSimulator
                  data={currentData}
                  targetPrice84={targetPrice84}
                  priceGapPercent={simulation.priceGapPercent}
                  weights={weights}
                  projectOptions={projectOptions}
                  onChangeTargetPrice={setTargetPrice84}
                  onChangeWeights={setWeights}
                  onChangeProjectOptions={setProjectOptions}
                  onReset={handleResetSimulation}
                />
              </div>
            )}

            {/* 하단 맥락형 책장 넘기기 (이전 장 / 다음 장 또는 최종 A4 보고서 인쇄) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <button
                type="button"
                disabled={activeChapter === 1}
                onClick={() => {
                  setActiveChapter((c) => Math.max(1, c - 1) as 1 | 2 | 3 | 4);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="min-h-[54px] flex items-center justify-center gap-2 rounded-2xl border border-[#475569] bg-[#1E293B] px-4 py-3 text-base font-extrabold text-slate-100 hover:border-slate-400 disabled:opacity-35"
              >
                <ChevronLeft className="h-5 w-5" />
                이전 장
              </button>

              {activeChapter < 4 ? (
                <button
                  type="button"
                  onClick={() => {
                    setActiveChapter((c) => Math.min(4, c + 1) as 1 | 2 | 3 | 4);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="sm:col-span-2 min-h-[54px] flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-4 py-3 text-sm sm:text-base font-extrabold text-slate-950 hover:bg-emerald-400"
                >
                  <span>
                    {activeChapter === 1
                      ? `2장 · 왜 ${simulation.totalScore}점인지 상세 근거 보기`
                      : activeChapter === 2
                      ? '3장 · 그래서 5년·10년 뒤 몇 점까지 오를까?'
                      : '4장 · 실제로 지으면 몇 세대·얼마 남을까?'}
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="sm:col-span-2 min-h-[54px] flex items-center justify-center gap-2 rounded-2xl bg-amber-400 px-4 py-3 text-base font-extrabold text-slate-950 hover:bg-amber-300"
                >
                  <Printer className="h-5 w-5 shrink-0" />
                  <span>최종 A4 보고서 인쇄 · PDF로 저장하기</span>
                </button>
              )}
            </div>

            {/* 검색 그라운딩 출처 푸터 */}
            {currentData.sources && currentData.sources.length > 0 && (
              <footer className="rounded-2xl border border-[#334155] bg-[#1E293B]/60 p-4 space-y-2">
                <span className="block text-[11px] font-semibold text-slate-400">
                  데이터 출처 및 참고 링크
                </span>
                <div className="flex flex-wrap gap-2">
                  {currentData.sources.map((src, idx) => (
                    <a
                      key={idx}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#334155] bg-[#0F172A] px-2.5 py-1 text-[11px] text-slate-300 hover:border-emerald-500/50 hover:text-emerald-400"
                    >
                      <span className="truncate max-w-[180px]">{src.title}</span>
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  ))}
                </div>
              </footer>
            )}
          </>
        )}
      </div>

      {/* 1,200건 백테스팅 신뢰도 검증 & 점수 산정 기준 모달 */}
      <ReliabilityModal
        isOpen={isReliabilityOpen}
        onClose={() => setIsReliabilityOpen(false)}
      />

      {/* 즐겨찾기 일일 누적 & 월간/분기/반기/년간 보고서 모달 */}
      <MonitoringReportModal
        isOpen={isReportOpen}
        onClose={() => setIsReportOpen(false)}
        pinnedRegions={pinnedRegions}
        currentRegion={currentData.region}
        currentAnalysis={currentData}
        analysisCacheMap={analysisCacheMap}
        dailySnapshotsMap={dailySnapshotsMap}
        onRecordTodaySnapshot={handleRecordTodaySnapshot}
        onRemovePin={handleTogglePin}
      />

      {/* 유망 개발 후보지 추천 & 토지이음 연동 모달 */}
      <RecommendSitesModal
        isOpen={isRecommendOpen}
        onClose={() => setIsRecommendOpen(false)}
        onSelectRegion={(region, futureOverride, selectedType, representativeLot) => {
          if (selectedType) setPropertyType(selectedType);
          handleSearch(
            region,
            false,
            representativeLot || '',
            futureOverride,
            selectedType,
            true
          );
        }}
      />

      {/* 음성 동영상 사용법 가이드 모달 */}
      <VideoGuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
      />

      {/* API 키 유효기간 · 1개월 전 사전 알림 관리 모달 */}
      <ApiKeyExpiryModal
        isOpen={isApiKeysOpen}
        onClose={() => setIsApiKeysOpen(false)}
        summary={apiKeySummary}
        onUpdated={(next) => setApiKeySummary(next)}
      />
    </main>
  );
}
