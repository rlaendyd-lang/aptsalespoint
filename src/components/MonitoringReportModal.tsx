'use client';

import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calendar, Download, FileSpreadsheet, Printer, Sparkles, X } from 'lucide-react';
import { generatePeriodReport } from '@/lib/reportGenerator';
import { getScoreGradeInfo } from '@/lib/scoring';
import { DailySnapshot, RegionAnalysisResult, ReportPeriod } from '@/types/analysis';

interface MonitoringReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  pinnedRegions: string[];
  currentRegion: string;
  currentAnalysis: RegionAnalysisResult;
  dailySnapshotsMap: Record<string, DailySnapshot[]>;
  onRecordTodaySnapshot: (region: string) => void;
}

/**
 * 즐겨찾기 사업지 매일 누적 스코어링 & 월간/분기/반기/년간 보고서 생성 모달
 */
export default function MonitoringReportModal({
  isOpen,
  onClose,
  pinnedRegions,
  currentRegion,
  currentAnalysis,
  dailySnapshotsMap,
  onRecordTodaySnapshot,
}: MonitoringReportModalProps) {
  const [selectedRegion, setSelectedRegion] = useState<string>(currentRegion);
  const [period, setPeriod] = useState<ReportPeriod>('monthly');

  const activeRegion = pinnedRegions.includes(selectedRegion)
    ? selectedRegion
    : currentRegion;

  const snapshots = useMemo(
    () => dailySnapshotsMap[activeRegion] || [],
    [dailySnapshotsMap, activeRegion]
  );

  const report = useMemo(() => {
    if (snapshots.length === 0) return null;
    return generatePeriodReport(
      activeRegion,
      snapshots,
      period,
      activeRegion === currentAnalysis.region ? currentAnalysis : undefined
    );
  }, [activeRegion, snapshots, period, currentAnalysis]);

  const chartData = useMemo(() => {
    const daysMap: Record<ReportPeriod, number> = {
      monthly: 30,
      quarterly: 90,
      semiannual: 180,
      annual: 365,
    };
    const cutoff = Date.now() - daysMap[period] * 24 * 60 * 60 * 1000;
    const filtered = snapshots.filter((s) => s.timestamp >= cutoff);
    // 차트 가독성을 위해 최대 45개 포인트로 샘플링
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl border border-[#334155] bg-[#0F172A] shadow-2xl animate-fadeIn"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 헤더 */}
        <div className="flex items-center justify-between gap-3 border-b border-[#334155] bg-[#1E293B] px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <FileSpreadsheet className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white">
                관심 사업지 일일 누적 &amp; 정기 보고서
              </h2>
              <p className="text-[11px] text-slate-400">
                매일 스코어링 누적 → 월간·분기·반기·년간 자동 리포트
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-xl border border-[#334155] bg-[#0F172A] p-2 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 본문 */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {/* 관심 사업지 선택 칩 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">
                관심 사업지 선택 ({pinnedRegions.length}개)
              </span>
              <button
                type="button"
                onClick={() => onRecordTodaySnapshot(activeRegion)}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-400 hover:bg-emerald-500/20"
              >
                <Sparkles className="h-3 w-3" />
                오늘 점수 즉시 기록
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(pinnedRegions.length > 0 ? pinnedRegions : [currentRegion]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setSelectedRegion(r)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    r === activeRegion
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : 'border border-[#334155] bg-[#1E293B] text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* 보고서 기간 선택 (월간 / 분기 / 반기 / 년간) */}
          <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-[#334155] bg-[#1E293B] p-1">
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
                className={`rounded-lg py-2 text-xs font-semibold transition ${
                  period === tab.key
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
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
                <div className="rounded-xl border border-[#334155] bg-[#1E293B] p-3">
                  <span className="block text-[10px] text-slate-400">현재 점수</span>
                  <span className={`text-xl font-extrabold ${gradeInfo.colorClass}`}>
                    {report.endScore}점
                  </span>
                </div>
                <div className="rounded-xl border border-[#334155] bg-[#1E293B] p-3">
                  <span className="block text-[10px] text-slate-400">기간 변동</span>
                  <span
                    className={`text-xl font-extrabold ${
                      report.scoreDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {report.scoreDelta >= 0 ? `+${report.scoreDelta}` : report.scoreDelta}점
                  </span>
                </div>
                <div className="rounded-xl border border-[#334155] bg-[#1E293B] p-3">
                  <span className="block text-[10px] text-slate-400">기간 평균</span>
                  <span className="text-xl font-extrabold text-sky-400">
                    {report.avgScore}점
                  </span>
                </div>
                <div className="rounded-xl border border-[#334155] bg-[#1E293B] p-3">
                  <span className="block text-[10px] text-slate-400">누적 일수</span>
                  <span className="text-xl font-extrabold text-white">
                    {report.snapshotCount}일
                  </span>
                </div>
              </div>

              {/* 일일 누적 추이 차트 */}
              <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <Calendar className="h-3.5 w-3.5 text-amber-400" />
                  <span>{report.periodLabel} 일일 점수 추이</span>
                </div>
                <div className="h-48 w-full rounded-xl bg-[#0F172A]/80 p-2">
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
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                      <XAxis dataKey="dateKey" tick={{ fill: '#94A3B8', fontSize: 10 }} />
                      <YAxis domain={[20, 100]} tick={{ fill: '#94A3B8', fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0F172A',
                          borderColor: '#334155',
                          borderRadius: '10px',
                          fontSize: '12px',
                          color: '#F8FAFC',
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

              {/* 자동 생성된 보고서 본문 */}
              <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-white">
                    {report.region} · {report.periodLabel}
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadMarkdown}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
                    >
                      <Download className="h-3.5 w-3.5" />
                      보고서(.md) 저장
                    </button>
                    <button
                      type="button"
                      onClick={handlePrint}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#334155] bg-[#0F172A] px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 hover:text-white"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      인쇄 / PDF
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-200 leading-relaxed bg-[#0F172A] rounded-xl p-3 border border-slate-800">
                  {report.executiveSummary}
                </p>

                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-sky-400">
                    항목별 기간 변동 내역
                  </span>
                  <ul className="space-y-1 text-xs text-slate-300">
                    {report.keyChanges.map((ch, idx) => (
                      <li key={idx}>• {ch}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-100 leading-relaxed">
                  <span className="font-bold text-amber-400">전략 권고: </span>
                  {report.actionRecommendation}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-6 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-200">
                아직 이 지역의 일일 스냅샷이 없습니다.
              </p>
              <p className="text-xs text-slate-400">
                해당 지역을 1회 이상 분석하거나 [오늘 점수 즉시 기록]을 누르면 일일 데이터가 누적됩니다.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
