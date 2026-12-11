'use client';

import { useState, type ReactNode } from 'react';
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
  Building,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  FileText,
  Gavel,
  GraduationCap,
  Layers,
  Lightbulb,
  MapPin,
  MessageSquareHeart,
  ShieldAlert,
  Sparkles,
  Train,
  TrendingUp,
} from 'lucide-react';
import { formatKoreanPrice } from '@/lib/scoring';
import { RegionAnalysisResult } from '@/types/analysis';

interface DetailTabsProps {
  data: RegionAnalysisResult;
}

type TabKey = 'infra' | 'market' | 'strategy';

const SENTIMENT_COLORS = ['#10B981', '#64748B', '#F43F5E'];

interface AccordionCardProps {
  title: string;
  badge?: string;
  badgeTone?: 'emerald' | 'sky' | 'amber' | 'rose' | 'slate' | 'violet';
  icon?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}

function AccordionCard({
  title,
  badge,
  badgeTone = 'slate',
  icon,
  defaultOpen = false,
  children,
}: AccordionCardProps) {
  const [open, setOpen] = useState(defaultOpen);

  const badgeStyleMap = {
    emerald: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
    sky: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
    amber: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
    rose: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
    violet: 'border-violet-500/40 bg-violet-500/15 text-violet-300',
    slate: 'border-slate-600 bg-slate-800 text-slate-300',
  };

  return (
    <div className="rounded-2xl border border-[#334155] bg-[#1E293B] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 px-4 py-3.5 text-left"
      >
        <div className="flex items-center gap-2 min-w-0">
          {icon}
          <span className="text-xs sm:text-sm font-bold text-white truncate">{title}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {badge && (
            <span
              className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold tabular-nums ${badgeStyleMap[badgeTone]}`}
            >
              {badge}
            </span>
          )}
          {open ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </div>
      </button>

      {open && (
        <div className="px-4 pb-4 pt-2 border-t border-slate-800 space-y-3 animate-fadeIn">
          {children}
        </div>
      )}
    </div>
  );
}

/**
 * 핵심 숫자 4개 요약 그리드 + 접이식 아코디언 기반 상세 분석 탭
 */
export default function DetailTabs({ data }: DetailTabsProps) {
  const [activeTab, setActiveTab] = useState<TabKey>('infra');
  const [openAnnouncementIdx, setOpenAnnouncementIdx] = useState<number | null>(null);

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

  // 상단 4대 핵심 지표 계산
  const tradePriceDisplay = data.officialData?.landAvgPerPyeongManwon
    ? `평당 ${data.officialData.landAvgPerPyeongManwon.toLocaleString('ko-KR')}만`
    : data.officialData?.aptTradeAvg84
    ? formatKoreanPrice(data.officialData.aptTradeAvg84)
    : data.tab2Market.nearbyComplexes[0]?.price84
    ? formatKoreanPrice(data.tab2Market.nearbyComplexes[0].price84)
    : '집계중';

  const jeonseRatioDisplay =
    data.officialData?.jeonseRatioPercent != null
      ? `${data.officialData.jeonseRatioPercent}%`
      : '—';

  const onbidRateDisplay =
    data.officialData?.onbidAuction && data.officialData.onbidAuction.sampleCount > 0
      ? `${data.officialData.onbidAuction.avgMinBidRatePercent}%`
      : '—';

  const landZoneDisplay =
    data.officialData?.vworldLandInfo?.landUseZones?.[0] || '상세지번 필요';

  return (
    <section className="space-y-3">
      {/* 상단 핵심 숫자 4개 요약 그리드 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="rounded-xl border border-[#334155] bg-[#1E293B] p-3">
          <span className="block text-[11px] font-semibold text-slate-400">실거래 시세</span>
          <span className="mt-0.5 block text-sm sm:text-base font-extrabold text-emerald-400 tabular-nums truncate">
            {tradePriceDisplay}
          </span>
        </div>
        <div className="rounded-xl border border-[#334155] bg-[#1E293B] p-3">
          <span className="block text-[11px] font-semibold text-slate-400">전세가율</span>
          <span className="mt-0.5 block text-sm sm:text-base font-extrabold text-sky-400 tabular-nums">
            {jeonseRatioDisplay}
          </span>
        </div>
        <div className="rounded-xl border border-[#334155] bg-[#1E293B] p-3">
          <span className="block text-[11px] font-semibold text-slate-400">공매 최저가율</span>
          <span className="mt-0.5 block text-sm sm:text-base font-extrabold text-amber-400 tabular-nums">
            {onbidRateDisplay}
          </span>
        </div>
        <div className="rounded-xl border border-[#334155] bg-[#1E293B] p-3">
          <span className="block text-[11px] font-semibold text-slate-400">용도지역</span>
          <span className="mt-0.5 block text-xs sm:text-sm font-extrabold text-violet-300 truncate">
            {landZoneDisplay}
          </span>
        </div>
      </div>

      {/* 세그먼트 3탭 네비게이션 */}
      <div className="sticky top-2 z-20 rounded-2xl border border-[#475569] bg-[#0F172A]/95 p-1 backdrop-blur-md shadow-lg">
        <div className="grid grid-cols-3 gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`min-h-[42px] flex items-center justify-center gap-1 rounded-xl py-2 px-1.5 text-xs sm:text-sm font-bold whitespace-nowrap transition ${
                  active
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 탭 1: 정부·지자체 공고 & 미래 인프라 */}
      {activeTab === 'infra' && (
        <div className="space-y-2.5">
          {/* 브이월드 공간정보 API 실측 용도지역 & 시설 직선거리 */}
          {data.officialData?.vworldLandInfo && (
            <AccordionCard
              title="브이월드 공간정보 · 주변 시설 거리"
              badge={`${data.officialData.vworldLandInfo.nearbyMeasuredFacilities.length}곳 실측`}
              badgeTone="sky"
              icon={<MapPin className="h-4 w-4 text-sky-400 shrink-0" />}
              defaultOpen
            >
              <p className="text-[11px] text-slate-400 tabular-nums">
                {data.officialData.vworldLandInfo.address} ({data.officialData.vworldLandInfo.lat},{' '}
                {data.officialData.vworldLandInfo.lng})
              </p>

              {data.officialData.vworldLandInfo.landUseZones.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-300">용도지역:</span>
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
                    평당 약{' '}
                    {data.officialData.vworldLandInfo.officialLandPricePerPyeongManwon.toLocaleString(
                      'ko-KR'
                    )}
                    만 원
                    {data.officialData.vworldLandInfo.officialLandPricePerSqm
                      ? ` (${data.officialData.vworldLandInfo.officialLandPricePerSqm.toLocaleString('ko-KR')}원/㎡)`
                      : ''}
                  </span>
                </div>
              )}

              {data.officialData.vworldLandInfo.regulatoryAlerts && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-300">규제 점검:</span>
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
                      개발제한·상수원·군사보호 미검출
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
            </AccordionCard>
          )}

          {/* 정부·지자체 공고 타임라인 */}
          <AccordionCard
            title="정부·지자체 주요 공고 타임라인"
            badge={`${data.tab1Infra.announcements.length}건`}
            badgeTone="emerald"
            icon={<FileText className="h-4 w-4 text-emerald-400 shrink-0" />}
          >
            <div className="space-y-2">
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
                      className="w-full p-3 text-left flex items-start justify-between gap-2"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="text-slate-400 tabular-nums">{item.date}</span>
                          <span className="text-slate-600">·</span>
                          <span className="font-medium text-sky-400">{item.source}</span>
                          <span className={`rounded border px-1.5 py-0.5 ${impactBadge}`}>
                            {item.impact}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-slate-100 leading-snug">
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
                      <div className="px-3 pb-3 pt-1 text-xs leading-relaxed text-slate-300 border-t border-slate-800/80">
                        {item.summary}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </AccordionCard>

          {/* 핵심 인프라 추진 현황 */}
          <AccordionCard
            title="핵심 인프라 추진 현황"
            badge={`${data.tab1Infra.infraItems.length}건`}
            badgeTone="sky"
            icon={<Train className="h-4 w-4 text-sky-400 shrink-0" />}
          >
            <div className="space-y-2.5">
              {data.tab1Infra.infraItems.map((infra, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[#334155] bg-[#0F172A]/80 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="shrink-0 rounded bg-sky-500/15 border border-sky-500/30 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                        {infra.category}
                      </span>
                      <span className="text-xs font-bold text-slate-100 truncate">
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
          </AccordionCard>

          {/* 초등학교 신설·배정 및 학군 수용 진단 */}
          {data.schoolCapacity && (
            <AccordionCard
              title="초등학교 배정 · 신설 수용 진단"
              badge={data.schoolCapacity.status}
              badgeTone={
                data.schoolCapacity.status === '양호'
                  ? 'emerald'
                  : data.schoolCapacity.status === '신설추진'
                  ? 'sky'
                  : 'amber'
              }
              icon={<GraduationCap className="h-4 w-4 text-emerald-400 shrink-0" />}
            >
              <p className="text-xs text-slate-300 leading-relaxed">
                {data.schoolCapacity.note}
              </p>
            </AccordionCard>
          )}
        </div>
      )}

      {/* 탭 2: 부동산 시장 데이터 & 수급 비교 */}
      {activeTab === 'market' && (
        <div className="space-y-2.5">
          {/* 국토부 실거래가 & 인구 추이 */}
          {(data.officialData?.aptTradeAvg84 || data.officialData?.populationTrend) && (
            <AccordionCard
              title="국토부 실거래가 · 인구 순이동"
              badge={
                data.officialData.aptTradeCount
                  ? `거래 ${data.officialData.aptTradeCount}건`
                  : '공식 API'
              }
              badgeTone="emerald"
              icon={<TrendingUp className="h-4 w-4 text-emerald-400 shrink-0" />}
              defaultOpen
            >
              {data.officialData.aptTradeAvg84 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0F172A]/80 border border-[#334155] p-3">
                  <div>
                    <span className="block text-[11px] font-bold text-emerald-300">
                      {data.officialData.sourceLabel}
                    </span>
                    <p className="text-xs text-slate-300 mt-0.5">
                      최근 거래 {data.officialData.aptTradeCount}건
                      {data.officialData.aptJeonseAvg84
                        ? ` · 전세 ${formatKoreanPrice(data.officialData.aptJeonseAvg84)}`
                        : ''}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="block text-base font-extrabold text-white">
                      {tradePriceDisplay}
                    </span>
                    <div className="flex flex-wrap justify-end gap-1 mt-1">
                      {data.officialData.tradeVolumeChangePercent != null && (
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                          거래량{' '}
                          {data.officialData.tradeVolumeChangePercent >= 0
                            ? `+${data.officialData.tradeVolumeChangePercent}`
                            : data.officialData.tradeVolumeChangePercent}
                          %
                        </span>
                      )}
                      {data.officialData.aging20PlusRatioPercent != null && (
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-violet-300">
                          20년+ 노후 {data.officialData.aging20PlusRatioPercent}%
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {data.officialData.populationTrend && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-200">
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
            </AccordionCard>
          )}

          {/* 5대 미래가치 선행지표 */}
          {(data.officialData?.futureIndicators ||
            data.officialData?.vworldLandInfo?.urbanPlanSummary) && (
            <AccordionCard
              title="5대 미래가치 선행지표 (인허가·미분양·도시계획)"
              badge={
                data.officialData.futureIndicators?.supplyPressureStatus || '공식 실측'
              }
              badgeTone="sky"
              icon={<Sparkles className="h-4 w-4 text-sky-400 shrink-0" />}
            >
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {data.officialData.vworldLandInfo?.urbanPlanSummary && (
                  <span className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-1 text-emerald-200 font-semibold">
                    도시계획:{' '}
                    {data.officialData.vworldLandInfo.urbanPlanSummary.highlights
                      .slice(0, 2)
                      .join(', ')}
                  </span>
                )}
                {data.officialData.futureIndicators?.recentPermitCount != null && (
                  <span className="rounded-md border border-cyan-400/40 bg-cyan-500/15 px-2 py-1 text-cyan-200 font-semibold">
                    인허가 {data.officialData.futureIndicators.recentPermitCount}건 (
                    {data.officialData.futureIndicators.supplyPressureStatus || '보통'})
                  </span>
                )}
                {data.officialData.futureIndicators?.unsoldHousingNote && (
                  <span className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-1 text-amber-200 font-semibold">
                    {data.officialData.futureIndicators.unsoldHousingNote}
                  </span>
                )}
                {data.officialData.futureIndicators?.factoryRegistryNote && (
                  <span className="rounded-md border border-violet-400/40 bg-violet-500/15 px-2 py-1 text-violet-200 font-semibold">
                    {data.officialData.futureIndicators.factoryRegistryNote}
                  </span>
                )}
              </div>
            </AccordionCard>
          )}

          {/* 캠코 온비드 공매 */}
          {data.officialData?.onbidAuction && (
            <AccordionCard
              title="캠코 온비드 공매 감정평가 · 최저입찰가"
              badge={
                data.officialData.onbidAuction.sampleCount > 0
                  ? `최저가율 ${data.officialData.onbidAuction.avgMinBidRatePercent}%`
                  : '내역 없음'
              }
              badgeTone="amber"
              icon={<Gavel className="h-4 w-4 text-amber-400 shrink-0" />}
            >
              <p className="text-xs text-slate-200">
                {data.officialData.onbidAuction.summaryNote}
              </p>
              {data.officialData.onbidAuction.sampleCount > 0 && (
                <>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <span className="rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-amber-200 font-semibold tabular-nums">
                      최저가율 {data.officialData.onbidAuction.avgMinBidRatePercent}%
                    </span>
                    <span className="rounded-md border border-slate-600 bg-slate-800/80 px-2 py-0.5 text-slate-200 font-semibold tabular-nums">
                      평균 유찰 {data.officialData.onbidAuction.avgFailedCount}회
                    </span>
                    {data.officialData.onbidAuction.appraisalPricePerPyeong != null && (
                      <span className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-emerald-200 font-semibold tabular-nums">
                        감정 평당{' '}
                        {data.officialData.onbidAuction.appraisalPricePerPyeong.toLocaleString(
                          'ko-KR'
                        )}
                        만
                      </span>
                    )}
                  </div>
                  {data.officialData.onbidAuction.sampleItems.length > 0 && (
                    <div className="space-y-1.5">
                      {data.officialData.onbidAuction.sampleItems.map((item, idx) => (
                        <div
                          key={`${item.name}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0F172A]/80 px-2.5 py-2 text-[11px]"
                        >
                          <span className="font-medium text-slate-200 truncate max-w-[220px]">
                            {item.name} {item.address ? `(${item.address})` : ''}
                          </span>
                          <span className="text-amber-200 font-semibold tabular-nums">
                            최저 {item.minBidManwon.toLocaleString('ko-KR')}만 ({item.minBidRatePercent}
                            %, 유찰 {item.failedCount}회)
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </AccordionCard>
          )}

          {/* 공식 수치 기반 고정 채점 반영 내역 (deterministicNotes) */}
          {data.officialData?.deterministicNotes &&
            data.officialData.deterministicNotes.length > 0 && (
              <AccordionCard
                title="공식 수치 고정 채점 반영 내역"
                badge={`${data.officialData.deterministicNotes.length}항목`}
                badgeTone="emerald"
                icon={<Layers className="h-4 w-4 text-emerald-400 shrink-0" />}
              >
                <ul className="space-y-1.5">
                  {data.officialData.deterministicNotes.map((note, idx) => (
                    <li key={idx} className="text-xs text-slate-300 leading-snug">
                      • {note}
                    </li>
                  ))}
                </ul>
              </AccordionCard>
            )}

          {/* 행정구역 경계 밖 실질 경쟁 생활권 비교 */}
          {data.crossBorderCompetitors && data.crossBorderCompetitors.length > 0 && (
            <AccordionCard
              title="인접 시·군 실질 경쟁 생활권 비교"
              badge={`${data.crossBorderCompetitors.length}곳`}
              badgeTone="sky"
              icon={<Compass className="h-4 w-4 text-sky-400 shrink-0" />}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {data.crossBorderCompetitors.map((comp, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-[#334155] bg-[#0F172A]/80 p-3 space-y-1"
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
            </AccordionCard>
          )}

          {/* 인근 비교 단지 분양가/실거래가 */}
          <AccordionCard
            title="인근 비교 단지 분양가 · 실거래가"
            badge={`${data.tab2Market.nearbyComplexes.length}개 단지`}
            badgeTone="slate"
            icon={<Building className="h-4 w-4 text-slate-300 shrink-0" />}
          >
            <p className="text-xs text-slate-400 leading-relaxed">
              {data.tab2Market.recentCompetitionSummary}
            </p>
            <div className="space-y-2">
              {data.tab2Market.nearbyComplexes.map((cx, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[#334155] bg-[#0F172A]/80 p-3 space-y-2"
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

                  <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-slate-800 text-xs">
                    <div>
                      <span className="block text-[10px] text-slate-400">
                        {data.propertyType === 'villa'
                          ? '전용 59㎡'
                          : data.propertyType === 'officetel'
                          ? '오피스텔'
                          : !data.propertyType ||
                            data.propertyType === 'apt_large' ||
                            data.propertyType === 'apt_small'
                          ? '전용 84㎡'
                          : '기준 가격'}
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
                      <span className="block text-[10px] text-slate-400">경쟁률</span>
                      <span className="font-medium text-amber-300">{cx.competitionRate}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </AccordionCard>

          {/* 입주물량 vs 적정 수요 & 미분양 추이 차트 */}
          <AccordionCard
            title="향후 3년 입주물량 · 시군 미분양 차트"
            badge="수급 그래프"
            badgeTone="violet"
            icon={<BarChart3 className="h-4 w-4 text-violet-400 shrink-0" />}
          >
            <div className="space-y-4">
              <div>
                <span className="block text-xs font-bold text-slate-200 mb-2">
                  향후 3년 연도별 입주 물량 vs 적정 수요
                </span>
                <div className="h-52 w-full rounded-xl border border-[#334155] bg-[#0F172A]/70 p-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.tab2Market.supplyForecast}
                      margin={{ top: 8, right: 8, left: -14, bottom: 0 }}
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
                        name="입주 예정"
                        fill="#F59E0B"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="appropriateDemand"
                        name="적정 수요"
                        fill="#10B981"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div>
                <span className="block text-xs font-bold text-slate-200 mb-2">
                  시·군 단위 미분양 물량 추이
                </span>
                <div className="h-44 w-full rounded-xl border border-[#334155] bg-[#0F172A]/70 p-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={data.tab2Market.unsoldStats}
                      margin={{ top: 8, right: 12, left: -14, bottom: 0 }}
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
                        formatter={(value) => [
                          `${Number(value).toLocaleString('ko-KR')}세대`,
                          '미분양',
                        ]}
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
            </div>
          </AccordionCard>
        </div>
      )}

      {/* 탭 3: 시장 심리 & 사업성 전략 제언 */}
      {activeTab === 'strategy' && (
        <div className="space-y-2.5">
          {/* 심리 분포 도넛 차트 & 키워드 태그 */}
          <AccordionCard
            title="실시간 뉴스·커뮤니티 시장 심리"
            badge={`긍정 ${data.tab3Strategy.sentiment.positive}%`}
            badgeTone="emerald"
            icon={<MessageSquareHeart className="h-4 w-4 text-emerald-400 shrink-0" />}
            defaultOpen
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div className="h-40 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={sentimentData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={40}
                      outerRadius={62}
                      paddingAngle={3}
                    >
                      {sentimentData.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={SENTIMENT_COLORS[idx % SENTIMENT_COLORS.length]}
                        />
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
          </AccordionCard>

          {/* 핵심 기회 요인 vs 리스크 요인 */}
          <AccordionCard
            title="핵심 기회 요인 vs 리스크 요인"
            badge={`기회 ${data.tab3Strategy.opportunities.length} · 리스크 ${data.tab3Strategy.risks.length}`}
            badgeTone="slate"
            icon={<ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" />}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-emerald-500/30 bg-[#0F172A]/70 p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  <h4 className="text-xs font-bold">기회 요인</h4>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-300 leading-relaxed">
                  {data.tab3Strategy.opportunities.map((op, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                      <span>{op}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-rose-500/30 bg-[#0F172A]/70 p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-rose-400">
                  <AlertTriangle className="h-4 w-4" />
                  <h4 className="text-xs font-bold">리스크 요인</h4>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-300 leading-relaxed">
                  {data.tab3Strategy.risks.map((rk, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-400" />
                      <span>{rk}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </AccordionCard>

          {/* AI 사업성 · 분양 전략 제언 */}
          <AccordionCard
            title="AI 사업성 · 분양 전략 제언"
            badge="분양가·타이밍"
            badgeTone="amber"
            icon={<Lightbulb className="h-4 w-4 text-amber-400 shrink-0" />}
          >
            <div className="space-y-2 text-xs">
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
          </AccordionCard>
        </div>
      )}
    </section>
  );
}
