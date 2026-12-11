'use client';

import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Lightbulb,
  MessageSquareHeart,
  ShieldAlert,
  Train,
} from 'lucide-react';
import { formatKoreanPrice } from '@/lib/scoring';
import { RegionAnalysisResult } from '@/types/analysis';

interface DetailTabsProps {
  data: RegionAnalysisResult;
}

type TabKey = 'infra' | 'market' | 'strategy';

const SENTIMENT_COLORS = ['#10B981', '#64748B', '#F43F5E'];

/**
 * 모바일 Sticky 네비게이션 기반 3대 상세 분석 탭
 */
export default function DetailTabs({ data }: DetailTabsProps) {
  const [activeTab, setActiveTab] = useState<TabKey>('infra');
  const [openAnnouncementIdx, setOpenAnnouncementIdx] = useState<number | null>(0);

  const sentimentData = [
    { name: '긍정', value: data.tab3Strategy.sentiment.positive },
    { name: '중립', value: data.tab3Strategy.sentiment.neutral },
    { name: '부정', value: data.tab3Strategy.sentiment.negative },
  ];

  const tabs: Array<{ key: TabKey; label: string; icon: typeof FileText }> = [
    { key: 'infra', label: '공고·인프라', icon: Train },
    { key: 'market', label: '시장·수급', icon: BarChart3 },
    { key: 'strategy', label: '심리·전략', icon: MessageSquareHeart },
  ];

  return (
    <section className="space-y-4">
      {/* 모바일 Sticky 탭 네비게이션 (큰 버튼) */}
      <div className="sticky top-2 z-20 rounded-2xl border border-[#475569] bg-[#0F172A]/95 p-1.5 backdrop-blur-md shadow-lg">
        <div className="grid grid-cols-3 gap-1.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`min-h-[46px] flex items-center justify-center gap-1 rounded-xl py-2.5 px-1.5 text-xs sm:text-sm font-bold whitespace-nowrap transition ${
                  active
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 탭 1: 정부·지자체 공고 & 미래 인프라 */}
      {activeTab === 'infra' && (
        <div className="space-y-4">
          {/* 브이월드 공간정보 API 실측 용도지역 & 시설 직선거리 */}
          {data.officialData?.vworldLandInfo && (
            <div className="rounded-2xl border border-sky-500/40 bg-sky-500/10 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-sky-300">
                  국토부 브이월드(V-World) 공간정보 API 직접 실측 결과
                </span>
                <span className="text-[11px] text-slate-300 tabular-nums">
                  {data.officialData.vworldLandInfo.address} ({data.officialData.vworldLandInfo.lat},{' '}
                  {data.officialData.vworldLandInfo.lng})
                </span>
              </div>

              {data.officialData.vworldLandInfo.landUseZones.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-300">확인된 용도지역:</span>
                  {data.officialData.vworldLandInfo.landUseZones.map((zone, i) => (
                    <span
                      key={i}
                      className="rounded-lg border border-sky-400/40 bg-[#0F172A]/80 px-2 py-0.5 text-[11px] font-bold text-sky-200"
                    >
                      {zone}
                    </span>
                  ))}
                </div>
              )}

              {data.officialData.vworldLandInfo.officialLandPricePerPyeongManwon && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-300">개별공시지가:</span>
                  <span className="rounded-lg border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-200 tabular-nums">
                    평당 약 {data.officialData.vworldLandInfo.officialLandPricePerPyeongManwon.toLocaleString('ko-KR')}만 원
                    {data.officialData.vworldLandInfo.officialLandPricePerSqm
                      ? ` (${data.officialData.vworldLandInfo.officialLandPricePerSqm.toLocaleString('ko-KR')}원/㎡)`
                      : ''}
                  </span>
                </div>
              )}

              {data.officialData.vworldLandInfo.regulatoryAlerts && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-300">인허가 규제 점검:</span>
                  {data.officialData.vworldLandInfo.regulatoryAlerts.length > 0 ? (
                    data.officialData.vworldLandInfo.regulatoryAlerts.map((alert, i) => (
                      <span
                        key={i}
                        className="rounded-lg border border-rose-500/50 bg-rose-500/20 px-2 py-0.5 text-[11px] font-bold text-rose-200"
                      >
                        ⚠️ {alert}
                      </span>
                    ))
                  ) : (
                    <span className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                      개발제한구역·상수원·군사보호구역 미검출
                    </span>
                  )}
                </div>
              )}

              {data.officialData.vworldLandInfo.nearbyMeasuredFacilities.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {data.officialData.vworldLandInfo.nearbyMeasuredFacilities.map((fac, idx) => (
                    <span
                      key={idx}
                      className={`rounded-lg border px-2 py-1 text-[11px] font-semibold tabular-nums ${
                        fac.category === '기피시설'
                          ? 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                          : 'border-emerald-500/30 bg-[#0F172A]/80 text-emerald-200'
                      }`}
                    >
                      {fac.name} ·{' '}
                      {fac.distanceMeters >= 1000
                        ? `${(fac.distanceMeters / 1000).toFixed(2)}km`
                        : `${fac.distanceMeters}m`}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 지자체 공고 타임라인 아코디언 */}
          <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-white">
                정부·지자체 주요 공고 및 개발 타임라인
              </h3>
            </div>

            <div className="space-y-2.5">
              {data.tab1Infra.announcements.map((item, idx) => {
                const isOpen = openAnnouncementIdx === idx;
                const impactBadge =
                  item.impact === '긍정'
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                    : item.impact === '부정'
                    ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                    : 'bg-slate-700/50 text-slate-300 border-slate-600';

                return (
                  <div
                    key={idx}
                    className="rounded-xl border border-[#334155] bg-[#0F172A]/80 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenAnnouncementIdx(isOpen ? null : idx)}
                      className="w-full p-3.5 text-left flex items-start justify-between gap-2"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="text-slate-400 tabular-nums">{item.date}</span>
                          <span className="text-slate-600">·</span>
                          <span className="font-medium text-sky-400">{item.source}</span>
                          <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-slate-300">
                            {item.status}
                          </span>
                          <span className={`rounded-md border px-1.5 py-0.5 ${impactBadge}`}>
                            {item.impact}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm font-semibold text-slate-100 leading-snug">
                          {item.title}
                        </p>
                      </div>
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-slate-400 mt-1" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 mt-1" />
                      )}
                    </button>

                    {isOpen && (
                      <div className="px-3.5 pb-3.5 pt-1 text-xs leading-relaxed text-slate-300 border-t border-slate-800/80">
                        {item.summary}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 미래 인프라 추진 현황 */}
          <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Train className="h-4 w-4 text-sky-400" />
              <h3 className="text-sm font-bold text-white">핵심 인프라 추진 현황</h3>
            </div>

            <div className="grid grid-cols-1 gap-3">
              {data.tab1Infra.infraItems.map((infra, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[#334155] bg-[#0F172A]/80 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="shrink-0 rounded-md bg-sky-500/15 border border-sky-500/30 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                        {infra.category}
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-slate-100 truncate">
                        {infra.name}
                      </span>
                    </div>
                    <span className="shrink-0 text-xs font-bold text-emerald-400 tabular-nums">
                      {infra.progressPercent}%
                    </span>
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-400"
                      style={{ width: `${Math.min(100, Math.max(0, infra.progressPercent))}%` }}
                    />
                  </div>

                  <p className="text-[11px] font-medium text-amber-300/90">
                    일정: {infra.timeline}
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">{infra.description}</p>
                </div>
              ))}
            </div>
          </div>

          {/* 초등학교 신설·배정 및 학군 수용 진단 */}
          {data.schoolCapacity && (
            <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white">
                  초등학교 배정 · 신설 수용 진단
                </h3>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                    data.schoolCapacity.status === '양호'
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : data.schoolCapacity.status === '신설추진'
                      ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                      : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {data.schoolCapacity.status}
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {data.schoolCapacity.note}
              </p>
            </div>
          )}
        </div>
      )}

      {/* 탭 2: 부동산 시장 데이터 & 수급 비교 */}
      {activeTab === 'market' && (
        <div className="space-y-4">
          {/* 국토교통부 실거래가 API 직접 조회 확정 수치 + 전세가율 + 인구 추이 */}
          {(data.officialData?.aptTradeAvg84 || data.officialData?.populationTrend) && (
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 space-y-2.5">
              {data.officialData.aptTradeAvg84 && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="block text-[11px] font-bold text-emerald-300">
                      국토교통부 매매·전세 실거래가 Open API 직접 조회 확정치
                    </span>
                    <p className="text-xs text-slate-200 mt-0.5">
                      {data.officialData.sourceLabel} · 최근 거래 {data.officialData.aptTradeCount}건
                      {data.officialData.aptJeonseAvg84
                        ? ` · 전세 ${
                            data.propertyType === 'villa'
                              ? '59㎡'
                              : data.propertyType === 'officetel'
                              ? '오피스텔'
                              : '84㎡'
                          } ${formatKoreanPrice(data.officialData.aptJeonseAvg84)}`
                        : ''}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="block text-lg font-extrabold text-white">
                      {data.officialData.landAvgPerPyeongManwon
                        ? `토지 평당 ${data.officialData.landAvgPerPyeongManwon.toLocaleString('ko-KR')}만`
                        : `매매 ${formatKoreanPrice(data.officialData.aptTradeAvg84)}`}
                    </span>
                    {data.officialData.jeonseRatioPercent != null && (
                      <span className="text-xs font-bold text-amber-300">
                        실제 전세가율 {data.officialData.jeonseRatioPercent}%
                      </span>
                    )}
                    {(data.officialData.tradeVolumeChangePercent != null ||
                      data.officialData.aging20PlusRatioPercent != null) && (
                      <div className="flex flex-wrap justify-end gap-1 mt-1">
                        {data.officialData.tradeVolumeChangePercent != null && (
                          <span className="rounded bg-[#0F172A] px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                            거래량 {data.officialData.tradeVolumeChangePercent >= 0 ? `+${data.officialData.tradeVolumeChangePercent}` : data.officialData.tradeVolumeChangePercent}%
                          </span>
                        )}
                        {data.officialData.aging20PlusRatioPercent != null && (
                          <span className="rounded bg-[#0F172A] px-1.5 py-0.5 text-[10px] font-semibold text-violet-300">
                            20년+ 노후 {data.officialData.aging20PlusRatioPercent}%
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {data.officialData.populationTrend && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-200 pt-1 border-t border-emerald-500/20">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold border ${
                      data.officialData.populationTrend.status === '유입'
                        ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                        : data.officialData.populationTrend.status === '유출'
                        ? 'border-rose-400/40 bg-rose-500/20 text-rose-200'
                        : 'border-slate-500/40 bg-slate-700/40 text-slate-300'
                    }`}
                  >
                    인구 순이동: {data.officialData.populationTrend.status}
                  </span>
                  <span className="text-[11px] text-slate-300">
                    {data.officialData.populationTrend.note}
                  </span>
                </div>
              )}

              {(data.officialData.futureIndicators ||
                data.officialData.vworldLandInfo?.urbanPlanSummary) && (
                <div className="rounded-xl bg-[#0F172A]/75 border border-sky-500/30 p-2.5 space-y-1.5">
                  <span className="block text-[11px] font-bold text-sky-300">
                    5대 미래가치 선행지표 공식 API 실측 현황
                  </span>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    {data.officialData.vworldLandInfo?.urbanPlanSummary && (
                      <span className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-emerald-200 font-semibold">
                        도시계획 고시:{' '}
                        {data.officialData.vworldLandInfo.urbanPlanSummary.highlights
                          .slice(0, 2)
                          .join(', ')}
                      </span>
                    )}
                    {data.officialData.futureIndicators?.recentPermitCount != null && (
                      <span className="rounded-md border border-cyan-400/40 bg-cyan-500/15 px-2 py-0.5 text-cyan-200 font-semibold">
                        건축HUB 인허가 {data.officialData.futureIndicators.recentPermitCount}건 (
                        {data.officialData.futureIndicators.supplyPressureStatus || '보통'})
                      </span>
                    )}
                    {data.officialData.futureIndicators?.unsoldHousingNote && (
                      <span className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-amber-200 font-semibold">
                        {data.officialData.futureIndicators.unsoldHousingNote}
                      </span>
                    )}
                    {data.officialData.futureIndicators?.factoryRegistryNote && (
                      <span className="rounded-md border border-violet-400/40 bg-violet-500/15 px-2 py-0.5 text-violet-200 font-semibold">
                        {data.officialData.futureIndicators.factoryRegistryNote}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {data.officialData.onbidAuction && (
                <div className="rounded-xl bg-[#0F172A]/80 border border-amber-500/35 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-amber-300">
                      캠코 온비드 공매 감정평가 · 최저입찰가 기준 (거품 제거 지표)
                    </span>
                    {data.officialData.onbidAuction.sourceStatus === 'not_subscribed' && (
                      <a
                        href="https://www.data.go.kr/data/15000845/openapi.do"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-semibold text-sky-300 underline hover:text-sky-200"
                      >
                        공공데이터포털 온비드 API 활용신청 →
                      </a>
                    )}
                  </div>
                  <p className="text-xs text-slate-200">
                    {data.officialData.onbidAuction.summaryNote}
                  </p>
                  {data.officialData.onbidAuction.sampleCount > 0 && (
                    <>
                      <div className="flex flex-wrap gap-2 text-[11px]">
                        <span className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-amber-200 font-semibold tabular-nums">
                          감정가 대비 최저가율 {data.officialData.onbidAuction.avgMinBidRatePercent}%
                        </span>
                        <span className="rounded-md border border-slate-600 bg-slate-800/80 px-2 py-0.5 text-slate-200 font-semibold tabular-nums">
                          평균 유찰 {data.officialData.onbidAuction.avgFailedCount}회
                        </span>
                        {data.officialData.onbidAuction.appraisalPricePerPyeong != null && (
                          <span className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-emerald-200 font-semibold tabular-nums">
                            공매 감정가 평당 {data.officialData.onbidAuction.appraisalPricePerPyeong.toLocaleString('ko-KR')}만 원
                            {data.officialData.onbidAuction.minBidPricePerPyeong != null
                              ? ` (최저가 평당 ${data.officialData.onbidAuction.minBidPricePerPyeong.toLocaleString('ko-KR')}만 원)`
                              : ''}
                          </span>
                        )}
                      </div>
                      {data.officialData.onbidAuction.sampleItems.length > 0 && (
                        <div className="space-y-1 pt-1">
                          {data.officialData.onbidAuction.sampleItems.map((item, idx) => (
                            <div
                              key={`${item.name}-${idx}`}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 text-[11px]"
                            >
                              <span className="font-medium text-slate-200 truncate max-w-[240px]">
                                {item.name} {item.address ? `(${item.address})` : ''}
                              </span>
                              <span className="text-amber-200 font-semibold tabular-nums">
                                감정 {item.appraisalManwon.toLocaleString('ko-KR')}만 · 최저{' '}
                                {item.minBidManwon.toLocaleString('ko-KR')}만 ({item.minBidRatePercent}%, 유찰{' '}
                                {item.failedCount}회)
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {data.officialData.deterministicNotes &&
                data.officialData.deterministicNotes.length > 0 && (
                  <div className="rounded-xl bg-[#0F172A]/70 border border-emerald-500/20 p-2.5 space-y-1">
                    <span className="block text-[10px] font-bold text-emerald-300">
                      공식 수치 기반 고정 채점 반영 내역 (AI 임의 판단 배제)
                    </span>
                    {data.officialData.deterministicNotes.map((note, idx) => (
                      <p key={idx} className="text-[11px] text-slate-300 leading-snug">
                        • {note}
                      </p>
                    ))}
                  </div>
                )}
            </div>
          )}

          {/* 행정구역 경계 밖 실질 경쟁 생활권 비교 */}
          {data.crossBorderCompetitors && data.crossBorderCompetitors.length > 0 && (
            <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 sm:p-5 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-white">
                  행정구역 경계 밖 실질 경쟁 생활권 비교
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  수요자가 실제로 함께 비교하는 인접 시·군 핵심 신도시·단지 가격입니다
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {data.crossBorderCompetitors.map((comp, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-[#334155] bg-[#0F172A]/80 p-3 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold text-sky-400">
                          {comp.regionName} ({comp.distanceNote})
                        </span>
                        <p className="text-xs font-bold text-white">{comp.complexName}</p>
                      </div>
                      <span className="shrink-0 text-xs font-extrabold text-amber-300 tabular-nums">
                        {formatKoreanPrice(comp.price84)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-snug">
                      {comp.competitiveness}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 인근 비교 단지 분양가/실거래가 */}
          <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 sm:p-5 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-white">
                인근 비교 단지 분양가 · 실거래가 &amp; 청약 경쟁률
              </h3>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                {data.tab2Market.recentCompetitionSummary}
              </p>
            </div>

            <div className="space-y-2.5">
              {data.tab2Market.nearbyComplexes.map((cx, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[#334155] bg-[#0F172A]/80 p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs sm:text-sm font-bold text-slate-100">{cx.name}</p>
                      <p className="text-[11px] text-slate-400">{cx.location}</p>
                    </div>
                    <span className="shrink-0 rounded-full border border-slate-600 bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                      {cx.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-800 text-xs">
                    <div>
                      <span className="block text-[10px] text-slate-400">
                        {data.propertyType === 'villa'
                          ? '전용 59㎡ 기준'
                          : data.propertyType === 'officetel'
                          ? '오피스텔 기준'
                          : !data.propertyType ||
                            data.propertyType === 'apt_large' ||
                            data.propertyType === 'apt_small'
                          ? '전용 84㎡'
                          : '기준 매각·분양가'}
                      </span>
                      <span className="font-bold text-emerald-400 tabular-nums">
                        {formatKoreanPrice(cx.price84)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400">전용 59㎡</span>
                      <span className="font-semibold text-slate-200 tabular-nums">
                        {formatKoreanPrice(cx.price59)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-400">경쟁률/동향</span>
                      <span className="font-medium text-amber-300">{cx.competitionRate}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 향후 3년 입주 물량 vs 적정 수요 차트 */}
          <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">향후 3년 연도별 입주 물량 vs 적정 수요</h3>
            <div className="h-56 w-full rounded-xl border border-[#334155] bg-[#0F172A]/70 p-2.5">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.tab2Market.supplyForecast}
                  margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                  <XAxis dataKey="year" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      borderColor: '#334155',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#F8FAFC',
                    }}
                    formatter={(value) => [`${Number(value).toLocaleString('ko-KR')}세대`]}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar
                    dataKey="households"
                    name="입주 예정(세대)"
                    fill="#F59E0B"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="appropriateDemand"
                    name="적정 수요(세대)"
                    fill="#10B981"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 시/군 단위 미분양 물량 추이 차트 */}
          <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">시·군 단위 미분양 물량 추이</h3>
            <div className="h-48 w-full rounded-xl border border-[#334155] bg-[#0F172A]/70 p-2.5">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={data.tab2Market.unsoldStats}
                  margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="unsoldGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#F43F5E" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#F43F5E" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                  <XAxis dataKey="period" tick={{ fill: '#94A3B8', fontSize: 10 }} />
                  <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      borderColor: '#334155',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: '#F8FAFC',
                    }}
                    formatter={(value) => [`${Number(value).toLocaleString('ko-KR')}세대`, '미분양']}
                  />
                  <Area
                    type="monotone"
                    dataKey="count"
                    stroke="#F43F5E"
                    strokeWidth={2}
                    fill="url(#unsoldGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* 초등학교 신설·배정 및 학군 수용 진단 */}
          {data.schoolCapacity && (
            <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white">
                  초등학교 배정 · 신설 수용 진단
                </h3>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                    data.schoolCapacity.status === '양호'
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : data.schoolCapacity.status === '신설추진'
                      ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                      : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {data.schoolCapacity.status}
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {data.schoolCapacity.note}
              </p>
            </div>
          )}
        </div>
      )}

      {/* 탭 3: 시장 심리 & 사업성 전략 제언 */}
      {activeTab === 'strategy' && (
        <div className="space-y-4">
          {/* 심리 분포 도넛 차트 & 키워드 태그 */}
          <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 sm:p-5 space-y-4">
            <h3 className="text-sm font-bold text-white">실시간 뉴스·커뮤니티 시장 심리 분석</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={sentimentData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={44}
                      outerRadius={68}
                      paddingAngle={3}
                    >
                      {sentimentData.map((entry, idx) => (
                        <Cell key={entry.name} fill={SENTIMENT_COLORS[idx % SENTIMENT_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        borderColor: '#334155',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: '#F8FAFC',
                      }}
                      formatter={(value) => [`${value}%`]}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-300">핵심 여론 키워드</span>
                <div className="flex flex-wrap gap-1.5">
                  {data.tab3Strategy.keywords.map((kw, idx) => {
                    const toneStyle =
                      kw.tone === 'positive'
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : kw.tone === 'negative'
                        ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                        : 'border-slate-600 bg-slate-800 text-slate-300';
                    return (
                      <span
                        key={idx}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${toneStyle}`}
                      >
                        #{kw.text}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* 핵심 기회 요인 vs 리스크 요인 2단 비교 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl border border-emerald-500/30 bg-[#1E293B] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                <h4 className="text-xs font-bold">핵심 기회 요인 (Opportunity)</h4>
              </div>
              <ul className="space-y-2 text-xs text-slate-300 leading-relaxed">
                {data.tab3Strategy.opportunities.map((op, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                    <span>{op}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-rose-500/30 bg-[#1E293B] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-rose-400">
                <ShieldAlert className="h-4 w-4" />
                <h4 className="text-xs font-bold">핵심 리스크 요인 (Risk)</h4>
              </div>
              <ul className="space-y-2 text-xs text-slate-300 leading-relaxed">
                {data.tab3Strategy.risks.map((rk, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                    <span>{rk}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* 사업성 제언 박스 */}
          <div className="rounded-2xl border border-amber-500/40 bg-gradient-to-br from-[#1E293B] to-[#0F172A] p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2 text-amber-400">
              <Lightbulb className="h-4 w-4" />
              <h3 className="text-sm font-bold">AI 사업성 · 분양 전략 제언</h3>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="rounded-xl border border-[#334155] bg-[#0F172A]/80 p-3">
                <span className="block font-bold text-emerald-400 mb-1">1. 권장 분양가 밴드</span>
                <p className="text-slate-200 leading-relaxed">
                  {data.tab3Strategy.strategy.recommendedPriceBand}
                </p>
              </div>
              <div className="rounded-xl border border-[#334155] bg-[#0F172A]/80 p-3">
                <span className="block font-bold text-sky-400 mb-1">2. 최적 분양 타이밍</span>
                <p className="text-slate-200 leading-relaxed">
                  {data.tab3Strategy.strategy.optimalTiming}
                </p>
              </div>
              <div className="rounded-xl border border-[#334155] bg-[#0F172A]/80 p-3">
                <span className="block font-bold text-amber-400 mb-1">
                  3. 금융 · 상품 특화 조건
                </span>
                <p className="text-slate-200 leading-relaxed">
                  {data.tab3Strategy.strategy.productAndFinance}
                </p>
              </div>
            </div>
          </div>

          {/* 초등학교 신설·배정 및 학군 수용 진단 */}
          {data.schoolCapacity && (
            <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white">
                  초등학교 배정 · 신설 수용 진단
                </h3>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                    data.schoolCapacity.status === '양호'
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : data.schoolCapacity.status === '신설추진'
                      ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                      : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {data.schoolCapacity.status}
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {data.schoolCapacity.note}
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
