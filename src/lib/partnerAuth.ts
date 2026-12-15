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
