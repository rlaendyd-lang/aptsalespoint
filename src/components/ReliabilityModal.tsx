'use client';

import { useEffect, useMemo, useState } from 'react';
import { parseEncryptedResponse } from '@/lib/payloadCipher';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Database,
  LineChart as LineChartIcon,
  MinusCircle,
  PlusCircle,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  BACKTEST_CASES,
  GRADE_CORRELATION_SUMMARY,
  SCORING_METHODOLOGY,
} from '@/data/backtestCases';
import {
  CURRENT_RELIABILITY_OVERVIEW,
  DATA_SOURCES_PIPELINE,
  RELIABILITY_UPDATE_LOG,
  WEIGHT_RATIONALES,
} from '@/data/reliabilityChangelog';
import { getBacktestAggregateStats } from '@/lib/backtestEngine';
import { getScoreGradeInfo } from '@/lib/scoring';

interface ReliabilityModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * 스코어링 신뢰도 검증(1,200건 5년 백테스팅 통계 + 대표 사례 + 루브릭) 모달
 */
export default function ReliabilityModal({ isOpen, onClose }: ReliabilityModalProps) {
  const [activeTab, setActiveTab] = useState<'pipeline' | 'cohort' | 'backtest' | 'rubric'>(
    'pipeline'
  );
  const [selectedCaseId, setSelectedCaseId] = useState<string>(BACKTEST_CASES[1].id);
  const [liveMeta, setLiveMeta] = useState<{
    totalCount?: number;
    incrementalCount?: number;
    lastSyncedAt?: string;
    supabaseConnected?: boolean;
    trackedRegionCount?: number;
  } | null>(null);

  const stats = useMemo(() => getBacktestAggregateStats(), []);

  useEffect(() => {
    if (!isOpen) return;
    fetch('/api/backtest-stats')
      .then((res) => (res.ok ? parseEncryptedResponse<typeof liveMeta>(res) : null))
      .then((data) => {
        if (data && data.totalCount) {
          setLiveMeta(data);
        }
      })
      .catch(() => {});
  }, [isOpen]);

  const displayTotalCount = liveMeta?.totalCount || stats.totalCount;

  if (!isOpen) return null;

  const selectedCase =
    BACKTEST_CASES.find((c) => c.id === selectedCaseId) || BACKTEST_CASES[0];
  const gradeInfo = getScoreGradeInfo(selectedCase.finalScore);

  const eventBadgeStyle = (type: string) => {
    switch (type) {
      case '국가공시':
        return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
      case '보도자료':
        return 'border-sky-500/40 bg-sky-500/15 text-sky-300';
      case '커뮤니티':
        return 'border-amber-500/40 bg-amber-500/15 text-amber-300';
      case '공급·시황':
        return 'border-rose-500/40 bg-rose-500/15 text-rose-300';
      default:
        return 'border-slate-600 bg-slate-800 text-slate-300';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl border border-[#334155] bg-[#0F172A] shadow-2xl animate-fadeIn"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 모달 헤더 */}
        <div className="flex items-center justify-between gap-3 border-b border-[#334155] bg-[#1E293B] px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white">
                1,200건 백테스팅 신뢰도 검증 &amp; 책정 기준
              </h2>
              <p className="text-[11px] text-slate-400">
                동일 루브릭(30/30/20/20) 기준 분양 10년 전~분양 시점 시계열 검증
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

        {/* 상단 전환 탭 */}
        <div className="border-b border-[#334155] bg-[#1E293B]/60 px-4 py-2.5">
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-[#0F172A] p-1 border border-[#334155]">
            <button
              type="button"
              onClick={() => setActiveTab('pipeline')}
              className={`flex items-center justify-center gap-1 rounded-lg py-2 px-1 text-[11px] sm:text-xs font-semibold transition ${
                activeTab === 'pipeline'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">분석원리·신뢰</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('cohort')}
              className={`flex items-center justify-center gap-1 rounded-lg py-2 px-1 text-[11px] sm:text-xs font-semibold transition ${
                activeTab === 'cohort'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Database className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">검증 통계</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('backtest')}
              className={`flex items-center justify-center gap-1 rounded-lg py-2 px-1 text-[11px] sm:text-xs font-semibold transition ${
                activeTab === 'backtest'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <LineChartIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">유형별 궤적</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('rubric')}
              className={`flex items-center justify-center gap-1 rounded-lg py-2 px-1 text-[11px] sm:text-xs font-semibold transition ${
                activeTab === 'rubric'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">산정 루브릭</span>
            </button>
          </div>
        </div>

        {/* 스크롤 본문 */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {activeTab === 'pipeline' && (
            <div className="space-y-4">
              {/* 종합 신뢰성 안내 */}
              <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-emerald-300">
                    {CURRENT_RELIABILITY_OVERVIEW.headline}
                  </span>
                  <span className="rounded-full bg-emerald-500 px-2.5 py-0.5 text-[11px] font-extrabold text-slate-950">
                    최신 {RELIABILITY_UPDATE_LOG[0]?.version} 적용중
                  </span>
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  {CURRENT_RELIABILITY_OVERVIEW.accuracySummary}
                </p>
                <p className="text-[11px] text-sky-200/90 bg-[#0F172A]/70 rounded-xl p-2.5 border border-sky-500/20 leading-relaxed">
                  <strong>투명성 안내:</strong> {CURRENT_RELIABILITY_OVERVIEW.transparentNote}
                </p>
                {liveMeta?.supabaseConnected && (
                  <p className="text-[11px] text-emerald-300 font-semibold">
                    • Supabase 영구 DB 연결됨 · 사후 검증용 누적 추적 사업지{' '}
                    {(liveMeta.trackedRegionCount ?? 0).toLocaleString('ko-KR')}건 저장 중
                  </p>
                )}
              </div>

              {/* 6대 데이터 수집 및 점수 산출 파이프라인 */}
              <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 space-y-3">
                <h3 className="text-sm font-bold text-white">
                  점수 산출에 사용하는 실제 데이터 및 분석 과정 ({DATA_SOURCES_PIPELINE.length}단계)
                </h3>
                <div className="space-y-2.5">
                  {DATA_SOURCES_PIPELINE.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[#334155] bg-[#0F172A]/80 p-3 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">{item.title}</span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10px] font-bold border ${
                            item.reliabilityLevel === '공식 확정치'
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                              : item.reliabilityLevel === '실시간 검색'
                              ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                              : 'border-violet-500/40 bg-violet-500/15 text-violet-300'
                          }`}
                        >
                          {item.reliabilityLevel}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-400">
                        <span>출처: {item.sourceOrg}</span>
                        <span>· 주기: {item.syncCycle}</span>
                        <span>· 반영: {item.weightRole}</span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">{item.description}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* 신뢰도 보강 업데이트 이력 (자동 누적 표시) */}
              <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-white">
                    신뢰도 · 정확도 보강 업데이트 이력
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    총 {RELIABILITY_UPDATE_LOG.length}건 누적 반영
                  </span>
                </div>
                <div className="space-y-2.5">
                  {RELIABILITY_UPDATE_LOG.map((log) => (
                    <div
                      key={`${log.version}-${log.date}`}
                      className="rounded-xl border border-[#334155] bg-[#0F172A]/75 p-3 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-sky-300 tabular-nums">
                            {log.version}
                          </span>
                          <span className="text-xs font-bold text-white">{log.title}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                            {log.impactBadge}
                          </span>
                          <span className="text-[10px] text-slate-400 tabular-nums">{log.date}</span>
                        </div>
                      </div>
                      <ul className="space-y-1 text-[11px] text-slate-300 pl-1">
                        {log.items.map((bullet, idx) => (
                          <li key={idx} className="leading-snug">
                            • {bullet}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'cohort' && (
            <div className="space-y-4">
              {/* 코호트 안내 배너 */}
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-200 leading-relaxed">
                <span className="font-bold text-sky-300">
                  {stats.dataSourceMode === 'public_api'
                    ? '실제 청약홈 API 실데이터 검증 완료: '
                    : '검증 모델 안내 (실데이터 연동 대기): '}
                </span>
                {stats.dataSourceMode === 'public_api' ? (
                  <>
                    공공데이터포털(청약홈)에서 수집한 실제 과거 분양 단지{' '}
                    <strong>{displayTotalCount.toLocaleString('ko-KR')}건</strong>
                    {liveMeta?.incrementalCount
                      ? ` (최신 +${liveMeta.incrementalCount.toLocaleString('ko-KR')}건 자동 누적)`
                      : ''}
                    을 동일 루브릭(30/30/20/20)으로 채점하여 실제 청약 경쟁률·완판 여부와
                    대조한 결과이며, 매일 새벽 3시 최신 청약 결과가 자동 반영됩니다.
                  </>
                ) : (
                  <>
                    현재 표시된 수치는 시뮬레이션 벤치마크(1,200건) 결과입니다.{' '}
                    <code className="text-emerald-300">DATA_GO_KR_API_KEY</code>를 설정해{' '}
                    <code className="text-emerald-300">scripts/run-real-backtest.mjs</code>를
                    실행하면 실제 청약홈 1,000+ 단지 검증 데이터로 자동 전환됩니다.
                  </>
                )}
              </div>

              {/* 핵심 통계 지표 4종 */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
                <div className="rounded-xl border border-[#334155] bg-[#1E293B] p-3">
                  <span className="block text-[10px] text-slate-400">검증 표본 수</span>
                  <span className="text-xl font-extrabold text-white">
                    {displayTotalCount.toLocaleString('ko-KR')}건
                  </span>
                </div>
                <div className="rounded-xl border border-[#334155] bg-[#1E293B] p-3">
                  <span className="block text-[10px] text-slate-400">예측 정확도</span>
                  <span className="text-xl font-extrabold text-emerald-400">
                    {stats.overallAccuracy}%
                  </span>
                </div>
                <div className="rounded-xl border border-[#334155] bg-[#1E293B] p-3">
                  <span className="block text-[10px] text-slate-400">상관계수 (r)</span>
                  <span className="text-xl font-extrabold text-sky-400">
                    {stats.correlationR}
                  </span>
                </div>
                <div className="rounded-xl border border-[#334155] bg-[#1E293B] p-3">
                  <span className="block text-[10px] text-slate-400">분류 성능 (AUC)</span>
                  <span className="text-xl font-extrabold text-violet-400">
                    {stats.rocAuc}
                  </span>
                </div>
              </div>

              {/* 등급별 실제 완판율 차트 */}
              <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 space-y-2.5">
                <h3 className="text-sm font-bold text-white">
                  분양 시점 점수 구간별 실제 완판율 (%)
                </h3>
                <div className="h-52 w-full rounded-xl bg-[#0F172A]/80 p-2.5">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={stats.gradeBuckets}
                      margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                      <XAxis dataKey="gradeLabel" tick={{ fill: '#E2E8F0', fontSize: 11 }} />
                      <YAxis domain={[0, 100]} unit="%" tick={{ fill: '#94A3B8', fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0F172A',
                          borderColor: '#334155',
                          borderRadius: '10px',
                          fontSize: '12px',
                          color: '#F8FAFC',
                        }}
                        formatter={(value) => [`${value}%`, '실제 완판율']}
                      />
                      <Bar
                        dataKey="soldOutRate"
                        name="실제 완판율"
                        fill="#10B981"
                        radius={[6, 6, 0, 0]}
                        barSize={36}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] tabular-nums">
                  {stats.gradeBuckets.map((b) => (
                    <div
                      key={b.gradeLabel}
                      className="rounded-lg border border-[#334155] bg-[#0F172A] p-2"
                    >
                      <span className="font-bold text-white block">{b.gradeLabel}</span>
                      <span className="text-slate-400 block">{b.scoreRange}</span>
                      <span className="text-emerald-400 font-semibold">
                        완판 {b.soldOutRate}% ({b.soldOutCount}/{b.sampleCount})
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* 10년 전 ~ 분양 시점 1년 단위 평균 점수 궤적 */}
              <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 space-y-2.5">
                <h3 className="text-sm font-bold text-white">
                  10년 시계열(-10년 → 분양) 패턴별 평균 점수 궤적
                </h3>
                <div className="h-56 w-full rounded-xl bg-[#0F172A]/80 p-2.5">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={stats.avgFiveYearTrajectory}
                      margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                      <XAxis dataKey="stage" tick={{ fill: '#94A3B8', fontSize: 10 }} />
                      <YAxis domain={[20, 100]} tick={{ fill: '#94A3B8', fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0F172A',
                          borderColor: '#334155',
                          borderRadius: '10px',
                          fontSize: '12px',
                          color: '#F8FAFC',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px' }} />
                      <Line
                        type="monotone"
                        dataKey="soldOutAvg"
                        name="흥행완판 평균"
                        stroke="#10B981"
                        strokeWidth={2.5}
                      />
                      <Line
                        type="monotone"
                        dataKey="turnaroundAvg"
                        name="정책반전 평균"
                        stroke="#38BDF8"
                        strokeWidth={2.5}
                      />
                      <Line
                        type="monotone"
                        dataKey="unsoldAvg"
                        name="공급과잉미달 평균"
                        stroke="#F43F5E"
                        strokeWidth={2.5}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* 보도자료·커뮤니티 여론 영향도 실데이터 검증 */}
              {stats.sentimentImpactStats && stats.sentimentImpactStats.length > 0 && (
                <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 space-y-2.5">
                  <h3 className="text-sm font-bold text-white">
                    보도자료 · 커뮤니티 여론이 실제 청약 성적에 미치는 영향
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    실제 {stats.totalCount.toLocaleString('ko-KR')}건 분석 결과, 보도자료·커뮤니티
                    여론이 우호적일수록 1순위 마감률이 뚜렷하게 상승합니다.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 tabular-nums">
                    {stats.sentimentImpactStats.map((s, idx) => (
                      <div
                        key={s.label}
                        className={`rounded-xl border p-3 space-y-1 ${
                          idx === 0
                            ? 'border-emerald-500/40 bg-emerald-500/10'
                            : idx === 1
                            ? 'border-slate-600 bg-[#0F172A]'
                            : 'border-rose-500/40 bg-rose-500/10'
                        }`}
                      >
                        <span className="text-xs font-bold text-white block">{s.label}</span>
                        <span className="text-lg font-extrabold text-emerald-400 block">
                          마감률 {s.soldOutRate}%
                        </span>
                        <span className="text-[11px] text-slate-300 block">
                          평균 경쟁률 {s.avgCompetitionRate}:1 ({s.sampleCount.toLocaleString('ko-KR')}건)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'backtest' && (
            <>
              {/* 사례 선택 칩 */}
              <div className="space-y-2">
                <span className="text-[11px] font-semibold text-slate-400">
                  대표 유형별 시계열 사례 (4가지 패턴)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {BACKTEST_CASES.map((item) => {
                    const active = item.id === selectedCase.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedCaseId(item.id)}
                        className={`rounded-xl border p-3 text-left transition ${
                          active
                            ? 'border-emerald-500 bg-emerald-500/10 shadow-sm'
                            : 'border-[#334155] bg-[#1E293B]/70 hover:border-slate-500'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              item.categoryType === 'success'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : item.categoryType === 'turnaround'
                                ? 'bg-sky-500/20 text-sky-300'
                                : item.categoryType === 'fail'
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {item.categoryBadge}
                          </span>
                          <span className="text-xs font-extrabold text-slate-200 tabular-nums">
                            최종 {item.finalScore}점
                          </span>
                        </div>
                        <p className="text-xs font-bold text-white truncate">
                          {item.regionName}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {item.projectLabel}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 선택된 사례 요약 & 실제 결과 비교 카드 */}
              <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-white">
                      {selectedCase.regionName}
                    </h3>
                    <p className="text-xs text-slate-400">{selectedCase.projectLabel}</p>
                  </div>
                  <span
                    className={`rounded-xl border px-2.5 py-1 text-xs font-bold tabular-nums ${gradeInfo.bgClass} ${gradeInfo.borderClass} ${gradeInfo.colorClass}`}
                  >
                    분양 시점 {selectedCase.finalScore}점 ({selectedCase.finalGrade})
                  </span>
                </div>

                <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-sky-300">
                    <Award className="h-3.5 w-3.5" />
                    <span>실제 분양 · 청약 결과</span>
                  </div>
                  <p className="text-xs text-slate-100 leading-relaxed font-medium">
                    {selectedCase.actualOutcome}
                  </p>
                </div>

                <div className="h-56 w-full rounded-xl border border-[#334155] bg-[#0F172A]/80 p-2.5">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={selectedCase.timeline}
                      margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                      <XAxis dataKey="stage" tick={{ fill: '#94A3B8', fontSize: 10 }} />
                      <YAxis domain={[0, 100]} tick={{ fill: '#94A3B8', fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0F172A',
                          borderColor: '#334155',
                          borderRadius: '10px',
                          fontSize: '12px',
                          color: '#F8FAFC',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                      <Line
                        type="monotone"
                        dataKey="totalScore"
                        name="종합(100)"
                        stroke="#10B981"
                        strokeWidth={3}
                        dot={{ r: 4, fill: '#10B981' }}
                      />
                      <Line
                        type="monotone"
                        dataKey="locationInfra"
                        name="입지(30)"
                        stroke="#38BDF8"
                        strokeWidth={1.5}
                      />
                      <Line
                        type="monotone"
                        dataKey="policyDev"
                        name="정책(20)"
                        stroke="#A78BFA"
                        strokeWidth={1.5}
                      />
                      <Line
                        type="monotone"
                        dataKey="sentimentMomentum"
                        name="심리(20)"
                        stroke="#F59E0B"
                        strokeWidth={1.5}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>

                <div className="space-y-2 pt-1">
                  {selectedCase.timeline.map((pt, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-[#334155] bg-[#0F172A]/80 p-3 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-white">{pt.stage}</span>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${eventBadgeStyle(
                              pt.eventType
                            )}`}
                          >
                            {pt.eventType}
                          </span>
                        </div>
                        <span className="text-xs font-extrabold text-emerald-400 tabular-nums">
                          {pt.totalScore}점
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {pt.eventDescription}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {activeTab === 'rubric' && (
            <div className="space-y-4">
              {/* 모든 가중치 산정 근거 및 신뢰도 투명성 섹션 */}
              <div className="rounded-2xl border border-sky-500/40 bg-[#1E293B] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-white">
                      전체 가중치 산정 근거 및 신뢰도 투명성 공개
                    </h3>
                    <p className="text-[11px] text-slate-300 mt-0.5">
                      각 가점·감점이 과거 통계 기반인지, 공식 API 실측인지, 실무 설계 규칙(휴리스틱)인지 투명하게 구분해 표기합니다.
                    </p>
                  </div>
                </div>
                <div className="space-y-2.5">
                  {WEIGHT_RATIONALES.map((w) => (
                    <div
                      key={w.id}
                      className="rounded-xl border border-[#334155] bg-[#0F172A]/85 p-3 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">{w.factorName}</span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md border border-slate-600 bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-200 tabular-nums">
                            {w.weightRange}
                          </span>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                              w.basisType === '과거 통계 기반'
                                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                : w.basisType === '공식 API 실측 + 실무 규칙'
                                ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                                : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {w.basisType}
                          </span>
                        </div>
                      </div>
                      <p className="text-[11px] text-emerald-300/90 font-semibold">
                        적용 범위: {w.appliedScope}
                      </p>
                      <p className="text-xs text-slate-300 leading-relaxed">{w.rationale}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 space-y-3">
                <h3 className="text-sm font-bold text-white">
                  백테스팅 기반 등급별 분양 성공 상관관계
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {GRADE_CORRELATION_SUMMARY.map((g) => (
                    <div
                      key={g.grade}
                      className={`rounded-xl border p-3 space-y-1 ${g.color}`}
                    >
                      <span className="text-xs font-bold block">{g.grade}</span>
                      <p className="text-xs font-semibold text-white">{g.rate}</p>
                      <p className="text-[11px] text-slate-300 leading-snug">{g.desc}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                {SCORING_METHODOLOGY.map((rubric) => (
                  <div
                    key={rubric.category}
                    className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">{rubric.category}</span>
                      <span className="rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-xs font-bold text-emerald-400 tabular-nums">
                        기본 {rubric.maxScore}점 ({rubric.weightPercent}%)
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 bg-[#0F172A] rounded-lg p-2.5 border border-slate-800">
                      <CheckCircle2 className="inline h-3.5 w-3.5 text-sky-400 mr-1.5 -mt-0.5" />
                      {rubric.coreQuestion}
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="space-y-1.5">
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
                          <PlusCircle className="h-3.5 w-3.5" />
                          가점 요인
                        </span>
                        <ul className="space-y-1 text-[11px] text-slate-300">
                          {rubric.plusFactors.map((p, i) => (
                            <li key={i} className="leading-relaxed">
                              • {p}
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="space-y-1.5">
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-400">
                          <MinusCircle className="h-3.5 w-3.5" />
                          감점 요인
                        </span>
                        <ul className="space-y-1 text-[11px] text-slate-300">
                          {rubric.minusFactors.map((m, i) => (
                            <li key={i} className="leading-relaxed">
                              • {m}
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
