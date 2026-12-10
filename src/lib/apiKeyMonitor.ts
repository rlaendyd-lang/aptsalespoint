import { promises as fs } from 'fs';
import { getSystemConfigFromDb, saveSystemConfigToDb } from '@/lib/supabaseStore';

export type ApiKeyId = 'data_go_kr' | 'vworld' | 'kosis' | 'gemini';

export type ApiKeyHealthStatus =
  | 'missing'
  | 'expired'
  | 'expiring_soon' // 만료 30일(1달) 이내 사전 경고
  | 'caution' // 만료 60일 이내 주의
  | 'ok';

export interface ApiKeyStatusItem {
  id: ApiKeyId;
  name: string;
  provider: string;
  envVarName: string;
  usageScope: string;
  configured: boolean;
  expiresAt: string | null; // YYYY-MM-DD 또는 null(영구)
  daysRemaining: number | null;
  status: ApiKeyHealthStatus;
  reissueUrl: string;
  reissueGuide: string;
  defaultValidityLabel: string;
}

export interface ApiKeyMonitorSummary {
  items: ApiKeyStatusItem[];
  alertCount: number; // missing + expired + expiring_soon 개수
  expiringSoonItems: ApiKeyStatusItem[];
  expiredOrMissingItems: ApiKeyStatusItem[];
  checkedAt: string;
}

interface ApiKeyDefinition {
  id: ApiKeyId;
  name: string;
  provider: string;
  envVarName: string;
  expiresEnvVarName: string;
  usageScope: string;
  defaultExpiresAt: string | null;
  defaultValidityLabel: string;
  reissueUrl: string;
  reissueGuide: string;
}

const SYSTEM_CONFIG_ID = 'api_key_expiry_schedules';
const TMP_FALLBACK_PATH = '/tmp/aptsalespoint_api_key_expiry.json';

// 현재 서비스에서 사용하는 외부 API 키 정의
const API_KEY_DEFINITIONS: ApiKeyDefinition[] = [
  {
    id: 'data_go_kr',
    name: '공공데이터포털 통합 인증키',
    provider: '공공데이터포털 (data.go.kr)',
    envVarName: 'DATA_GO_KR_API_KEY',
    expiresEnvVarName: 'DATA_GO_KR_API_EXPIRES_AT',
    usageScope: '실거래가 · 건축HUB 인허가 · 행안부 인구 · 산단공 공장등록',
    defaultExpiresAt: '2028-12-09',
    defaultValidityLabel: '통상 2년 (연장 신청 가능)',
    reissueUrl: 'https://www.data.go.kr/iim/api/selectAcountList.do',
    reissueGuide: '로그인 → 마이페이지 → 오픈API → 개발계정에서 활용기간 연장 또는 재발급',
  },
  {
    id: 'vworld',
    name: '국토부 브이월드(VWorld) 인증키',
    provider: '국토교통부 브이월드',
    envVarName: 'VWORLD_API_KEY',
    expiresEnvVarName: 'VWORLD_API_EXPIRES_AT',
    usageScope: '연속지적도 · 필지 경계 · 토지이용계획 · 개별공시지가',
    defaultExpiresAt: '2027-06-09',
    defaultValidityLabel: '통상 6개월~1년 (연장 가능)',
    reissueUrl: 'https://www.vworld.kr/dev/v4dv_apikey_s001.do',
    reissueGuide: '로그인 → 오픈API → 인증키 관리에서 만료일 확인 및 연장·재발급',
  },
  {
    id: 'kosis',
    name: '국가통계포털(KOSIS) 인증키',
    provider: '통계청 KOSIS 공유서비스',
    envVarName: 'KOSIS_API_KEY',
    expiresEnvVarName: 'KOSIS_API_EXPIRES_AT',
    usageScope: '전국 시군구 미분양 주택 현황 · 가구/인구 통계',
    defaultExpiresAt: '2027-12-10',
    defaultValidityLabel: '통상 1년~2년 (마이페이지 확인)',
    reissueUrl: 'https://kosis.kr/openapi/index/index.jsp',
    reissueGuide: 'KOSIS 공유서비스 로그인 → 마이페이지 → 인증키 관리에서 만료일 연장',
  },
  {
    id: 'gemini',
    name: 'Google Gemini AI API 키',
    provider: 'Google AI Studio',
    envVarName: 'GEMINI_API_KEY',
    expiresEnvVarName: 'GEMINI_API_EXPIRES_AT',
    usageScope: '입지 정성 분석 · 10년 미래가치 추론 · 정책·뉴스 해석',
    defaultExpiresAt: null,
    defaultValidityLabel: '기본 영구 (직접 교체일 지정 가능)',
    reissueUrl: 'https://aistudio.google.com/apikey',
    reissueGuide: 'Google AI Studio → API keys에서 키 상태 확인 및 새 키 발급',
  },
];

type StoredExpiryMap = Partial<Record<ApiKeyId, string | null>>;

/** KST(UTC+9) 기준 오늘 날짜의 자정 UTC 타임스탬프를 구합니다. */
function getKstTodayMs(): number {
  const now = new Date();
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const yyyy = kst.getUTCFullYear();
  const mm = kst.getUTCMonth();
  const dd = kst.getUTCDate();
  return Date.UTC(yyyy, mm, dd);
}

/** YYYY-MM-DD 형식 문자열과 KST 오늘 날짜 사이의 남은 일수를 계산합니다. */
function calculateDaysRemaining(expiresAt: string | null): number | null {
  if (!expiresAt) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(expiresAt.trim());
  if (!match) return null;
  const targetMs = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const todayMs = getKstTodayMs();
  return Math.ceil((targetMs - todayMs) / (24 * 60 * 60 * 1000));
}

/** 환경변수 키가 실제로 설정되어 있는지 확인합니다. */
function isEnvKeyConfigured(envVarName: string): boolean {
  const val = process.env[envVarName]?.trim();
  if (!val) return false;
  if (val.includes('your_') || val.includes('placeholder')) return false;
  return val.length >= 8;
}

/** 저장된 API 키 만료일 오버라이드 맵을 불러옵니다. */
async function loadStoredExpiryMap(): Promise<StoredExpiryMap> {
  const fromDb = await getSystemConfigFromDb<StoredExpiryMap>(SYSTEM_CONFIG_ID);
  if (fromDb && typeof fromDb === 'object') {
    return fromDb;
  }
  try {
    const raw = await fs.readFile(TMP_FALLBACK_PATH, 'utf8');
    const parsed = JSON.parse(raw) as StoredExpiryMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/** 특정 API 키의 만료일을 저장합니다. (YYYY-MM-DD 또는 null=영구) */
export async function updateApiKeyExpiry(
  keyId: ApiKeyId,
  expiresAt: string | null
): Promise<ApiKeyMonitorSummary> {
  if (expiresAt !== null && !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) {
    throw new Error('만료일은 YYYY-MM-DD 형식이어야 합니다.');
  }

  const current = await loadStoredExpiryMap();
  const next: StoredExpiryMap = {
    ...current,
    [keyId]: expiresAt,
  };

  await saveSystemConfigToDb(SYSTEM_CONFIG_ID, next);
  try {
    await fs.writeFile(TMP_FALLBACK_PATH, JSON.stringify(next, null, 2), 'utf8');
  } catch {
    // 읽기 전용 환경에서는 DB 저장만 사용
  }

  return getApiKeyMonitorSummary();
}

/** 모든 외부 API 키의 현재 상태 및 1개월 전 사전 알림 요약을 계산합니다. */
export async function getApiKeyMonitorSummary(): Promise<ApiKeyMonitorSummary> {
  const storedMap = await loadStoredExpiryMap();

  const items: ApiKeyStatusItem[] = API_KEY_DEFINITIONS.map((def) => {
    const configured = isEnvKeyConfigured(def.envVarName);

    // 우선순위: 1) DB/사용자 저장 만료일 -> 2) 환경변수 만료일 -> 3) 기본 만료일
    let expiresAt: string | null = def.defaultExpiresAt;
    const envExpires = process.env[def.expiresEnvVarName]?.trim();
    if (envExpires && /^\d{4}-\d{2}-\d{2}$/.test(envExpires)) {
      expiresAt = envExpires;
    }
    if (Object.prototype.hasOwnProperty.call(storedMap, def.id)) {
      expiresAt = storedMap[def.id] ?? null;
    }

    const daysRemaining = calculateDaysRemaining(expiresAt);

    let status: ApiKeyHealthStatus = 'ok';
    if (!configured) {
      status = 'missing';
    } else if (daysRemaining !== null) {
      if (daysRemaining <= 0) {
        status = 'expired';
      } else if (daysRemaining <= 30) {
        status = 'expiring_soon';
      } else if (daysRemaining <= 60) {
        status = 'caution';
      }
    }

    return {
      id: def.id,
      name: def.name,
      provider: def.provider,
      envVarName: def.envVarName,
      usageScope: def.usageScope,
      configured,
      expiresAt,
      daysRemaining,
      status,
      reissueUrl: def.reissueUrl,
      reissueGuide: def.reissueGuide,
      defaultValidityLabel: def.defaultValidityLabel,
    };
  });

  const expiringSoonItems = items.filter((item) => item.status === 'expiring_soon');
  const expiredOrMissingItems = items.filter(
    (item) => item.status === 'expired' || item.status === 'missing'
  );

  return {
    items,
    alertCount: expiringSoonItems.length + expiredOrMissingItems.length,
    expiringSoonItems,
    expiredOrMissingItems,
    checkedAt: new Date().toISOString(),
  };
}
