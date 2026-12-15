'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  CalendarCheck,
  Check,
  Compass,
  FileSpreadsheet,
  Loader2,
  NotebookPen,
  Star,
  Trash2,
} from 'lucide-react';
import MemberVerificationCard from '@/components/MemberVerificationCard';
import { generateRegionReportPdfFile } from '@/lib/pdfReportGenerator';
import { getScoreGradeInfo } from '@/lib/scoring';
import { DailySnapshot, RegionAnalysisResult } from '@/types/analysis';

const REGION_MEMOS_STORAGE_KEY = 'land_insight_region_memos_v1';

interface MyManagementTabProps {
  currentData: RegionAnalysisResult | null;
  pinnedRegions: string[];
  analysisCacheMap: Record<string, RegionAnalysisResult>;
  dailySnapshotsMap: Record<string, DailySnapshot[]>;
  onTogglePin: (region: string) => void;
  onSelectRegion: (region: string) => void;
  onRecordTodaySnapshot: (region: string) => void;
  onOpenReport: () => void;
  onOpenRecommend: () => void;
  onGoToPartnerMode?: () => void;
  userMode?: 'personal' | 'pro' | 'partner';
}

/**
 * 5번째 탭 '관심지역': 저장 지역 요약 · 현장 메모 · 삭제/바로가기 · 실무 보고서 도구
 */
export default function MyManagementTab({
  currentData,
  pinnedRegions,
  analysisCacheMap,
  dailySnapshotsMap,
  onTogglePin,
  onSelectRegion,
  onRecordTodaySnapshot,
  onOpenReport,
  onOpenRecommend,
  onGoToPartnerMode,
  userMode = 'pro',
}: MyManagementTabProps) {
  const [memos, setMemos] = useState<Record<string, string>>({});
  const [openMemoRegion, setOpenMemoRegion] = useState<string | null>(null);
  const [sharingRegion, setSharingRegion] = useState<string | null>(null);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [snapshotSavedMsg, setSnapshotSavedMsg] = useState(false);
  const [savedMemoRegion, setSavedMemoRegion] = useState<string | null>(null);

  // localStorage에서 현장 메모 복원
  useEffect(() => {
    try {
      const raw = localStorage.getItem(REGION_MEMOS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, string>;
        if (parsed && typeof parsed === 'object') {
          setMemos(parsed);
        }
      }
    } catch {
      // 무시
    }
  }, []);

  const handleMemoChange = (region: string, value: string) => {
    setMemos((prev) => {
      const next = { ...prev, [region]: value };
      try {
        localStorage.setItem(REGION_MEMOS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // 무시
      }
      return next;
    });
  };

  // 최고 점수 관심 지역 계산 (현재 조회 중인 지역은 currentData 최신 점수 우선)
  const topPinnedRegion = useMemo(() => {
    let best: { region: string; score: number } | null = null;
    for (const r of pinnedRegions) {
      const cached = r === currentData?.region ? currentData : analysisCacheMap[r];
      const score = cached?.scores.totalScore;
      if (typeof score === 'number' && (!best || score > best.score)) {
        best = { region: r, score };
      }
    }
    return best;
  }, [pinnedRegions, analysisCacheMap, currentData]);

  const isCurrentPinned = currentData ? pinnedRegions.includes(currentData.region) : false;

  // 관심 지역 전체 분석 보고서 PDF 생성 후 카카오톡(공유 시트 또는 PDF 저장) 공유
  const handleSharePdfToKakao = async (
    region: string,
    cached: RegionAnalysisResult | undefined,
    memoText: string
  ) => {
    if (!cached) {
      setShareToast('먼저 [분석 보기]를 눌러 상세 점수를 불러온 뒤 공유해 주세요.');
      setTimeout(() => setShareToast(null), 3500);
      return;
    }

    setSharingRegion(region);
    setShareToast(null);
    try {
      const pdfFile = await generateRegionReportPdfFile(cached, memoText);

      // 모바일 등에서 OS 공유 시트(카카오톡 파일 첨부)를 직접 호출
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [pdfFile] })
      ) {
        await navigator.share({
          files: [pdfFile],
          title: `[랜드 인사이트] ${region} 분석 보고서`,
          text: `${region} 종합 ${cached.scores.totalScore}점(${cached.scores.grade}) 상세 분석 보고서 PDF입니다.`,
        });
        setShareToast(`${region} PDF 보고서 공유를 완료했습니다.`);
      } else {
        // PC 웹 등 파일 공유 미지원 환경에서는 PDF 파일 즉시 다운로드 후 카톡 첨부 안내
        const url = URL.createObjectURL(pdfFile);
        const a = document.createElement('a');
        a.href = url;
        a.download = pdfFile.name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        setShareToast(
          `${pdfFile.name} 파일이 저장되었습니다. 카카오톡 대화방에 PDF 파일을 첨부해 친구에게 공유하세요.`
        );
      }
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setShareToast('PDF 보고서 생성 중 오류가 발생했습니다. 다시 시도해 주세요.');
      }
    } finally {
      setSharingRegion(null);
      setTimeout(() => setShareToast(null), 4500);
    }
  };

  const handleRecordSnapshot = () => {
    if (!currentData) return;
    onRecordTodaySnapshot(currentData.region);
    setSnapshotSavedMsg(true);
    setTimeout(() => setSnapshotSavedMsg(false), 2500);
  };

  return (
    <section className="space-y-3.5">
      {/* 0. 공동개발 회원 가입 및 공인중개사/개발사/대지주 자격 인증 (개인용 찜한동네에서는 숨김) */}
      {userMode !== 'personal' && (
        <MemberVerificationCard onGoToPartnerMode={onGoToPartnerMode} />
      )}

      {/* 1. 상단 대시보드 요약 카드 */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-[0_6px_24px_rgba(15,23,42,0.06)] space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600">
              <Bookmark className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">내 관심 지역 관리</h2>
              <p className="text-[11px] text-slate-500">
                저장한 후보지 점수 비교 · 현장 메모 · 누적 추적 관리
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50 p-3">
            <span className="block text-[11px] font-semibold text-slate-500">
              저장된 관심 지역
            </span>
            <span className="mt-0.5 block text-xl font-black text-slate-900 tabular-nums">
              {pinnedRegions.length}곳
            </span>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3">
            <span className="block text-[11px] font-semibold text-emerald-700">
              최고 점수 지역
            </span>
            {topPinnedRegion ? (
              <div className="mt-0.5 flex items-baseline gap-1.5 min-w-0">
                <span className="text-sm font-extrabold text-slate-900 truncate">
                  {topPinnedRegion.region}
                </span>
                <span className="shrink-0 text-sm font-black text-emerald-600 tabular-nums">
                  {topPinnedRegion.score}점
                </span>
              </div>
            ) : (
              <span className="mt-0.5 block text-sm font-bold text-slate-500">
                미조회
              </span>
            )}
          </div>
        </div>

        {currentData && !isCurrentPinned && (
          <button
            type="button"
            onClick={() => onTogglePin(currentData.region)}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs sm:text-sm font-extrabold text-white shadow-sm transition active:scale-[0.99]"
          >
            <Star className="h-4 w-4 shrink-0" />
            <span>현재 지역({currentData.region}) 관심 저장</span>
          </button>
        )}
      </div>

      {/* 2. 관심 지역 목록 & 현장 메모 · 바로가기 · 삭제 */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs font-bold text-slate-700">
            관심 지역 목록 ({pinnedRegions.length}곳)
          </h3>
          <span className="text-[11px] text-slate-500">메모는 자동 저장됩니다</span>
        </div>

        {pinnedRegions.length === 0 ? (
          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 text-center space-y-3 shadow-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Bookmark className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-slate-900">
                아직 저장된 관심 지역이 없습니다
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                유망 후보지 추천에서 점수가 높은 지역을 찾거나 현재 조회 중인 지역을 저장해 보세요.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenRecommend}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition"
            >
              <Compass className="h-4 w-4" />
              <span>유망 후보지 추천 열기</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {pinnedRegions.map((region) => {
              const isCurrent = Boolean(currentData && region === currentData.region);
              const cached = isCurrent && currentData ? currentData : analysisCacheMap[region];
              const score = cached?.scores.totalScore;
              const grade = typeof score === 'number' ? getScoreGradeInfo(score) : null;
              const snapshotsCount = (dailySnapshotsMap[region] || []).length;
              const memoVal = memos[region] || '';
              const isMemoOpen = openMemoRegion === region || Boolean(memoVal.trim());

              return (
                <div
                  key={region}
                  className={`rounded-2xl border bg-white p-3.5 sm:p-4 shadow-[0_4px_16px_rgba(15,23,42,0.04)] space-y-2.5 ${
                    isCurrent ? 'border-emerald-300 ring-1 ring-emerald-200' : 'border-slate-200/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                          {region}
                        </span>
                        {isCurrent && (
                          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                            현재 조회중
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        {cached && grade ? (
                          <>
                            <span
                              className={`rounded-md border px-1.5 py-0.5 font-extrabold tabular-nums ${grade.bgClass} ${grade.borderClass} ${grade.colorClass}`}
                            >
                              {score}점 · {grade.grade}
                            </span>
                            {cached.forecast5Y && (
                              <span className="rounded-md border border-violet-200 bg-violet-50 px-1.5 py-0.5 font-bold text-violet-700 tabular-nums">
                                5년 {cached.forecast5Y.targetScore}점
                              </span>
                            )}
                            {cached.forecast10Y && (
                              <span className="rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-bold text-sky-700 tabular-nums">
                                10년 {cached.forecast10Y.targetScore}점
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-slate-400 font-medium">
                            분석 보기를 누르면 최신 점수가 저장됩니다
                          </span>
                        )}
                        {snapshotsCount > 0 && (
                          <span className="text-slate-400 tabular-nums">
                            · 기록 {snapshotsCount}일
                          </span>
                        )}
                      </div>
                    </div>

                    {/* 바로가기 · 삭제 & 카카오톡 PDF 공유 버튼 */}
                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectRegion(region)}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1.5 text-xs font-extrabold text-white shadow-sm transition active:scale-95"
                        >
                          <span>분석 보기</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onTogglePin(region)}
                          aria-label={`${region} 관심 목록에서 삭제`}
                          title="관심 목록에서 삭제"
                          className="rounded-xl border border-slate-200 bg-slate-50 p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 transition"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={sharingRegion === region}
                        onClick={() => handleSharePdfToKakao(region, cached, memoVal)}
                        title="전체 분석 보고서 PDF를 카카오톡으로 공유"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FEE500] hover:bg-[#F6DC00] px-2.5 py-1.5 text-[11px] font-extrabold text-[#191919] shadow-sm transition active:scale-95 disabled:opacity-60"
                      >
                        {sharingRegion === region ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>PDF 생성 중...</span>
                          </>
                        ) : (
                          <>
                            <svg
                              viewBox="0 0 24 24"
                              aria-hidden="true"
                              className="h-3.5 w-3.5 fill-[#191919] shrink-0"
                            >
                              <path d="M12 3C6.48 3 2 6.48 2 10.76c0 2.75 1.83 5.17 4.59 6.53l-.96 3.55c-.08.3.26.54.52.37l4.23-2.8c.53.07 1.07.11 1.62.11 5.52 0 10-3.48 10-7.76C22 6.48 17.52 3 12 3z" />
                            </svg>
                            <span>공유 · PDF 내보내기</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* 현장 메모 토글 & 1줄 입력 */}
                  {isMemoOpen ? (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 shadow-sm">
                      <NotebookPen className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <input
                        type="text"
                        autoFocus
                        value={memoVal}
                        onChange={(e) => handleMemoChange(region, e.target.value)}
                        placeholder="현장 메모 입력 (예: 역세권 도보 5분, 토지 매입가 협의중)"
                        className="flex-1 min-w-0 bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setSavedMemoRegion(region);
                          window.setTimeout(() => setSavedMemoRegion(null), 2000);
                        }}
                        className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-emerald-500"
                      >
                        {savedMemoRegion === region ? '저장됨!' : '저장'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setOpenMemoRegion(region)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-emerald-700"
                    >
                      <NotebookPen className="h-3 w-3" />
                      <span>현장 메모 추가</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {shareToast && (
          <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[1500] w-[calc(100%-2rem)] max-w-md rounded-2xl border border-amber-300 bg-amber-50/95 px-4 py-3 text-xs font-bold text-amber-950 shadow-xl backdrop-blur-md text-center">
            {shareToast}
          </div>
        )}
      </div>

      {/* 3. 실무 관리 도구 모음 */}
      <div className="rounded-3xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-[0_6px_24px_rgba(15,23,42,0.06)] space-y-2.5">
        <h3 className="text-xs font-bold text-slate-700">실무 관리 도구</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {currentData && (
            <button
              type="button"
              onClick={handleRecordSnapshot}
              className="min-h-[44px] flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-bold text-slate-800 hover:border-emerald-300 hover:bg-emerald-50/60 transition"
            >
              <span className="flex items-center gap-2">
                <CalendarCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>오늘 점수 일일 기록하기</span>
              </span>
              {snapshotSavedMsg && (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-emerald-600">
                  <Check className="h-3.5 w-3.5" />
                  저장됨
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenReport}
            className="min-h-[44px] flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-bold text-slate-800 hover:border-amber-300 hover:bg-amber-50/60 transition"
          >
            <FileSpreadsheet className="h-4 w-4 text-amber-600 shrink-0" />
            <span>기간별 추적 보고서 (월간·분기·년간)</span>
          </button>
        </div>
      </div>
    </section>
  );
}
