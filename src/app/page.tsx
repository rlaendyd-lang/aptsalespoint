'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { parseEncryptedResponse } from '@/lib/payloadCipher';
import {
  AlertCircle,
  AlertTriangle,
  Bookmark,
  Building2,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Download,
  ExternalLink,
  FileText,
  Gauge,
  KeyRound,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import ApiKeyExpiryModal from '@/components/ApiKeyExpiryModal';
import DashboardSkeleton from '@/components/DashboardSkeleton';
import DetailTabs from '@/components/DetailTabs';
import DiscoMapExplorer from '@/components/DiscoMapExplorer';
import HistoryTrendChart from '@/components/HistoryTrendChart';
import InteractiveSimulator from '@/components/InteractiveSimulator';
import MassingPlanner from '@/components/MassingPlanner';
import ModeSelectorModal, { type UserMode } from '@/components/ModeSelectorModal';
import PartnerWorkspace from '@/components/partner/PartnerWorkspace';
import MonitoringReportModal from '@/components/MonitoringReportModal';
import MyManagementTab from '@/components/MyManagementTab';
import PersonalLifestyleCard from '@/components/PersonalLifestyleCard';
import PersonalAiSearchBar from '@/components/personal/PersonalAiSearchBar';
import PersonalAssetScorecard from '@/components/personal/PersonalAssetScorecard';
import PersonalBudgetLoanCard from '@/components/personal/PersonalBudgetLoanCard';
import PersonalDealChecklistCard from '@/components/personal/PersonalDealChecklistCard';
import PersonalPresaleRadarCard from '@/components/personal/PersonalPresaleRadarCard';
import PersonalRecommendModal from '@/components/personal/PersonalRecommendModal';
import PersonalSafetyCard from '@/components/personal/PersonalSafetyCard';
import PersonalSubscriptionCard from '@/components/personal/PersonalSubscriptionCard';
import PersonalSunlightViewer from '@/components/personal/PersonalSunlightViewer';
import PersonalWizardHero from '@/components/personal/PersonalWizardHero';
import PersonalYieldCalculatorCard from '@/components/personal/PersonalYieldCalculatorCard';
import PromoSplashModal from '@/components/PromoSplashModal';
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
import { generateRegionReportPdfFile } from '@/lib/pdfReportGenerator';
import { recalibrateRegionAnalysis, SCORING_MODEL_VERSION } from '@/lib/precisionScoring';
import {
  getPersonalAssetMeta,
  getPersonalLifestyleMeta,
  getPropertyTypeMeta,
  PERSONAL_ASSETS,
  PersonalLifestyleId,
  PROPERTY_TYPES,
  TRANSACTION_TYPES,
} from '@/lib/propertyTypes';
import {
  DEFAULT_PROJECT_OPTIONS,
  DEFAULT_WEIGHTS,
  getScoreGradeInfo,
  simulateScores,
} from '@/lib/scoring';
import type { ApiKeyMonitorSummary } from '@/lib/apiKeyMonitor';
import {
  DEFAULT_SUBSCRIPTION_PROFILE,
  type UserSubscriptionProfile,
} from '@/lib/subscriptionEligibility';
import {
  DailySnapshot,
  HistoryPoint,
  PersonalAssetType,
  ProjectOptionConfig,
  PropertyType,
  RegionAnalysisResult,
  TransactionType,
  WeightConfig,
} from '@/types/analysis';

const PINNED_STORAGE_KEY = 'ai_realestate_pinned_regions_v1';
const HISTORY_STORAGE_KEY = 'ai_realestate_history_v1';
const DAILY_SNAPSHOTS_KEY = 'ai_realestate_daily_snapshots_v1';
const CLIENT_REGION_CACHE_KEY = 'ai_realestate_client_cache_v2';
const CLIENT_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6시간 클라이언트 즉시 캐시

export default function HomePage() {
  const [currentData, setCurrentData] = useState<RegionAnalysisResult | null>(null);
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
  const [activeChapter, setActiveChapter] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [chapter4Tab, setChapter4Tab] = useState<'map' | 'massing' | 'sim'>('map');
  const [userMode, setUserMode] = useState<UserMode>('pro');
  const [assetType, setAssetType] = useState<PersonalAssetType>('apt');
  const [transactionType, setTransactionType] = useState<TransactionType>('presale');
  const [lifestyleId, setLifestyleId] = useState<PersonalLifestyleId>('first_home');
  void setLifestyleId;
  const [annualIncomeManwon, setAnnualIncomeManwon] = useState<number>(7500);
  const [cashManwon, setCashManwon] = useState<number>(20000);
  const [subscriptionProfile, setSubscriptionProfile] = useState<UserSubscriptionProfile>(
    DEFAULT_SUBSCRIPTION_PROFILE
  );
  const [subscriptionFocusHint, setSubscriptionFocusHint] = useState<string | null>(null);
  // 프로그램 진입 시마다 개인/기업 선택 화면을 반드시 띄우기 위해 초기값은 항상 false 유지
  const [hasPickedUserMode, setHasPickedUserMode] = useState<boolean>(false);
  const [isModeSelectorOpen, setIsModeSelectorOpen] = useState<boolean>(false);
  const [isSourcesOpen, setIsSourcesOpen] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [navNotice, setNavNotice] = useState<string | null>(null);
  const [cameFromPartner, setCameFromPartner] = useState<boolean>(false);
  const isPopStateRestoringRef = useRef<boolean>(false);
  const lastHistorySigRef = useRef<string>('');
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<boolean>(false);
  const [lastFailedQuery, setLastFailedQuery] = useState<{
    region: string;
    forceRefresh: boolean;
    lotAddress?: string;
    propertyType?: PropertyType;
  } | null>(null);

  // 초기 마운트 시 localStorage에서 즐겨찾기, 히스토리, 일일 스냅샷, 이용 모드 복원
  useEffect(() => {
    try {
      const savedMode = localStorage.getItem('land_insight_user_mode');
      if (savedMode === 'personal' || savedMode === 'pro' || savedMode === 'partner') {
        // 직전 선택 모드는 모달 하이라이트 기본값으로만 활용하고, 진입 시 선택 화면은 항상 노출
        setUserMode(savedMode);
      }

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
        const now = Date.now();
        const mapped: Record<string, RegionAnalysisResult> = {};
        const latestAtByRegion: Record<string, number> = {};
        for (const entry of Object.values(parsedCache)) {
          if (
            entry?.data?.region &&
            !entry.data.lotAddress &&
            typeof entry.cachedAt === 'number' &&
            now - entry.cachedAt < CLIENT_CACHE_TTL_MS
          ) {
            const r = entry.data.region;
            if (!latestAtByRegion[r] || entry.cachedAt > latestAtByRegion[r]) {
              // 보관함·캐시에 저장된 구버전 채점 데이터도 즉시 최신 보수적 기준으로 재교정
              mapped[r] = recalibrateRegionAnalysis(entry.data);
              latestAtByRegion[r] = entry.cachedAt;
            }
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
      isRecommendedAutoAssemble = false,
      keepChapter = false
    ) => {
      const activeType = overridePropertyType || propertyType;
      const applyRecommendationOverride = (
        base: RegionAnalysisResult,
        isCachedFlag?: boolean
      ): RegionAnalysisResult => {
        const baseWithType: RegionAnalysisResult = {
          ...base,
          propertyType: base.propertyType || activeType,
        };
        if (!futureOverride) {
          return {
            ...baseWithType,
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
          ...baseWithType,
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
            : baseWithType.forecast10Y,
          isRecommendedAutoAssemble,
          ...(isCachedFlag !== undefined ? { isCached: isCachedFlag } : {}),
        };
      };
      const cleanRegion = region.trim();
      if (!cleanRegion) return;
      const lastDongToken = cleanRegion.split(/\s+/).pop() || '';
      let cleanLotAddress = lotAddress.trim();
      if (cleanLotAddress.startsWith(`${cleanRegion} `)) {
        cleanLotAddress = cleanLotAddress.slice(cleanRegion.length).trim();
      }
      if (lastDongToken && cleanLotAddress.startsWith(`${lastDongToken} `)) {
        cleanLotAddress = cleanLotAddress.slice(lastDongToken.length).trim();
      }

      const baseKey = cleanLotAddress
        ? `${cleanRegion}__${cleanLotAddress}`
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
            if (
              entry &&
              Date.now() - entry.cachedAt < CLIENT_CACHE_TTL_MS &&
              entry.data?.scoringVersion === SCORING_MODEL_VERSION
            ) {
              const mergedCached = applyRecommendationOverride(entry.data, true);
              setCurrentData(mergedCached);
              setAnalysisCacheMap((prev) => ({
                ...prev,
                [mergedCached.region]: mergedCached,
              }));
              setTargetPrice84(mergedCached.priceBenchmark.defaultTargetPrice84);
              setWeights(DEFAULT_WEIGHTS);
              setProjectOptions(DEFAULT_PROJECT_OPTIONS);
              setQuickLotInput(cleanLotAddress);
              if (!keepChapter) setActiveChapter(1);
              upsertDailySnapshot(mergedCached);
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
            lotAddress: cleanLotAddress || undefined,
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
        setProjectOptions(DEFAULT_PROJECT_OPTIONS);
        setQuickLotInput(lotAddress.trim());
        if (!keepChapter) setActiveChapter(1);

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
          lotAddress: cleanLotAddress,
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
      if (currentData && region === currentData.region) {
        upsertDailySnapshot(currentData);
      } else {
        handleSearch(region, false);
      }
    },
    [currentData, handleSearch, upsertDailySnapshot]
  );

  const handleSelectUserMode = useCallback(
    (mode: UserMode) => {
      if (mode === 'partner') {
        setCameFromPartner(false);
      }
      setUserMode(mode);
      setHasPickedUserMode(true);
      setIsModeSelectorOpen(false);
      try {
        localStorage.setItem('land_insight_user_mode', mode);
      } catch {
        // 무시
      }
      if (mode === 'personal') {
        if (propertyType === 'factory_warehouse' || propertyType === 'data_center') {
          setPropertyType('apt_large');
        }
        if (chapter4Tab === 'massing') {
          setChapter4Tab('map');
        }
      }
    },
    [propertyType, chapter4Tab]
  );

  const handlePromoFinish = useCallback(() => {
    if (!hasPickedUserMode) {
      setIsModeSelectorOpen(true);
    }
  }, [hasPickedUserMode]);

  // 모바일·브라우저 뒤로가기 시 앱이 종료되지 않고 한 단계 전 화면으로 돌아가도록 히스토리 동기화
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handlePopState = (event: PopStateEvent) => {
      // 열려 있는 모달이 있으면 모달부터 닫고 현재 화면 유지
      if (
        isModeSelectorOpen ||
        isRecommendOpen ||
        isGuideOpen ||
        isReportOpen ||
        isReliabilityOpen ||
        isApiKeysOpen ||
        isSourcesOpen
      ) {
        setIsModeSelectorOpen(false);
        setIsRecommendOpen(false);
        setIsGuideOpen(false);
        setIsReportOpen(false);
        setIsReliabilityOpen(false);
        setIsApiKeysOpen(false);
        setIsSourcesOpen(false);
        return;
      }

      const st = event.state as
        | {
            appNav?: boolean;
            userMode?: UserMode;
            activeChapter?: 1 | 2 | 3 | 4 | 5 | 6;
            chapter4Tab?: 'map' | 'massing' | 'sim';
            hasData?: boolean;
            cameFromPartner?: boolean;
          }
        | null;

      if (!st?.appNav) return;

      isPopStateRestoringRef.current = true;
      if (st.userMode) setUserMode(st.userMode);
      if (st.activeChapter) setActiveChapter(st.activeChapter);
      if (st.chapter4Tab) setChapter4Tab(st.chapter4Tab);
      if (typeof st.cameFromPartner === 'boolean') {
        setCameFromPartner(st.cameFromPartner);
      }
      if (st.hasData === false) {
        setCurrentData(null);
      }
      lastHistorySigRef.current = JSON.stringify({
        userMode: st.userMode ?? userMode,
        activeChapter: st.activeChapter ?? activeChapter,
        chapter4Tab: st.chapter4Tab ?? chapter4Tab,
        hasData: Boolean(st.hasData),
        cameFromPartner: Boolean(st.cameFromPartner),
      });
      setTimeout(() => {
        isPopStateRestoringRef.current = false;
      }, 0);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [
    isModeSelectorOpen,
    isRecommendOpen,
    isGuideOpen,
    isReportOpen,
    isReliabilityOpen,
    isApiKeysOpen,
    isSourcesOpen,
    userMode,
    activeChapter,
    chapter4Tab,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isPopStateRestoringRef.current) return;

    const statePayload = {
      appNav: true,
      userMode,
      activeChapter,
      chapter4Tab,
      hasData: Boolean(currentData),
      cameFromPartner,
    };
    const sig = JSON.stringify({
      userMode,
      activeChapter,
      chapter4Tab,
      hasData: Boolean(currentData),
      cameFromPartner,
    });

    if (!lastHistorySigRef.current) {
      window.history.replaceState(statePayload, '');
      lastHistorySigRef.current = sig;
      return;
    }

    if (lastHistorySigRef.current !== sig) {
      window.history.pushState(statePayload, '');
      lastHistorySigRef.current = sig;
    }
  }, [userMode, activeChapter, chapter4Tab, currentData, cameFromPartner]);

  const handleResetSimulation = useCallback(() => {
    const baseData = currentData ?? ANSEONG_WONGOK_SAMPLE;
    setTargetPrice84(baseData.priceBenchmark.defaultTargetPrice84);
    setWeights(DEFAULT_WEIGHTS);
    setProjectOptions(DEFAULT_PROJECT_OPTIONS);
  }, [currentData]);

  // 실시간 시뮬레이션 점수 계산
  const simulationBase = currentData ?? ANSEONG_WONGOK_SAMPLE;
  const simulation = useMemo(
    () => simulateScores(simulationBase, targetPrice84, weights, projectOptions),
    [simulationBase, targetPrice84, weights, projectOptions]
  );

  const isSimulated =
    Boolean(currentData) &&
    (targetPrice84 !== simulationBase.priceBenchmark.defaultTargetPrice84 ||
      projectOptions.isPriceCapApplied !== DEFAULT_PROJECT_OPTIONS.isPriceCapApplied ||
      projectOptions.scaleTier !== DEFAULT_PROJECT_OPTIONS.scaleTier ||
      projectOptions.brandTier !== DEFAULT_PROJECT_OPTIONS.brandTier ||
      weights.locationInfra !== DEFAULT_WEIGHTS.locationInfra ||
      weights.priceSupply !== DEFAULT_WEIGHTS.priceSupply ||
      weights.policyDev !== DEFAULT_WEIGHTS.policyDev ||
      weights.sentimentMomentum !== DEFAULT_WEIGHTS.sentimentMomentum);

  const currentHistory = currentData ? historyMap[currentData.region] || [] : [];

  // 시뮬레이터(목표가·가중치·옵션) 조정 시 관심지역·보고서 등 모든 뷰가 동일한 점수를 보도록 동기화
  const syncedCurrentData = useMemo<RegionAnalysisResult | null>(() => {
    if (!currentData) return null;
    if (!isSimulated) return currentData;
    const g = getScoreGradeInfo(simulation.totalScore);
    return {
      ...currentData,
      scores: {
        ...currentData.scores,
        priceSupply: {
          ...currentData.scores.priceSupply,
          score: simulation.adjustedPriceSupplyScore,
        },
        totalScore: simulation.totalScore,
        grade: g.grade,
        gradeDescription: g.description,
      },
    };
  }, [currentData, isSimulated, simulation.totalScore, simulation.adjustedPriceSupplyScore]);

  const showNavNotice = useCallback((msg: string) => {
    setNavNotice(msg);
    setTimeout(() => setNavNotice(null), 3000);
  }, []);

  const handleDownloadReportPdf = useCallback(async () => {
    if (!syncedCurrentData || isDownloadingPdf) return;
    setIsDownloadingPdf(true);
    try {
      const pdfFile = await generateRegionReportPdfFile(syncedCurrentData);
      const url = URL.createObjectURL(pdfFile);
      const a = document.createElement('a');
      a.href = url;
      a.download = pdfFile.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showNavNotice(`${pdfFile.name} 파일이 저장되었습니다.`);
    } catch {
      showNavNotice('PDF 보고서 생성 중 오류가 발생했습니다. 다시 시도해 주세요.');
    } finally {
      setIsDownloadingPdf(false);
    }
  }, [syncedCurrentData, isDownloadingPdf, showNavNotice]);

  const handleSelectChapter = useCallback(
    (chapter: 1 | 2 | 3 | 4 | 5 | 6) => {
      if (!currentData && chapter >= 2 && chapter <= 4) {
        showNavNotice('먼저 위 검색창에서 동네를 검색하거나 추천을 선택해 주세요.');
        return;
      }
      setActiveChapter(chapter);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [currentData, showNavNotice]
  );

  return (
    <main className="min-h-screen bg-[#F4F6FA] text-slate-900 overflow-x-clip pt-[env(safe-area-inset-top)] pb-8 sm:pb-10">
      <div className="mx-auto max-w-3xl px-3 py-3 sm:p-4 space-y-3 sm:space-y-4">
        {/* ① 상단 지역 검색 & 즐겨찾기 바 (공동개발 모드에서는 완전히 숨김) */}
            {userMode !== 'partner' && (
            <RegionSearchBar
              currentRegion={currentData?.region || ''}
              currentLotAddress={currentData?.lotAddress || ''}
              pinnedRegions={pinnedRegions}
              isLoading={isLoading}
              isCached={currentData?.isCached || false}
              isSampleData={false}
              analyzedAt={currentData?.analyzedAt || ''}
              onSearch={handleSearch}
              onTogglePin={handleTogglePin}
              onOpenReliability={() => setIsReliabilityOpen(true)}
              onOpenReport={() => {
                if (!currentData && pinnedRegions.length === 0) {
                  showNavNotice('먼저 지역을 검색하거나 관심지역을 저장해 주세요.');
                  return;
                }
                setIsReportOpen(true);
              }}
              onOpenRecommend={() => setIsRecommendOpen(true)}
              onOpenGuide={() => setIsGuideOpen(true)}
              onOpenApiKeys={() => setIsApiKeysOpen(true)}
              apiKeyAlertCount={apiKeySummary?.alertCount || 0}
              showAdminTools={isAdminMode}
              userMode={userMode}
              personalAssetLabel={`${getPersonalAssetMeta(assetType).emoji} ${getPersonalAssetMeta(assetType).label}`}
              onOpenModeSelector={() => setIsModeSelectorOpen(true)}
            />
            )}

            {/* 개인용 AI 말로·글로 맞춤 동네 찾기 (연속 추가 검색 지원) */}
            {userMode === 'personal' && (
              <PersonalAiSearchBar
                assetType={assetType}
                transactionType={transactionType}
                annualIncomeManwon={annualIncomeManwon}
                cashManwon={cashManwon}
                compactWhenAnalyzed={Boolean(currentData)}
                onSelectRegion={(region, recAsset, recTx) => {
                  const nextAsset = recAsset || assetType;
                  if (recAsset) {
                    setAssetType(recAsset);
                  }
                  if (recTx) {
                    setTransactionType(recTx);
                  }
                  const mapped = getPersonalAssetMeta(nextAsset).mappedPropertyType;
                  setPropertyType(mapped);
                  handleSearch(region, false, '', undefined, mapped);
                }}
              />
            )}

            {/* ①-0 API 키 만료 1개월 전 사전 알림 배너 (관리자 전용 모드 ?admin=1 에서만 표시) */}
            {isAdminMode && apiKeySummary && apiKeySummary.alertCount > 0 && (
              <div
                role="alert"
                className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5 sm:p-4 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 mt-0.5 animate-pulse" />
                  <div className="space-y-1">
                    <p className="font-extrabold text-amber-900 text-xs sm:text-sm">
                      API 키 유효기간 만료 사전 알림 ({apiKeySummary.alertCount}건 확인 필요)
                    </p>
                    <p className="text-amber-800 leading-relaxed">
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
                  className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-white transition"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  재발급·만료일 관리
                </button>
              </div>
            )}

            {/* ①-1 유형 선택 바 (공동개발 모드에서는 숨김; 개인 모드: 첫 화면 위저드 집중) */}
            {userMode === 'personal' ? (
              (Boolean(currentData) || activeChapter !== 1) && (
              <div className="rounded-2xl border border-sky-200/80 bg-white px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-[0_4px_16px_rgba(2,132,199,0.06)] space-y-2">
                {/* 1행: 거래 방식 (분양·청약 / 매매·매입 / 전월세) + 즉시 실행/상태 안내 */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-xl bg-slate-100 p-0.5 gap-0.5">
                    {TRANSACTION_TYPES.map((tx) => {
                      const allowed =
                        getPersonalAssetMeta(assetType).allowedTransactions.includes(tx.id);
                      const active = transactionType === tx.id;
                      const label =
                        assetType === 'commercial' && tx.id === 'rent'
                          ? tx.commercialLabel || tx.label
                          : tx.label;
                      return (
                        <button
                          key={tx.id}
                          type="button"
                          disabled={!allowed || isLoading}
                          onClick={() => setTransactionType(tx.id)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                            active
                              ? 'bg-sky-600 text-white shadow-sm'
                              : !allowed
                              ? 'text-slate-300 cursor-not-allowed'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  {currentData ? (
                    <span className="text-[11px] font-bold text-sky-700">
                      ✓ 누르면 <strong className="text-sky-900">{currentData.region}</strong> 즉시 자동 재분석
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsRecommendOpen(true)}
                      className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2.5 py-1 text-[11px] font-extrabold text-sky-700 hover:bg-sky-100 transition"
                    >
                      <Compass className="h-3 w-3" />
                      이 조건 맞춤 추천받기 →
                    </button>
                  )}
                </div>

                {/* 2행: 6대 부동산 유형 (아파트 / 오피스텔 / 빌라 / 상가 / 단독 / 토지) */}
                <div className="relative">
                  <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pr-6">
                    {PERSONAL_ASSETS.map((asset) => {
                      const active = assetType === asset.id;
                      return (
                        <button
                          key={asset.id}
                          type="button"
                          disabled={isLoading}
                          onClick={() => {
                            setAssetType(asset.id);
                            setPropertyType(asset.mappedPropertyType);
                            if (!asset.allowedTransactions.includes(transactionType)) {
                              setTransactionType(asset.allowedTransactions[0]);
                            }
                            if (currentData) {
                              handleSearch(
                                currentData.region,
                                false,
                                currentData.lotAddress || '',
                                undefined,
                                asset.mappedPropertyType
                              );
                            }
                          }}
                          className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold whitespace-nowrap transition ${
                            active
                              ? 'border-sky-600 bg-sky-600 text-white font-extrabold shadow-sm'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-sky-300'
                          } disabled:opacity-50`}
                        >
                          {asset.emoji} {asset.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-white to-transparent" />
                </div>
              </div>
              )
            ) : userMode === 'pro' ? (
            <div className="rounded-2xl border border-slate-200/80 bg-white px-2.5 py-1.5 sm:px-3.5 sm:py-2.5 shadow-[0_4px_16px_rgba(15,23,42,0.04)] space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="hidden sm:flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-bold text-slate-500 shrink-0">유형</span>
                  <span className="text-[11px] font-semibold truncate text-emerald-700">
                    {getPropertyTypeMeta(propertyType).description}
                  </span>
                </div>
                {currentData ? (
                  <span className="text-[11px] font-bold text-emerald-700">
                    ✓ 누르면 <strong className="text-emerald-950">{currentData.region}</strong> 즉시 자동 재분석
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsRecommendOpen(true)}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700 hover:bg-emerald-100 transition"
                  >
                    <Compass className="h-3 w-3" />
                    이 유형 유망 후보지 추천 →
                  </button>
                )}
              </div>
              <div className="relative">
                <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pr-6">
                  {PROPERTY_TYPES.map((pt) => {
                    const active = propertyType === pt.id;
                    return (
                      <button
                        key={pt.id}
                        type="button"
                        disabled={isLoading}
                        onClick={() => {
                          setPropertyType(pt.id);
                          if (currentData) {
                            handleSearch(
                              currentData.region,
                              false,
                              currentData.lotAddress || '',
                              undefined,
                              pt.id
                            );
                          }
                        }}
                        className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold whitespace-nowrap transition ${
                          active
                            ? 'border-emerald-600 bg-emerald-600 text-white font-extrabold shadow-sm'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                        } disabled:opacity-50`}
                      >
                        {pt.shortLabel}
                      </button>
                    );
                  })}
                </div>
                <div className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-white to-transparent" />
              </div>
            </div>
            ) : null}

        {/* 에러 알림 배너 + 재시도 버튼 */}
        {errorMessage && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-rose-900">실시간 분석 요청 오류</p>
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
                className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-500"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                재시도
              </button>
            )}
          </div>
        )}

        {/* 개인 모드 전용: 동네 분석 후 또는 별도 메뉴(6장/5장) 진입 시에만 6대 탭 노출 (첫 화면 위저드 집중) */}
        {userMode === 'personal' && !isLoading && (Boolean(currentData) || activeChapter !== 1) && (
          <nav
            aria-label="개인용 분석 메뉴 이동"
            className="sticky top-2 z-30 rounded-2xl border border-sky-200/90 bg-white/95 backdrop-blur-md px-1.5 py-2 sm:p-1.5 shadow-[0_6px_24px_rgba(2,132,199,0.08)]"
          >
            <div className="flex flex-nowrap overflow-x-auto no-scrollbar gap-1 sm:grid sm:grid-cols-6 sm:gap-1.5">
              {[
                {
                  id: 1 as const,
                  title: '우리동네',
                  mobileTitle: '우리동네',
                  sub: '점수 · 안전',
                  icon: Gauge,
                  badgeCount: 0,
                },
                {
                  id: 2 as const,
                  title: assetType === 'commercial' || assetType === 'land' ? '입지·상권' : '학군·생활',
                  mobileTitle: assetType === 'commercial' || assetType === 'land' ? '입지·상권' : '학군·생활',
                  sub: assetType === 'commercial' || assetType === 'land' ? '유동 · 규제' : '학교 · 편의',
                  icon: FileText,
                  badgeCount: 0,
                },
                {
                  id: 3 as const,
                  title:
                    assetType === 'officetel' ||
                    assetType === 'commercial' ||
                    assetType === 'house' ||
                    assetType === 'land'
                      ? '수익·대출'
                      : '집값·대출',
                  mobileTitle:
                    assetType === 'officetel' ||
                    assetType === 'commercial' ||
                    assetType === 'house' ||
                    assetType === 'land'
                      ? '수익·대출'
                      : '집값·대출',
                  sub:
                    assetType === 'land'
                      ? '취득세 · 급매'
                      : assetType === 'commercial' || assetType === 'officetel'
                      ? '수익률 · RTI'
                      : '시세 · 한도',
                  icon: Building2,
                  badgeCount: 0,
                },
                {
                  id: 6 as const,
                  title:
                    assetType === 'commercial' && transactionType === 'rent'
                      ? '임대·체크'
                      : transactionType === 'presale'
                      ? assetType === 'apt'
                        ? '청약·분양'
                        : '분양·체크'
                      : transactionType === 'purchase'
                      ? '공매·체크'
                      : '전세·안전',
                  mobileTitle:
                    assetType === 'commercial' && transactionType === 'rent'
                      ? '임대·체크'
                      : transactionType === 'presale'
                      ? assetType === 'apt'
                        ? '청약·분양'
                        : '분양·체크'
                      : transactionType === 'purchase'
                      ? '공매·체크'
                      : '전세·안전',
                  sub:
                    assetType === 'commercial' && transactionType === 'rent'
                      ? '상가법 · 권리금'
                      : transactionType === 'presale'
                      ? assetType === 'apt'
                        ? '가점 · 줍줍'
                        : '분양가 · 계약'
                      : transactionType === 'purchase'
                      ? '공매 · 등기'
                      : '보증 · 깡통',
                  icon: Compass,
                  badgeCount: 0,
                },
                {
                  id: 4 as const,
                  title: '지도·미래',
                  mobileTitle: '지도·미래',
                  sub: '지도 · 3D햇빛',
                  icon: CalendarClock,
                  badgeCount: 0,
                },
                {
                  id: 5 as const,
                  title: '찜한동네',
                  mobileTitle: '찜한동네',
                  sub: '비교 · 메모',
                  icon: Bookmark,
                  badgeCount: pinnedRegions.length,
                },
              ].map((ch) => {
                const Icon = ch.icon;
                const active = activeChapter === ch.id;
                const isTabDisabled = !currentData && ch.id >= 2 && ch.id <= 4;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => handleSelectChapter(ch.id)}
                    className={`relative shrink-0 min-w-[66px] min-h-[44px] sm:min-w-0 flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-0.5 sm:gap-1.5 rounded-xl px-2 py-1.5 sm:px-2 sm:py-2.5 text-center sm:text-left transition ${
                      active
                        ? 'bg-sky-600 text-white shadow-sm'
                        : isTabDisabled
                        ? 'bg-slate-50/60 text-slate-400 opacity-60'
                        : 'bg-slate-50 text-slate-700 hover:bg-sky-50 hover:text-sky-800'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <Icon
                        className={`h-4 w-4 ${
                          active
                            ? 'text-white'
                            : isTabDisabled
                            ? 'text-slate-300'
                            : 'text-sky-600'
                        }`}
                      />
                      {ch.badgeCount > 0 && (
                        <span
                          className={`absolute -top-1.5 -right-2 min-w-[14px] h-[14px] px-1 rounded-full text-[9px] font-extrabold flex items-center justify-center tabular-nums ${
                            active ? 'bg-white text-sky-700' : 'bg-sky-600 text-white'
                          }`}
                        >
                          {ch.badgeCount}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="sm:hidden block text-[10px] font-extrabold whitespace-nowrap">
                        {ch.mobileTitle}
                      </span>
                      <span className="hidden sm:block text-[11px] font-extrabold truncate">
                        {ch.title}
                      </span>
                      <span
                        className={`hidden sm:block text-[9px] truncate ${
                          active ? 'text-sky-100 font-semibold' : 'text-slate-500'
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
        )}

        {/* 공동개발에서 3D·사업성 분석으로 넘어온 경우 상단 1터치 복귀 바 */}
        {cameFromPartner && userMode !== 'partner' && !isLoading && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-2xl border border-indigo-200 bg-indigo-50/90 px-3.5 py-2 shadow-sm">
            <button
              type="button"
              onClick={() => {
                setCameFromPartner(false);
                handleSelectUserMode('partner');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-extrabold text-indigo-800 hover:text-indigo-950 transition"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>공동개발 매물 목록으로 돌아가기</span>
            </button>
            <span className="text-[11px] font-semibold text-indigo-600 hidden sm:inline">
              모바일 뒤로가기 버튼으로도 바로 복귀됩니다
            </span>
          </div>
        )}

        {/* 로딩 중 스켈레톤 / 토지작업·공동개발(partner) / 미검색 첫 화면 / 5~6단계 챕터 본문 */}
        {isLoading ? (
          <DashboardSkeleton stepIndex={loadingStep} />
        ) : userMode === 'partner' ? (
          <PartnerWorkspace
            currentData={currentData}
            onOpenModeSelector={() => setIsModeSelectorOpen(true)}
            onGoToManagement={(targetMode) => {
              setCameFromPartner(false);
              handleSelectUserMode(targetMode);
              setActiveChapter(5);
            }}
            onAnalyzeDealRegion={(region, exactAddress, aiScore) => {
              setCameFromPartner(true);
              handleSelectUserMode('pro');
              setActiveChapter(4);
              setChapter4Tab('massing');
              handleSearch(
                region,
                false,
                exactAddress,
                typeof aiScore === 'number'
                  ? {
                      currentScore: aiScore,
                      targetScore: Math.min(95, aiScore + 4),
                      catalyst: '공동개발 등록 부지 정밀 검증',
                    }
                  : undefined,
                undefined,
                false,
                true
              );
            }}
          />
        ) : !currentData && activeChapter !== 5 && activeChapter !== 6 ? (
          userMode === 'personal' ? (
            <PersonalWizardHero
              assetType={assetType}
              transactionType={transactionType}
              annualIncomeManwon={annualIncomeManwon}
              cashManwon={cashManwon}
              onSelectAssetType={(id) => {
                setAssetType(id);
                setPropertyType(getPersonalAssetMeta(id).mappedPropertyType);
              }}
              onSelectTransactionType={(tx) => setTransactionType(tx)}
              onChangeIncome={setAnnualIncomeManwon}
              onChangeCash={setCashManwon}
              onOpenRecommend={() => setIsRecommendOpen(true)}
              onOpenSpecialTab={() => handleSelectChapter(6)}
              onQuickSearch={(region) => {
                const mapped = getPersonalAssetMeta(assetType).mappedPropertyType;
                setPropertyType(mapped);
                handleSearch(region, false, '', undefined, mapped);
              }}
              onFocusSearchBar={() => {
                if (typeof window !== 'undefined') {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                  const input = document.querySelector<HTMLInputElement>(
                    'input[placeholder*="동네 이름"]'
                  );
                  input?.focus();
                }
              }}
            />
          ) : (
            <section className="rounded-3xl border border-slate-200/80 bg-white p-6 sm:p-8 shadow-[0_6px_24px_rgba(15,23,42,0.06)] text-center space-y-4">
            <div className="mx-auto h-20 w-20 overflow-hidden rounded-2xl border border-emerald-100 shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/assets/hero-building-3d.jpg"
                alt="랜드 인사이트 3D 일러스트"
                className="h-full w-full object-cover"
              />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                어느 지역의 사업성이 궁금하신가요?
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-md mx-auto break-keep">
                위 검색창에 시·군·구 또는 동·읍·면 이름을 입력하시면 실거래가·공시지가·경매·10년 미래 전망까지 즉시 분석해 드립니다.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setIsRecommendOpen(true)}
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-5 py-2.5 text-sm font-extrabold text-white shadow-sm transition active:scale-[0.99]"
              >
                <Compass className="h-4 w-4" />
                <span>유망 개발 후보지 5곳 추천받기</span>
              </button>
              {pinnedRegions.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleSelectChapter(5)}
                  className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-5 py-2.5 text-sm font-bold text-slate-700 transition"
                >
                  <Bookmark className="h-4 w-4 text-emerald-600" />
                  <span>저장된 관심지역 ({pinnedRegions.length}곳)</span>
                </button>
              )}
            </div>
          </section>
          )
        ) : (
          <>
            {/* 기업용 5개 챕터 리포트 탭 (개인 모드는 상단 6개 탭 바를 공통 사용) */}
            {userMode !== 'personal' && (
            <nav
              aria-label="분석 결과 챕터 이동"
              className="sticky top-2 z-30 rounded-2xl border border-slate-200/90 bg-white/95 backdrop-blur-md p-1 sm:p-1.5 shadow-[0_6px_24px_rgba(15,23,42,0.06)]"
            >
              <div className="grid grid-cols-5 gap-1 sm:gap-1.5">
                {[
                      {
                        id: 1 as const,
                        title: '요약 점수',
                        mobileTitle: '요약',
                        sub: '종합 · 4대 영역',
                        icon: Gauge,
                        badgeCount: 0,
                      },
                      {
                        id: 2 as const,
                        title: '상세 근거',
                        mobileTitle: '근거',
                        sub: '실거래 · 공고 · 전략',
                        icon: FileText,
                        badgeCount: 0,
                      },
                      {
                        id: 3 as const,
                        title: '20년 전망',
                        mobileTitle: '전망',
                        sub: '과거10년 · 미래10년',
                        icon: CalendarClock,
                        badgeCount: 0,
                      },
                      {
                        id: 4 as const,
                        title: '지도 · 예상수익',
                        mobileTitle: '지도·수익',
                        sub: '위성지도 · 건축 · 수익',
                        icon: Building2,
                        badgeCount: 0,
                      },
                      {
                        id: 5 as const,
                        title: '관심지역',
                        mobileTitle: '관심',
                        sub: '저장 · 메모 · 보고서',
                        icon: Bookmark,
                        badgeCount: pinnedRegions.length,
                      },
                    ].map((ch) => {
                  const Icon = ch.icon;
                  const active = activeChapter === ch.id;
                  const isTabDisabled = !currentData && ch.id >= 2 && ch.id <= 4;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => handleSelectChapter(ch.id)}
                      className={`relative flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-2 rounded-xl px-1 py-2 sm:px-2.5 sm:py-2.5 text-center sm:text-left transition ${
                        active
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : isTabDisabled
                          ? 'bg-slate-50/60 text-slate-400 opacity-60'
                          : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <div className="relative shrink-0">
                        <Icon
                          className={`h-4 w-4 ${
                            active
                              ? 'text-white'
                              : isTabDisabled
                              ? 'text-slate-300'
                              : 'text-emerald-600'
                          }`}
                        />
                        {ch.badgeCount > 0 && (
                          <span
                            className={`absolute -top-1.5 -right-2 min-w-[14px] h-[14px] px-1 rounded-full text-[9px] font-extrabold flex items-center justify-center tabular-nums ${
                              active ? 'bg-white text-emerald-700' : 'bg-emerald-600 text-white'
                            }`}
                          >
                            {ch.badgeCount}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <span className="sm:hidden block text-[11px] font-extrabold whitespace-nowrap">
                          {ch.mobileTitle}
                        </span>
                        <span className="hidden sm:block text-xs font-extrabold truncate">
                          {ch.title}
                        </span>
                        <span
                          className={`hidden sm:block text-[10px] truncate ${
                            active ? 'text-emerald-100 font-semibold' : 'text-slate-500'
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
            )}

            {/* 1장: 종합 요약 점수 (개인 모드: 전세안전 신호등 + 맞춤 생활·학군 점수판 포함) */}
            {activeChapter === 1 && currentData && (
              <div className="space-y-3">
                <ScoreOverviewCard
                  data={currentData}
                  simulatedTotal={isSimulated ? simulation.totalScore : simulationBase.scores.totalScore}
                  adjustedPriceSupplyScore={simulation.adjustedPriceSupplyScore}
                  weightedBreakdown={simulation.weightedBreakdown}
                  isSimulated={isSimulated}
                  onResetSimulation={handleResetSimulation}
                  userMode={userMode}
                />
                {userMode === 'personal' && (
                  <>
                    <PersonalAssetScorecard
                      data={currentData}
                      assetType={assetType}
                      transactionType={transactionType}
                    />
                    {(assetType === 'apt' ||
                      assetType === 'villa' ||
                      assetType === 'officetel' ||
                      assetType === 'house') && (
                      <PersonalSafetyCard
                        data={currentData}
                        transactionType={transactionType}
                      />
                    )}
                    {assetType === 'apt' && (
                      <PersonalLifestyleCard
                        data={currentData}
                        initialPriority={getPersonalLifestyleMeta(lifestyleId).priorityKey}
                      />
                    )}
                  </>
                )}
              </div>
            )}

            {/* 2장: 상세 분석 (개인: 학군·생활권 중심 / 기업: 공고·실거래·전략) */}
            {activeChapter === 2 && currentData && (
              <DetailTabs data={currentData} userMode={userMode} />
            )}

            {/* 3장: 개인(집값·내 대출 계산 + 가격 시뮬) vs 기업(과거10년·미래10년 전망) */}
            {activeChapter === 3 && currentData && (
              userMode === 'personal' ? (
                <div className="space-y-3">
                  {assetType === 'officetel' ||
                  assetType === 'commercial' ||
                  assetType === 'house' ||
                  assetType === 'land' ? (
                    <PersonalYieldCalculatorCard
                      data={currentData}
                      assetType={assetType}
                      transactionType={transactionType}
                      cashManwon={cashManwon}
                    />
                  ) : (
                    <PersonalBudgetLoanCard
                      data={currentData}
                      assetType={assetType === 'villa' ? 'villa' : 'apt'}
                      transactionType={transactionType}
                      annualIncomeManwon={annualIncomeManwon}
                      cashManwon={cashManwon}
                      onChangeIncome={setAnnualIncomeManwon}
                      onChangeCash={setCashManwon}
                    />
                  )}
                  <InteractiveSimulator
                    data={currentData}
                    userMode={userMode}
                    simulatedTotal={simulation.totalScore}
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
              ) : (
                <div className="space-y-3">
                  <TimelineAndForecast data={currentData} userMode={userMode} />
                  <HistoryTrendChart region={currentData.region} history={currentHistory} />
                </div>
              )
            )}

            {/* 4장: 개인(생활권 위성지도 / 20년 변화·3D 햇빛) vs 기업(위성지적도 / 건축수지 / 시뮬레이터) */}
            {activeChapter === 4 && currentData && (
              userMode === 'personal' ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
                    {[
                      { key: 'map' as const, label: '생활권 위성지도' },
                      { key: 'sim' as const, label: '20년 변화 · 3D 햇빛' },
                    ].map((sub) => (
                      <button
                        key={sub.key}
                        type="button"
                        onClick={() => setChapter4Tab(sub.key)}
                        className={`min-h-[42px] rounded-xl px-2 py-1.5 text-xs sm:text-sm font-bold transition ${
                          (chapter4Tab === 'massing' ? 'map' : chapter4Tab) === sub.key
                            ? 'bg-sky-600 text-white shadow-sm'
                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        {sub.label}
                      </button>
                    ))}
                  </div>

                  {chapter4Tab !== 'sim' ? (
                    <DiscoMapExplorer data={currentData} userMode={userMode} />
                  ) : (
                    <div className="space-y-3">
                      <PersonalSunlightViewer propertyType={currentData.propertyType} />
                      <TimelineAndForecast data={currentData} userMode={userMode} />
                      <HistoryTrendChart region={currentData.region} history={currentHistory} />
                    </div>
                  )}
                </div>
              ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
                  {(
                    [
                      { key: 'map', label: '위성·지적도' },
                      { key: 'massing', label: '건축·예상수익' },
                      { key: 'sim', label: '시뮬레이터' },
                    ] as const
                  ).map((sub) => (
                    <button
                      key={sub.key}
                      type="button"
                      onClick={() => setChapter4Tab(sub.key)}
                      className={`min-h-[42px] rounded-xl px-2 py-1.5 text-xs sm:text-sm font-bold transition ${
                        chapter4Tab === sub.key
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>

                {chapter4Tab === 'map' && (
                  <DiscoMapExplorer
                    data={currentData}
                    onSelectLotForAnalysis={(lotAddr) => {
                      setChapter4Tab('massing');
                      handleSearch(currentData.region, false, lotAddr, undefined, propertyType, false, true);
                    }}
                  />
                )}

                {chapter4Tab === 'massing' &&
                  (currentData.lotAddress && currentData.lotAddress.trim() ? (
                    <MassingPlanner data={currentData} />
                  ) : (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-2.5">
                      <div className="flex items-center gap-2 text-amber-800">
                        <Building2 className="h-4 w-4 shrink-0 text-amber-600" />
                        <h3 className="text-sm font-extrabold">
                          상세 주소(지번)를 입력해야 3D 가설계 · 예상 순이익 · PF 대출 계산이 열립니다
                        </h3>
                      </div>
                      <p className="text-xs text-amber-800/90">
                        아래에 지번을 직접 입력하거나 지도·필지 탭에서 원하는 필지를 터치하면 해당 토지 면적·용도지역을 바탕으로 가설계·사업수지 기능이 즉시 열립니다.
                      </p>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={quickLotInput}
                          onChange={(e) => setQuickLotInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && quickLotInput.trim() && currentData) {
                              e.preventDefault();
                              handleSearch(
                                currentData.region,
                                false,
                                quickLotInput.trim(),
                                undefined,
                                propertyType,
                                false,
                                true
                              );
                            }
                          }}
                          placeholder="예: 칠곡리 285 (또는 쉼표로 여러 지번)"
                          className="flex-1 min-h-[44px] py-2.5 px-3.5 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none"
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
                              propertyType,
                              false,
                              true
                            );
                          }}
                          className="h-[44px] shrink-0 rounded-xl bg-emerald-600 px-4 text-sm font-extrabold text-white hover:bg-emerald-500 disabled:opacity-40"
                        >
                          가설계 열기
                        </button>
                      </div>
                    </div>
                  ))}

                {chapter4Tab === 'sim' && (
                  <InteractiveSimulator
                    data={currentData}
                    simulatedTotal={simulation.totalScore}
                    targetPrice84={targetPrice84}
                    priceGapPercent={simulation.priceGapPercent}
                    weights={weights}
                    projectOptions={projectOptions}
                    onChangeTargetPrice={setTargetPrice84}
                    onChangeWeights={setWeights}
                    onChangeProjectOptions={setProjectOptions}
                    onReset={handleResetSimulation}
                  />
                )}
              </div>
              )
            )}

            {/* 6장: 개인용 독립 '청약·분양 / 매물·체크 / 전세·안전' 탭 */}
            {userMode === 'personal' && activeChapter === 6 && (
              <div className="space-y-4">
                {assetType === 'apt' && transactionType === 'presale' ? (
                  <>
                    <PersonalSubscriptionCard
                      data={currentData}
                      profile={subscriptionProfile}
                      onChangeProfile={setSubscriptionProfile}
                      onOpenRecommendWithSubscription={(summaryText) => {
                        setSubscriptionFocusHint(summaryText);
                        setIsRecommendOpen(true);
                      }}
                    />
                    <PersonalPresaleRadarCard
                      currentRegion={currentData?.region}
                      profile={subscriptionProfile}
                      annualIncomeManwon={annualIncomeManwon}
                      cashManwon={cashManwon}
                      onSelectRegionForAnalysis={(region) => {
                        const mapped = getPersonalAssetMeta(assetType).mappedPropertyType;
                        setPropertyType(mapped);
                        handleSearch(region, false, '', undefined, mapped);
                      }}
                    />
                  </>
                ) : (
                  <PersonalDealChecklistCard
                    data={currentData}
                    assetType={assetType}
                    transactionType={transactionType}
                    onSelectQuickRegion={(region) => {
                      const mapped = getPersonalAssetMeta(assetType).mappedPropertyType;
                      setPropertyType(mapped);
                      handleSearch(region, false, '', undefined, mapped);
                    }}
                  />
                )}
              </div>
            )}

            {/* 5장: 내 관심 지역 관리 · 현장 메모 · 실무 관리 도구 */}
            {activeChapter === 5 && (
              <MyManagementTab
                currentData={syncedCurrentData}
                pinnedRegions={pinnedRegions}
                analysisCacheMap={analysisCacheMap}
                dailySnapshotsMap={dailySnapshotsMap}
                onTogglePin={handleTogglePin}
                onSelectRegion={(region) => {
                  const targetLot =
                    currentData?.region === region
                      ? currentData.lotAddress || ''
                      : analysisCacheMap[region]?.lotAddress || '';
                  handleSearch(region, false, targetLot);
                  handleSelectChapter(1);
                }}
                onRecordTodaySnapshot={handleRecordTodaySnapshot}
                onGoToPartnerMode={() => handleSelectUserMode('partner')}
                userMode={userMode}
                onOpenReport={() => setIsReportOpen(true)}
                onOpenRecommend={() => setIsRecommendOpen(true)}
              />
            )}

            {/* 하단 맥락형 책장 넘기기 (데스크톱: 이전/다음, 모바일: 5장에서 PDF 저장 버튼 표시) */}
            {currentData && (
              <div className="grid grid-cols-3 gap-2 sm:gap-3 pt-1">
                <button
                  type="button"
                  disabled={activeChapter === 1}
                  onClick={() => {
                    if (userMode === 'personal') {
                      const order = [1, 2, 3, 6, 4, 5] as const;
                      const idx = order.indexOf(activeChapter as (typeof order)[number]);
                      handleSelectChapter(idx > 0 ? order[idx - 1] : 1);
                      return;
                    }
                    handleSelectChapter(Math.max(1, activeChapter - 1) as 1 | 2 | 3 | 4 | 5);
                  }}
                  className="min-h-[48px] flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-extrabold text-slate-700 hover:border-slate-300 shadow-sm disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                  이전 장
                </button>

                {activeChapter !== 5 ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (userMode === 'personal') {
                        const order = [1, 2, 3, 6, 4, 5] as const;
                        const idx = order.indexOf(activeChapter as (typeof order)[number]);
                        handleSelectChapter(
                          idx >= 0 && idx < order.length - 1 ? order[idx + 1] : 5
                        );
                        return;
                      }
                      handleSelectChapter(Math.min(5, activeChapter + 1) as 1 | 2 | 3 | 4 | 5);
                    }}
                    className={`col-span-2 min-h-[48px] flex items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-extrabold text-white shadow-sm ${
                      userMode === 'personal'
                        ? 'bg-sky-600 hover:bg-sky-500'
                        : 'bg-emerald-600 hover:bg-emerald-500'
                    }`}
                  >
                    <span>
                      {userMode === 'personal'
                        ? activeChapter === 1
                          ? `다음 · ${simulation.totalScore}점 학군·생활 근거 보기`
                          : activeChapter === 2
                          ? '다음 · 집값·대출 한도 계산하기'
                          : activeChapter === 3
                          ? '다음 · 청약·공매·안전 체크 보기'
                          : activeChapter === 6
                          ? '다음 · 지도·미래·3D 햇빛 보기'
                          : '다음 · 찜한동네·비교 보기'
                        : activeChapter === 1
                        ? `2장 · ${simulation.totalScore}점 상세 근거 보기`
                        : activeChapter === 2
                        ? '3장 · 5년·10년 전망 보기'
                        : activeChapter === 3
                        ? '4장 · 지도·가설계·사업수지 보기'
                        : '5장 · 내 관심 지역 관리 보기'}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isDownloadingPdf}
                    onClick={handleDownloadReportPdf}
                    className="col-span-2 min-h-[48px] flex items-center justify-center gap-2 rounded-2xl bg-amber-500 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-amber-400 shadow-sm disabled:opacity-60"
                  >
                    {isDownloadingPdf ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4 shrink-0" />
                    )}
                    <span>{isDownloadingPdf ? 'PDF 생성 중...' : 'PDF 보고서 저장'}</span>
                  </button>
                )}
              </div>
            )}

            {/* 개인용 분석 결과 진입 시 모바일 하단 고정 엄지존 4버튼 바 */}
            {currentData && userMode === 'personal' && (
              <div className="sm:hidden fixed bottom-0 inset-x-0 z-40 border-t border-sky-200 bg-white/95 backdrop-blur-md px-3 py-2 shadow-[0_-4px_20px_rgba(15,23,42,0.08)]">
                <div className="grid grid-cols-4 gap-1.5 max-w-md mx-auto">
                  <button
                    type="button"
                    disabled={activeChapter === 1}
                    onClick={() => {
                      const order = [1, 2, 3, 6, 4, 5] as const;
                      const idx = order.indexOf(activeChapter as (typeof order)[number]);
                      handleSelectChapter(idx > 0 ? order[idx - 1] : 1);
                    }}
                    className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 text-[11px] font-extrabold text-slate-700 disabled:opacity-35"
                  >
                    ← 이전
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectChapter(5)}
                    className="min-h-[42px] rounded-xl border border-sky-200 bg-sky-50 text-[11px] font-extrabold text-sky-800"
                  >
                    찜·비교
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsRecommendOpen(true)}
                    className="min-h-[42px] rounded-xl border border-indigo-200 bg-indigo-50 text-[11px] font-extrabold text-indigo-700"
                  >
                    맞춤추천
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const order = [1, 2, 3, 6, 4, 5] as const;
                      const idx = order.indexOf(activeChapter as (typeof order)[number]);
                      handleSelectChapter(
                        idx >= 0 && idx < order.length - 1 ? order[idx + 1] : 5
                      );
                    }}
                    className="min-h-[42px] rounded-xl bg-sky-600 text-[11px] font-extrabold text-white"
                  >
                    다음 장 →
                  </button>
                </div>
              </div>
            )}

            {currentData && activeChapter === 5 && (
              <div className="sm:hidden pt-1">
                <button
                  type="button"
                  disabled={isDownloadingPdf}
                  onClick={handleDownloadReportPdf}
                  className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-2xl bg-amber-500 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-amber-400 shadow-sm disabled:opacity-60"
                >
                  {isDownloadingPdf ? (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4 shrink-0" />
                  )}
                  <span>{isDownloadingPdf ? 'PDF 생성 중...' : 'PDF 보고서 저장'}</span>
                </button>
              </div>
            )}

            {/* 검색 그라운딩 출처 푸터 (기본 접힘 아코디언) */}
            {currentData?.sources && currentData.sources.length > 0 && (
              <footer className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden shadow-sm">
                <button
                  type="button"
                  onClick={() => setIsSourcesOpen((v) => !v)}
                  className="w-full flex items-center justify-between px-4 py-3 text-left text-xs font-bold text-slate-600"
                >
                  <span>데이터 출처 및 참고 링크 ({currentData.sources.length}건)</span>
                  {isSourcesOpen ? (
                    <ChevronUp className="h-4 w-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-400" />
                  )}
                </button>
                {isSourcesOpen && (
                  <div className="px-4 pb-3.5 pt-2 border-t border-slate-100 flex flex-wrap gap-1.5 animate-fadeIn">
                    {currentData.sources.map((src, idx) => (
                      <a
                        key={idx}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-600 hover:border-emerald-300 hover:text-emerald-700"
                      >
                        <span className="truncate max-w-[180px]">{src.title}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    ))}
                  </div>
                )}
              </footer>
            )}
          </>
        )}
      </div>

      {/* 실거래·청약 검증 모델 & 점수 기준 모달 */}
      <ReliabilityModal
        isOpen={isReliabilityOpen}
        onClose={() => setIsReliabilityOpen(false)}
      />

      {/* 즐겨찾기 일일 누적 & 월간/분기/반기/년간 보고서 모달 */}
      <MonitoringReportModal
        isOpen={isReportOpen}
        onClose={() => setIsReportOpen(false)}
        pinnedRegions={pinnedRegions}
        currentRegion={(syncedCurrentData ?? ANSEONG_WONGOK_SAMPLE).region}
        currentAnalysis={syncedCurrentData ?? ANSEONG_WONGOK_SAMPLE}
        analysisCacheMap={analysisCacheMap}
        dailySnapshotsMap={dailySnapshotsMap}
        onRecordTodaySnapshot={handleRecordTodaySnapshot}
        onRemovePin={handleTogglePin}
      />

      {/* 추천 모달: 개인용(살기 좋은 동네 TOP 5) vs 기업용(유망 개발 후보지 5곳) */}
      {userMode === 'personal' ? (
        <PersonalRecommendModal
          isOpen={isRecommendOpen}
          assetType={assetType}
          transactionType={transactionType}
          subscriptionFocusHint={subscriptionFocusHint}
          budgetManwon={cashManwon + Math.round(annualIncomeManwon * 5.2)}
          onSelectAssetType={(id) => {
            setAssetType(id);
            setPropertyType(getPersonalAssetMeta(id).mappedPropertyType);
          }}
          onSelectTransactionType={(tx) => setTransactionType(tx)}
          onClose={() => {
            setIsRecommendOpen(false);
            setSubscriptionFocusHint(null);
          }}
          onSelectRegion={(region, futureOverride, selectedType, representativeLot) => {
            if (selectedType) setPropertyType(selectedType);
            handleSearch(
              region,
              false,
              representativeLot || '',
              futureOverride,
              selectedType,
              false
            );
          }}
        />
      ) : (
        <RecommendSitesModal
          isOpen={isRecommendOpen}
          userMode={userMode}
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
      )}

      {/* 음성 동영상 사용법 가이드 모달 */}
      <VideoGuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
        userMode={userMode === 'personal' ? 'personal' : 'pro'}
      />

      {/* API 키 유효기간 · 1개월 전 사전 알림 관리 모달 */}
      <ApiKeyExpiryModal
        isOpen={isApiKeysOpen}
        onClose={() => setIsApiKeysOpen(false)}
        summary={apiKeySummary}
        onUpdated={(next) => setApiKeySummary(next)}
      />

      {/* 사용키 인증 후 메인 화면 진입 시 1~5번 로테이션 광고 영상 재생 */}
      <PromoSplashModal onFinish={handlePromoFinish} />

      {/* 광고 종료 후 최초 진입 또는 상단 스위치 클릭 시 개인용 / 기업·개발자용 모드 선택 */}
      <ModeSelectorModal
        isOpen={isModeSelectorOpen}
        currentMode={userMode}
        onSelectMode={handleSelectUserMode}
        onClose={hasPickedUserMode ? () => setIsModeSelectorOpen(false) : undefined}
      />

      {navNotice && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[1500] w-[calc(100%-2rem)] max-w-md rounded-2xl border border-amber-300 bg-amber-50/95 px-4 py-3 text-xs font-bold text-amber-950 shadow-xl backdrop-blur-md text-center print:hidden">
          {navNotice}
        </div>
      )}
    </main>
  );
}
