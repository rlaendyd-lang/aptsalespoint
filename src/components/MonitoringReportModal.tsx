'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Printer,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { generatePeriodReport } from '@/lib/reportGenerator';
import { getScoreGradeInfo } from '@/lib/scoring';
import { DailySnapshot, RegionAnalysisResult, ReportPeriod } from '@/types/analysis';

interface MonitoringReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  pinnedRegions: string[];
  currentRegion: string;
  currentAnalysis: RegionAnalysisResult;
  analysisCacheMap?: Record<string, RegionAnalysisResult>;
  dailySnapshotsMap: Record<string, DailySnapshot[]>;
  onRecordTodaySnapshot: (region: string) => void;
  onRemovePin: (region: string) => void;
}

/**
 * 즐겨찾기 사업지 삭제 관리 + 일일 누적 & 월간/분기/반기/년간 상세 원인 분석 보고서 모달
 */
export default function MonitoringReportModal({
  isOpen,
  onClose,
  pinnedRegions,
  currentRegion,
  currentAnalysis,
  analysisCacheMap = {},
  dailySnapshotsMap,
  onRecordTodaySnapshot,
  onRemovePin,
}: MonitoringReportModalProps) {
  const [selectedRegion, setSelectedRegion] = useState<string>(currentRegion);
  const [period, setPeriod] = useState<ReportPeriod>('monthly');

  // 모달이 열릴 때 현재 조회 중인 지역으로 자동 동기화
  useEffect(() => {
    if (isOpen) {
      setSelectedRegion(currentRegion);
    }
  }, [isOpen, currentRegion]);

  const regionChoices = pinnedRegions.length > 0 ? pinnedRegions : [currentRegion];
  const activeRegion = regionChoices.includes(selectedRegion)
    ? selectedRegion
    : regionChoices[0];

  const snapshots = useMemo(
    () => dailySnapshotsMap[activeRegion] || [],
    [dailySnapshotsMap, activeRegion]
  );

  const matchedAnalysis =
    activeRegion === currentAnalysis.region
      ? currentAnalysis
      : analysisCacheMap[activeRegion];

  const report = useMemo(() => {
    if (snapshots.length === 0) return null;
    return generatePeriodReport(activeRegion, snapshots, period, matchedAnalysis);
  }, [activeRegion, snapshots, period, matchedAnalysis]);

  const chartData = useMemo(() => {
    const daysMap: Record<ReportPeriod, number> = {
      monthly: 30,
      quarterly: 90,
      semiannual: 180,
      annual: 365,
    };
    const cutoff = Date.now() - daysMap[period] * 24 * 60 * 60 * 1000;
    const filtered = snapshots.filter((s) => s.timestamp >= cutoff);
    if (filtered.length <= 45) return filtered;
    const step = Math.ceil(filtered.length / 45);
    return filtered.filter((_, idx) => idx % step === 0 || idx === filtered.length - 1);
  }, [snapshots, period]);

  if (!isOpen) return null;

  const handleDownloadMarkdown = () => {
    if (!report) return;
    const blob = new Blob([report.markdownContent], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.region.replace(/\s+/g, '_')}_${period}_보고서.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  const gradeInfo = report ? getScoreGradeInfo(report.endScore) : null;

  return (
    <div
      className="fixed inset-0 z-[2000] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4 print:hidden"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-slate-50 shadow-2xl animate-fadeIn"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 헤더 */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-4 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                관심 사업지 관리 &amp; 정기 보고서
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                점수 변동 원인 분석 · 관심 지역 삭제 · 월간·분기·반기·년간 리포트
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-slate-600 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 본문 */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {/* 관심 사업지 선택 및 삭제 */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-800">
                관심 사업지 선택 ({pinnedRegions.length}개 · × 누르면 삭제)
              </span>
              <button
                type="button"
                onClick={() => onRecordTodaySnapshot(activeRegion)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs sm:text-sm font-bold text-emerald-700 hover:bg-emerald-100"
              >
                <Sparkles className="h-4 w-4" />
                <span>오늘 점수 기록</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {regionChoices.map((r) => {
                const isActive = r === activeRegion;
                const isPinnedItem = pinnedRegions.includes(r);
                return (
                  <div
                    key={r}
                    className={`inline-flex items-center rounded-full border transition ${
                      isActive
                        ? 'border-emerald-400 bg-emerald-500 text-slate-950 font-extrabold'
                        : 'border-slate-200 bg-white text-slate-800'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedRegion(r)}
                      className="min-h-[40px] pl-3.5 pr-2 py-1.5 text-sm font-semibold"
                    >
                      {r}
                    </button>
                    {isPinnedItem && (
                      <button
                        type="button"
                        onClick={() => onRemovePin(r)}
                        aria-label={`${r} 관심 사업지 삭제`}
                        className={`pr-3 pl-1 py-1.5 rounded-r-full transition ${
                          isActive
                            ? 'text-slate-900 hover:text-rose-700'
                            : 'text-slate-500 hover:text-rose-600'
                        }`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 보고서 기간 선택 */}
          <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-slate-200 bg-white p-1">
            {(
              [
                { key: 'monthly', label: '월간(30일)' },
                { key: 'quarterly', label: '분기(90일)' },
                { key: 'semiannual', label: '반기(180일)' },
                { key: 'annual', label: '년간(365일)' },
              ] as Array<{ key: ReportPeriod; label: string }>
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setPeriod(tab.key)}
                className={`min-h-[42px] rounded-lg py-2 px-1 text-xs sm:text-sm font-bold transition ${
                  period === tab.key
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-600 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {report && gradeInfo ? (
            <div className="space-y-4">
              {/* 요약 지표 카드 */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <span className="block text-xs text-slate-600">현재 점수</span>
                  <span className={`text-2xl font-black ${gradeInfo.colorClass}`}>
                    {report.endScore}점
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <span className="block text-xs text-slate-600">기간 변동</span>
                  <span
                    className={`text-2xl font-black ${
                      report.scoreDelta >= 0 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {report.scoreDelta >= 0 ? `+${report.scoreDelta}` : report.scoreDelta}점
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <span className="block text-xs text-slate-600">기간 평균</span>
                  <span className="text-2xl font-black text-sky-600">
                    {report.avgScore}점
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <span className="block text-xs text-slate-600">누적 일수</span>
                  <span className="text-2xl font-black text-slate-900">
                    {report.snapshotCount}일
                  </span>
                </div>
              </div>

              {/* 일일 누적 추이 차트 */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Calendar className="h-4 w-4 text-amber-600" />
                  <span>{report.periodLabel} 점수 변화 그래프</span>
                </div>
                <div className="h-48 w-full rounded-xl bg-slate-50 p-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={chartData}
                      margin={{ top: 8, right: 10, left: -18, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="reportArea" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.45} />
                          <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="dateKey" tick={{ fill: '#475569', fontSize: 11 }} />
                      <YAxis domain={[20, 100]} tick={{ fill: '#475569', fontSize: 11 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          borderColor: '#E2E8F0',
                          borderRadius: '10px',
                          fontSize: '13px',
                          color: '#0F172A',
                        }}
                        formatter={(v) => [`${v}점`, '종합 점수']}
                      />
                      <Area
                        type="monotone"
                        dataKey="totalScore"
                        stroke="#F59E0B"
                        strokeWidth={2}
                        fill="url(#reportArea)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* 상세 원인 분석 리포트 본문 */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-extrabold text-slate-900">
                    {report.region} · {report.periodLabel}
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadMarkdown}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs sm:text-sm font-bold text-emerald-700 hover:bg-emerald-100"
                    >
                      <Download className="h-4 w-4" />
                      <span>보고서(.md) 저장</span>
                    </button>
                    <button
                      type="button"
                      onClick={handlePrint}
                      className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs sm:text-sm font-bold text-slate-800 hover:text-slate-900"
                    >
                      <Printer className="h-4 w-4" />
                      <span>인쇄 / PDF</span>
                    </button>
                  </div>
                </div>

                <p className="text-sm sm:text-base text-slate-900 leading-relaxed bg-slate-50 rounded-xl p-3.5 border border-slate-200">
                  {report.executiveSummary}
                </p>

                {/* 왜 오르고 내렸는가? 항목별 구체적 원인 */}
                <div className="space-y-2.5">
                  <h4 className="text-sm sm:text-base font-extrabold text-sky-700">
                    📊 왜 점수가 변했나요? (항목별 상세 원인)
                  </h4>
                  <div className="space-y-2">
                    {report.detailedDrivers.map((drv, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-slate-900">
                            {drv.category}
                          </span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-emerald-700">
                            {drv.deltaText}
                          </span>
                        </div>
                        <p className="text-sm text-slate-600 leading-relaxed">{drv.reason}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 주변 가점 인프라 & 기피시설 요약 */}
                {report.infraAndNimbySummary.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-sm sm:text-base font-extrabold text-emerald-700">
                      📍 핵심 가점 인프라 · 기피시설 요인
                    </h4>
                    <ul className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-800">
                      {report.infraAndNimbySummary.map((line, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {line}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* 기간 내 주요 변동 이벤트 로그 */}
                {report.timelineEvents.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-sm sm:text-base font-extrabold text-amber-700">
                      🗓 기간 내 주요 공고 · 변동 이력
                    </h4>
                    <div className="space-y-1.5">
                      {report.timelineEvents.map((ev, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm"
                        >
                          <div className="flex items-center justify-between text-xs font-bold text-slate-500 mb-0.5 tabular-nums">
                            <span>{ev.date}</span>
                            <span className="text-emerald-600">{ev.score}점</span>
                          </div>
                          <p className="text-slate-800 leading-relaxed">{ev.description}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 호재 & 주의할 점 */}
                {(report.opportunities.length > 0 || report.risks.length > 0) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {report.opportunities.length > 0 && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-1.5">
                        <span className="flex items-center gap-1.5 text-sm font-extrabold text-emerald-700">
                          <CheckCircle2 className="h-4 w-4" />
                          기회 요인
                        </span>
                        <ul className="space-y-1 text-sm text-slate-800">
                          {report.opportunities.map((o, i) => (
                            <li key={i}>• {o}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {report.risks.length > 0 && (
                      <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 space-y-1.5">
                        <span className="flex items-center gap-1.5 text-sm font-extrabold text-rose-700">
                          <AlertTriangle className="h-4 w-4" />
                          주의할 점
                        </span>
                        <ul className="space-y-1 text-sm text-slate-800">
                          {report.risks.map((r, i) => (
                            <li key={i}>• {r}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {/* 전략 권고 */}
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-sm text-amber-900 leading-relaxed whitespace-pre-line">
                  <span className="font-extrabold text-amber-700 block mb-1">
                    💡 사업성 · 분양 전략 권고
                  </span>
                  {report.actionRecommendation}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center space-y-2">
              <p className="text-base font-bold text-slate-800">
                아직 이 동네의 누적 기록이 없습니다.
              </p>
              <p className="text-sm text-slate-500">
                해당 동네를 한 번 조회하거나 [오늘 점수 기록]을 누르면 분석 내용과 함께
                보고서가 자동으로 쌓입니다.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
