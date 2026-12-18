/**
 * 개인용·기업용 관리 탭 및 공동개발 모드 공통 회원 가입·자격 인증 상태 관리 유틸리티
 * - 가입(비인증 가능) → 자격 인증(공인중개사 / 개발사 / 대지주) 단계를 지원합니다.
 */

export type MemberVerificationType = 'none' | 'agent' | 'developer' | 'landowner';

export interface MemberAccount {
  /** 회원 가입 여부 */
  registered: boolean;
  /** 성명 또는 법인명 */
  nameOrCompany: string;
  /** 연락처 또는 이메일 */
  contact: string;
  /** 자격 인증 유형 */
  verificationType: MemberVerificationType;
  /** 증빙 번호 (중개등록번호 / 사업자번호 / 등기부고유번호) */
  credentialDocNo?: string;
  /** 데모·체험용 계정 여부 (true 시 실전 딜 등록/열람 차단) */
  isDemo?: boolean;
  /** 가입 시각 */
  registeredAt: string;
  /** 인증 완료 시각 */
  verifiedAt?: string;
}

const MEMBER_STORAGE_KEY = 'land_insight_member_account_v1';

/**
 * 현재 저장된 회원 가입·인증 정보를 불러옵니다.
 */
export function loadMemberAccount(): MemberAccount | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(MEMBER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MemberAccount;
    if (parsed && parsed.registered) return parsed;
    return null;
  } catch {
    return null;
  }
}

/**
 * 회원 가입·인증 정보를 저장합니다.
 */
export function saveMemberAccount(account: MemberAccount): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(MEMBER_STORAGE_KEY, JSON.stringify(account));
  } catch {
    // 스토리지 접근 오류 무시
  }
}

/**
 * 실전 회원 자격 증빙 번호 형식 정규식 검증
 */
export function validateCredentialDocNo(
  type: MemberVerificationType,
  docNo: string
): { valid: boolean; message?: string } {
  const cleaned = docNo.trim();
  if (type === 'none') return { valid: true };
  if (!cleaned) {
    return { valid: false, message: '자격 인증 번호를 입력해 주세요.' };
  }
  if (type === 'developer') {
    if (!/^\d{3}-?\d{2}-?\d{5}$/.test(cleaned)) {
      return { valid: false, message: '사업자등록번호 10자리(예: 123-45-67890) 형식으로 입력해 주세요.' };
    }
  } else if (type === 'agent') {
    if (!/^[가-힣0-9-]{6,25}$/.test(cleaned) || !/\d{4,}/.test(cleaned)) {
      return { valid: false, message: '중개사무소 개설등록번호(숫자 포함 6자 이상)를 정확히 입력해 주세요.' };
    }
  } else if (type === 'landowner') {
    if (!/^\d{4}-\d{4}-\d{6}$|^\d{10,14}$/.test(cleaned.replace(/\s+/g, ''))) {
      return { valid: false, message: '부동산 등기부 고유번호 14자리(예: 1101-2026-012345) 형식으로 입력해 주세요.' };
    }
  }
  return { valid: true };
}

/**
 * 로그아웃/초기화 (테스트용)
 */
export function clearMemberAccount(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(MEMBER_STORAGE_KEY);
  } catch {
    // 무시
  }
}

/**
 * 자격 인증 유형에 따른 공식 배지 라벨과 스타일을 반환합니다.
 */
export function getMemberBadgeInfo(verificationType: MemberVerificationType): {
  label: string;
  isVerified: boolean;
  badgeClass: string;
} {
  switch (verificationType) {
    case 'agent':
      return {
        label: '✓ 인증 공인중개사',
        isVerified: true,
        badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      };
    case 'developer':
      return {
        label: '✓ 인증 개발사',
        isVerified: true,
        badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-300',
      };
    case 'landowner':
      return {
        label: '✓ 인증 대지주',
        isVerified: true,
        badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
      };
    default:
      return {
        label: '비인증 회원',
        isVerified: false,
        badgeClass: 'bg-slate-100 text-slate-600 border-slate-300',
      };
  }
}
