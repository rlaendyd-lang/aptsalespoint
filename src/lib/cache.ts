import fs from 'fs';
import path from 'path';
import { HistoryPoint, RegionAnalysisResult } from '@/types/analysis';

/** 24시간 캐시 유효기간 (밀리초) */
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

/** Vercel 서버리스 및 로컬 환경 모두 쓰기 가능한 /tmp 경로 사용 */
const CACHE_FILE_PATH = path.join('/tmp', 'ai-real-estate-scoring-cache.json');

interface CacheEntry {
  data: RegionAnalysisResult;
  cachedAt: number;
}

interface CacheStore {
  regions: Record<string, CacheEntry>;
  history: Record<string, HistoryPoint[]>;
}

/** 인메모리 폴백 캐시 */
let memoryStore: CacheStore = {
  regions: {},
  history: {},
};

/** 지역명 정규화 (공백 정리) */
export function normalizeRegionKey(region: string): string {
  return region.trim().replace(/\s+/g, ' ');
}

function readStore(): CacheStore {
  try {
    if (fs.existsSync(CACHE_FILE_PATH)) {
      const raw = fs.readFileSync(CACHE_FILE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as CacheStore;
      if (parsed && typeof parsed === 'object') {
        memoryStore = {
          regions: parsed.regions || {},
          history: parsed.history || {},
        };
      }
    }
  } catch {
    // 파일 읽기 실패 시 인메모리 캐시 유지
  }
  return memoryStore;
}

function writeStore(store: CacheStore): void {
  memoryStore = store;
  try {
    fs.writeFileSync(CACHE_FILE_PATH, JSON.stringify(store), 'utf-8');
  } catch {
    // 쓰기 실패 시에도 인메모리 캐시는 동작
  }
}

/** 24시간 이내 유효한 캐시 조회 */
export function getCachedRegionAnalysis(region: string): RegionAnalysisResult | null {
  const key = normalizeRegionKey(region);
  const store = readStore();
  const entry = store.regions[key];
  if (!entry) return null;

  const isExpired = Date.now() - entry.cachedAt > CACHE_TTL_MS;
  if (isExpired) {
    return null;
  }

  return {
    ...entry.data,
    isCached: true,
  };
}

/** 분석 결과 캐싱 및 시계열 히스토리 누적 저장 */
export function setCachedRegionAnalysis(region: string, data: RegionAnalysisResult): HistoryPoint[] {
  const key = normalizeRegionKey(region);
  const store = readStore();

  store.regions[key] = {
    data: { ...data, isCached: false },
    cachedAt: Date.now(),
  };

  const now = new Date();
  const dateLabel = `${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const newPoint: HistoryPoint = {
    date: dateLabel,
    timestamp: Date.now(),
    totalScore: data.scores.totalScore,
    locationInfra: data.scores.locationInfra.score,
    priceSupply: data.scores.priceSupply.score,
    policyDev: data.scores.policyDev.score,
    sentimentMomentum: data.scores.sentimentMomentum.score,
  };

  const existingHistory = store.history[key] || [];
  const updatedHistory = [...existingHistory, newPoint].slice(-20); // 최근 20개 포인트 유지
  store.history[key] = updatedHistory;

  writeStore(store);
  return updatedHistory;
}

/** 특정 지역의 시계열 히스토리 조회 */
export function getRegionHistory(region: string): HistoryPoint[] {
  const key = normalizeRegionKey(region);
  const store = readStore();
  return store.history[key] || [];
}
