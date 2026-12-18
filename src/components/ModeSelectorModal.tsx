'use client';

import Image from 'next/image';
import { ArrowRight, Building2, Handshake, Home, X } from 'lucide-react';

export type UserMode = 'personal' | 'pro' | 'partner';

interface ModeSelectorModalProps {
  isOpen: boolean;
  currentMode: UserMode;
  onSelectMode: (mode: UserMode) => void;
  onClose?: () => void;
}

/**
 * 광고 모달 종료 후 또는 상단 전환 버튼 클릭 시 나타나는
 * [일반 개인용] vs [기업·개발자용] vs [토지작업·공동개발] 진입 모드 선택 모달 (Tripo 3D 에셋 프리뷰 포함)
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
      <div className="relative w-full max-w-4xl rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xl space-y-4 my-auto">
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

        <div className="text-center pr-6 sm:pr-0">
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
            어떤 목적으로 이용하시나요?
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {/* 1. 일반 개인용 모드 (스카이블루 테마) */}
          <button
            type="button"
            onClick={() => onSelectMode('personal')}
            className={`group text-left rounded-2xl border-2 p-4 transition-all hover:shadow-lg active:scale-[0.99] space-y-2.5 ${
              currentMode === 'personal'
                ? 'border-sky-500 bg-sky-50/40 shadow-md'
                : 'border-slate-200 bg-white hover:border-sky-400'
            }`}
          >
            <div className="relative h-36 sm:h-40 w-full overflow-hidden rounded-xl border border-sky-200/80 bg-sky-50">
              <Image
                src="/assets/mode-personal.jpg"
                alt="일반 개인용 내집마련 3D 일러스트"
                fill
                className="object-cover object-top transition-transform duration-300 group-hover:scale-105"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-sky-950/15 via-transparent to-transparent" />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-base font-extrabold text-sky-900">
                <Home className="h-4 w-4 text-sky-600" />
                일반 개인용
              </span>
              <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-extrabold text-sky-700">
                실거주 · 내집마련
              </span>
            </div>

            <p className="text-[11px] font-semibold text-slate-500">
              내 집 마련 · 학군 · 전세안전 · 상가/토지 검증
            </p>

            <div className="pt-0.5 flex items-center justify-between text-xs font-extrabold text-sky-700">
              <span>개인 모드로 시작</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </div>
          </button>

          {/* 2. 기업 · 개발자용 모드 (에메랄드 그린 테마) */}
          <button
            type="button"
            onClick={() => onSelectMode('pro')}
            className={`group text-left rounded-2xl border-2 p-4 transition-all hover:shadow-lg active:scale-[0.99] space-y-2.5 ${
              currentMode === 'pro'
                ? 'border-emerald-500 bg-emerald-50/40 shadow-md'
                : 'border-slate-200 bg-white hover:border-emerald-400'
            }`}
          >
            <div className="relative h-36 sm:h-40 w-full overflow-hidden rounded-xl border border-emerald-200/80 bg-emerald-50">
              <Image
                src="/assets/mode-pro.jpg"
                alt="기업·개발자용 3D 사업 분석 일러스트"
                fill
                className="object-cover object-top transition-transform duration-300 group-hover:scale-105"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-emerald-950/15 via-transparent to-transparent" />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-base font-extrabold text-emerald-950">
                <Building2 className="h-4 w-4 text-emerald-600" />
                기업 · 개발자용
              </span>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                시행 · 건축 · 프로
              </span>
            </div>

            <p className="text-[11px] font-semibold text-slate-500">
              9대 유형·땅 합치기·3D·예상수익
            </p>

            <div className="pt-0.5 flex items-center justify-between text-xs font-extrabold text-emerald-700">
              <span>기업·개발자 모드로 시작</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </div>
          </button>

          {/* 3. 토지작업 · 공동개발 모드 (로얄 인디고 테마) */}
          <button
            type="button"
            onClick={() => onSelectMode('partner')}
            className={`group text-left rounded-2xl border-2 p-4 transition-all hover:shadow-lg active:scale-[0.99] space-y-2.5 ${
              currentMode === 'partner'
                ? 'border-indigo-600 bg-indigo-50/40 shadow-md'
                : 'border-slate-200 bg-white hover:border-indigo-400'
            }`}
          >
            <div className="relative h-36 sm:h-40 w-full overflow-hidden rounded-xl border border-indigo-200/80 bg-slate-50">
              <Image
                src="/assets/mode-partner.jpg"
                alt="토지작업·공동개발 3D 일러스트"
                fill
                className="object-cover object-center transition-transform duration-300 group-hover:scale-105"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-indigo-950/15 via-transparent to-transparent" />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-sm sm:text-base font-extrabold text-indigo-950">
                <Handshake className="h-4 w-4 text-indigo-600 shrink-0" />
                토지작업·공동개발
              </span>
              <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-extrabold text-indigo-700 shrink-0">
                지주·중개·시행
              </span>
            </div>

            <p className="text-[11px] font-semibold text-slate-500">
              중개사·지주 땅 제안 ↔ 개발사 부지 찾기
            </p>

            <div className="pt-0.5 flex items-center justify-between text-xs font-extrabold text-indigo-700">
              <span>공동개발 모드로 시작</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
