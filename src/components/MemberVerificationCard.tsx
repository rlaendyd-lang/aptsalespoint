'use client';

import { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Building2,
  CheckCircle2,
  Handshake,
  Home,
  LogOut,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import {
  type MemberAccount,
  type MemberVerificationType,
  clearMemberAccount,
  getMemberBadgeInfo,
  loadMemberAccount,
  saveMemberAccount,
  validateCredentialDocNo,
} from '@/lib/partnerAuth';

interface MemberVerificationCardProps {
  /** 공동개발 모드로 바로 이동 버튼 클릭 시 콜백 (선택) */
  onGoToPartnerMode?: () => void;
  /** 가입/인증 상태 변경 시 즉시 상위 컴포넌트에 알림 */
  onAccountChanged?: (account: MemberAccount | null) => void;
}

/**
 * 개인용·기업용 관리 탭 상단에 노출되는 회원 가입 및 자격 인증(공인중개사/개발사/대지주) 카드
 * - 가입만 해도 비인증 회원으로 공동개발 이용 가능
 * - 자격 증빙 입력 시 [인증 공인중개사 / 인증 개발사 / 인증 대지주] 배지 부여
 */
export default function MemberVerificationCard({
  onGoToPartnerMode,
  onAccountChanged,
}: MemberVerificationCardProps) {
  const [account, setAccount] = useState<MemberAccount | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [contactInput, setContactInput] = useState('');
  const [selectedType, setSelectedType] = useState<Exclude<MemberVerificationType, 'none'>>('agent');
  const [docNoInput, setDocNoInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setAccount(loadMemberAccount());
  }, []);

  const handleRegister = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (nameInput.trim().length < 2 || contactInput.trim().length < 4) {
      setErrorMsg('성명(또는 법인명)과 연락처(또는 이메일)를 정확히 입력해 주세요.');
      return;
    }
    const next: MemberAccount = {
      registered: true,
      nameOrCompany: nameInput.trim(),
      contact: contactInput.trim(),
      verificationType: 'none',
      registeredAt: new Date().toISOString(),
    };
    saveMemberAccount(next);
    setAccount(next);
    onAccountChanged?.(next);
    setSuccessMsg('회원 가입이 완료되었습니다! 비인증 회원으로도 공동개발 이용이 가능하며, 아래에서 자격 인증을 받으실 수 있습니다.');
  };

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) return;
    setErrorMsg(null);
    const check = validateCredentialDocNo(selectedType, docNoInput);
    if (!check.valid) {
      setErrorMsg(
        check.message ||
          '자격·소유권 증빙 번호(등록번호/사업자번호/등기부 고유번호)를 정확히 입력해 주세요.'
      );
      return;
    }
    const updated: MemberAccount = {
      ...account,
      isDemo: false,
      verificationType: selectedType,
      credentialDocNo: docNoInput.trim(),
      verifiedAt: new Date().toISOString(),
    };
    saveMemberAccount(updated);
    setAccount(updated);
    onAccountChanged?.(updated);
    setDocNoInput('');
    const badge = getMemberBadgeInfo(selectedType);
    setSuccessMsg(`자격 인증이 완료되어 [${badge.label}] 배지가 부여되었습니다!`);
  };

  const handleLogout = () => {
    clearMemberAccount();
    setAccount(null);
    onAccountChanged?.(null);
    setSuccessMsg(null);
    setErrorMsg(null);
  };

  const handleQuickDemoJoin = (
    demoType: Exclude<MemberVerificationType, 'none'>,
    demoName: string,
    demoContact: string,
    demoDocNo: string
  ) => {
    setErrorMsg(null);
    const demoAcc: MemberAccount = {
      registered: true,
      nameOrCompany: demoName,
      contact: demoContact,
      verificationType: demoType,
      credentialDocNo: demoDocNo,
      isDemo: true,
      registeredAt: new Date().toISOString(),
      verifiedAt: new Date().toISOString(),
    };
    saveMemberAccount(demoAcc);
    setAccount(demoAcc);
    onAccountChanged?.(demoAcc);
    const badge = getMemberBadgeInfo(demoType);
    setSuccessMsg(`체험용 예시 정보로 가입 및 [${badge.label}] 인증 과정이 완료되었습니다!`);
  };

  const badgeInfo = account ? getMemberBadgeInfo(account.verificationType) : null;

  return (
    <div className="rounded-3xl border border-indigo-200 bg-gradient-to-br from-indigo-50/60 via-white to-slate-50 p-4 sm:p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BadgeCheck className="h-5 w-5 text-indigo-600 shrink-0" />
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
              공동개발 · 안전거래 회원 가입 및 자격 인증
            </h3>
            <p className="text-[11px] text-slate-500">
              가입한 회원만 「토지작업·공동개발」을 이용할 수 있으며, 인증 여부에 따라 공식 배지가 부여됩니다.
            </p>
          </div>
        </div>

        {badgeInfo && (
          <span
            className={`rounded-full border px-3 py-1 text-xs font-extrabold ${badgeInfo.badgeClass}`}
          >
            {badgeInfo.label}
          </span>
        )}
      </div>

      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
          {errorMsg}
        </div>
      )}

      {!account ? (
        <div className="space-y-3">
          {/* 상용화 전 1클릭 체험용 예시 가입 */}
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3 space-y-2">
            <div className="text-[11px] font-extrabold text-indigo-900">
              ⚡ 체험용 예시 정보로 1초 만에 가입·인증 과정 보기
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  handleQuickDemoJoin('agent', '행복공인중개사 (예시)', '010-1234-5678', '11650-2025-00099')
                }
                className="rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-[11px] font-extrabold text-emerald-800 hover:bg-emerald-50 transition"
              >
                🤝 공인중개사 예시
              </button>
              <button
                type="button"
                onClick={() =>
                  handleQuickDemoJoin('developer', '(주)드림개발 (예시)', '02-555-1234', '123-81-45678')
                }
                className="rounded-xl border border-indigo-300 bg-white px-3 py-1.5 text-[11px] font-extrabold text-indigo-800 hover:bg-indigo-50 transition"
              >
                🏢 개발사 예시
              </button>
              <button
                type="button"
                onClick={() =>
                  handleQuickDemoJoin('landowner', '김대지주 (예시)', '010-9876-5432', '1101-2025-004321')
                }
                className="rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-[11px] font-extrabold text-amber-900 hover:bg-amber-50 transition"
              >
                🏠 대지주 예시
              </button>
            </div>
          </div>

          <form onSubmit={handleRegister} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              placeholder="성명 또는 법인/중개사무소명"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:border-amber-500 focus:outline-none"
            />
            <input
              type="text"
              placeholder="휴대폰 번호 또는 이메일"
              value={contactInput}
              onChange={(e) => setContactInput(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:border-amber-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs sm:text-sm font-extrabold text-white hover:bg-indigo-700 transition shadow-sm"
          >
            <UserPlus className="h-4 w-4" />
            <span>직접 입력해서 가입하기</span>
          </button>
        </form>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-xs space-y-0.5">
              <div className="font-extrabold text-slate-900">
                {account.nameOrCompany}{' '}
                <span className="font-semibold text-slate-400">({account.contact})</span>
              </div>
              <div className="text-[11px] text-slate-500">
                {badgeInfo?.isVerified
                  ? `증빙 확인 완료 (${account.credentialDocNo}) · 공동개발 보드에 인증 배지가 표시됩니다.`
                  : '현재 비인증 회원입니다. 공동개발 이용은 가능하나 신뢰도 향상을 위해 자격 인증을 권장합니다.'}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {onGoToPartnerMode && (
                <button
                  type="button"
                  onClick={onGoToPartnerMode}
                  className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-indigo-700 transition"
                >
                  <Handshake className="h-3.5 w-3.5" />
                  <span>공동개발 바로가기 →</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleLogout}
                title="회원 정보 초기화"
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-2 text-[11px] font-bold text-slate-500 hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>로그아웃</span>
              </button>
            </div>
          </div>

          {/* 자격 인증 폼 (공인중개사 / 개발사 / 대지주) */}
          <form onSubmit={handleVerify} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-800">
                {badgeInfo?.isVerified ? '자격 인증 정보 변경/재인증' : '자격 인증 신청 (인증 배지 즉시 부여)'}
              </span>
              {!badgeInfo?.isVerified && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700">
                  <ShieldAlert className="h-3 w-3" />
                  미인증 상태에서는 비인증 회원으로 표기됨
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setSelectedType('agent')}
                className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                  selectedType === 'agent'
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-900 font-extrabold'
                    : 'border-slate-200 bg-white text-slate-600 font-bold'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Handshake className="h-3.5 w-3.5 text-emerald-600" />
                  <span>공인중개사 인증</span>
                </div>
                <div className="text-[10px] font-normal text-slate-500 mt-0.5">개설등록번호·자격증</div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedType('developer')}
                className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                  selectedType === 'developer'
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-900 font-extrabold'
                    : 'border-slate-200 bg-white text-slate-600 font-bold'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-indigo-600" />
                  <span>개발사·시행사 인증</span>
                </div>
                <div className="text-[10px] font-normal text-slate-500 mt-0.5">법인 사업자등록번호</div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedType('landowner')}
                className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                  selectedType === 'landowner'
                    ? 'border-amber-500 bg-amber-50 text-amber-900 font-extrabold'
                    : 'border-slate-200 bg-white text-slate-600 font-bold'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Home className="h-3.5 w-3.5 text-amber-600" />
                  <span>대지주 인증</span>
                </div>
                <div className="text-[10px] font-normal text-slate-500 mt-0.5">토지 등기부 고유번호</div>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                placeholder={
                  selectedType === 'agent'
                    ? '중개사무소 개설등록번호 (예: 11650-2024-00123)'
                    : selectedType === 'developer'
                      ? '시행사 사업자등록번호 (예: 123-81-45678)'
                      : '소유 토지 등기부등본 고유번호 (예: 1101-2024-001234)'
                }
                value={docNoInput}
                onChange={(e) => setDocNoInput(e.target.value)}
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-amber-500 focus:outline-none"
              />
              <button
                type="submit"
                className="shrink-0 rounded-xl bg-slate-900 px-4 py-2 text-xs font-extrabold text-white hover:bg-slate-800 transition"
              >
                인증 완료하기
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
