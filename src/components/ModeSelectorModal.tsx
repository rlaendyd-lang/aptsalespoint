'use client';

import { ArrowRight, Building2, CheckCircle2, Home, X } from 'lucide-react';
import Mini3DAssetPreview from '@/components/Mini3DAssetPreview';

export type UserMode = 'personal' | 'pro';

interface ModeSelectorModalProps {
  isOpen: boolean;
  currentMode: UserMode;
  onSelectMode: (mode: UserMode) => void;
  onClose?: () => void;
}

/**
 * 광고 모달 종료 후 또는 상단 전환 버튼 클릭 시 나타나는
 * [일반 개인용] vs [기업·개발자용] 진입 모드 선택 모달 (Tripo 3D 에셋 프리뷰 포함)
 */
export default function ModeSelectorModal({
  isOpen,
  currentMode,
  onSelectMode,
  onClose,
}: ModeSelectorModalProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="이용 목적 모드 선택"
      className="fixed inset-0 z-[1400] flex items-center justify-center bg-slate-900/65 backdrop-blur-sm p-4 overflow-y-auto"
    >
      <div className="relative w-full max-w-2xl rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xl space-y-4 my-auto">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-800 transition"
          >
            <X className="h-4 w-4" />
          </button>
        )}

        <div className="text-center space-y-1 pr-6 sm:pr-0">
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-extrabold text-slate-700">
            맞춤 화면 설정 · 언제든 상단에서 변경 가능
          </span>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
            어떤 목적으로 이용하시나요?
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            목적에 맞게 어려운 기능은 빼고 꼭 필요한 정보와 색감으로 화면을 맞춰 드립니다.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* 1. 일반 개인용 모드 (스카이블루 테마) */}
          <button
            type="button"
            onClick={() => onSelectMode('personal')}
            className={`group text-left rounded-2xl border-2 p-4 transition-all hover:shadow-lg active:scale-[0.99] space-y-3 ${
              currentMode === 'personal'
                ? 'border-sky-500 bg-sky-50/40 shadow-md'
                : 'border-slate-200 bg-white hover:border-sky-400'
            }`}
          >
            <Mini3DAssetPreview modelPath="/models/apartment.glb" tone="sky" height={116} />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-base font-extrabold text-sky-900">
                  <Home className="h-4 w-4 text-sky-600" />
                  일반 개인용
                </span>
                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-extrabold text-sky-700">
                  실거주 · 내집마련
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                어려운 건축·PF 용어는 빼고, 집 살 때·전세 구할 때 꼭 필요한 정보만 쉽게 봅니다.
              </p>
            </div>

            <ul className="space-y-1 text-[11px] font-semibold text-slate-700">
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-sky-600 shrink-0" />
                <span>아파트·빌라·단독·오피스텔·상가 집중</span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-sky-600 shrink-0" />
                <span>깡통전세·경매 낙찰가·학군·미분양 경고</span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-sky-600 shrink-0" />
                <span>내 연봉 기준 실제 대출 한도·위성지도</span>
              </li>
            </ul>

            <div className="pt-1 flex items-center justify-between text-xs font-extrabold text-sky-700">
              <span>개인 모드로 시작하기</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </div>
          </button>

          {/* 2. 기업 · 개발자용 모드 (에메랄드 그린 테마) */}
          <button
            type="button"
            onClick={() => onSelectMode('pro')}
            className={`group text-left rounded-2xl border-2 p-4 transition-all hover:shadow-lg active:scale-[0.99] space-y-3 ${
              currentMode === 'pro'
                ? 'border-emerald-500 bg-emerald-50/40 shadow-md'
                : 'border-slate-200 bg-white hover:border-emerald-400'
            }`}
          >
            <Mini3DAssetPreview modelPath="/models/commercial.glb" tone="emerald" height={116} />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-base font-extrabold text-emerald-950">
                  <Building2 className="h-4 w-4 text-emerald-600" />
                  기업 · 개발자용
                </span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                  시행 · 건축 · 프로
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                땅 합치기, 3D 일조권, PF 대출·본전 분양률까지 개발 사업성 전체 기능을 사용합니다.
              </p>
            </div>

            <ul className="space-y-1 text-[11px] font-semibold text-slate-700">
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>공장·물류·데이터센터 포함 9대 유형 전체</span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>지적도 땅 합치기 · 3D 일조권·정북 이격</span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>브릿지·PF 대출 · 본전 분양률·금리 변동표</span>
              </li>
            </ul>

            <div className="pt-1 flex items-center justify-between text-xs font-extrabold text-emerald-700">
              <span>기업·개발자 모드로 시작하기</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
