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
  Lock,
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
import type { UserMode } from '@/components/ModeSelectorModal';

interface DetailTabsProps {
  data: RegionAnalysisResult;
  userMode?: UserMode;
}

type TabKey = 'infra' | 'market' | 'strategy';

const SENTIMENT_COLORS = ['#10B981', '#94A3B8', '#F43F5E'];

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
    emerald: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    sky: 'border-sky-200 bg-sky-50 text-sky-700',
    amber: 'border-amber-200 bg-amber-50 text-amber-700',
    rose: 'border-rose-200 bg-rose-50 text-rose-700',
    violet: 'border-violet-200 bg-violet-50 text-violet-700',
    slate: 'border-slate-200 bg-slate-100 text-slate-700',
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden shadow-[0_4px_16px_rgba(15,23,42,0.04)]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 px-4 py-3.5 text-left"
      >
        <div className="flex items-center gap-2 min-w-0">
          {icon}
          <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">{title}</span>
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
        <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-3 animate-fadeIn">
          {children}
        </div>
      )}
    </div>
  );
}

/**
 * 상업용 라이트 테마: 핵심 숫자 4개 요약 그리드 + 접이식 아코디언 기반 상세 분석 탭
 */
export default function DetailTabs({ data, userMode = 'pro' }: DetailTabsProps) {
  const isPersonal = userMode === 'personal';
  const [activeTab, setActiveTab] = useState<TabKey>('infra');
  const [openAnnouncementIdx, setOpenAnnouncementIdx] = useState<number | null>(null);
  const [dsrIncomeManwon, setDsrIncomeManwon] = useState<number>(8000);
  const [dsrExistingDebtManwon, setDsrExistingDebtManwon] = useState<number>(0);
  const [hasCreditLoanOver1Eok, setHasCreditLoanOver1Eok] = useState<boolean>(false);
  const [isOnbidLegalOpen, setIsOnbidLegalOpen] = useState(false);
  const [showAllOnbidItems, setShowAllOnbidItems] = useState(false);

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
      : '미조회';

  const onbidRateDisplay =
    data.officialData?.onbidAuction && data.officialData.onbidAuction.sampleCount > 0
      ? `${data.officialData.onbidAuction.avgMinBidRatePercent}%`
      : '내역 없음';

  const landZoneDisplay =
    data.officialData?.vworldLandInfo?.landUseZones?.[0] ||
    (data.lotAddress?.trim() ? '위성·지적도 탭 확인' : '상세지번 입력 시 표시');

  return (
    <section className="space-y-3">
      {/* 상단 핵심 숫자 4개 요약 그리드 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm">
          <span className="block text-[11px] font-semibold text-slate-500">실거래 시세</span>
          <span className="mt-0.5 block text-sm sm:text-base font-extrabold text-emerald-600 tabular-nums truncate">
            {tradePriceDisplay}
          </span>
          {data.officialData?.landFilterNote && (
            <span
              className="mt-0.5 block text-[10px] text-slate-400 truncate"
              title={data.officialData.landFilterNote}
            >
              {data.officialData.landFilterNote}
            </span>
          )}
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm">
          <span className="block text-[11px] font-semibold text-slate-500">전세가율</span>
          <span className="mt-0.5 block text-sm sm:text-base font-extrabold text-sky-600 tabular-nums">
            {jeonseRatioDisplay}
          </span>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm">
          <span className="block text-[11px] font-semibold text-slate-500">공매 최저가율</span>
          <span className="mt-0.5 block text-sm sm:text-base font-extrabold text-amber-600 tabular-nums">
            {onbidRateDisplay}
          </span>
          {(data.officialData?.onbidAuction?.sampleCount ?? 0) > 0 && (
            <span className="mt-0.5 block text-[10px] text-slate-400 truncate">
              보증금=입찰가10% · 인도명령 없음
            </span>
          )}
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm">
          <span className="block text-[11px] font-semibold text-slate-500">용도지역</span>
          <span className="mt-0.5 block text-xs sm:text-sm font-extrabold text-violet-600 truncate">
            {landZoneDisplay}
          </span>
        </div>
      </div>

      {/* 세그먼트 3탭 네비게이션 (모바일은 챕터 상단바와 sticky 충돌 방지를 위해 static 처리) */}
      <div className="static sm:sticky sm:top-[76px] z-20 rounded-2xl border border-slate-200/90 bg-white/95 p-1 backdrop-blur-md shadow-[0_6px_20px_rgba(15,23,42,0.06)]">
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
                    ? isPersonal
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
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
          {data.officialData?.vworldLandInfo && (
            <AccordionCard
              title="브이월드 공간정보 · 주변 시설 거리"
              badge={`${data.officialData.vworldLandInfo.nearbyMeasuredFacilities.length}곳 실측`}
              badgeTone="sky"
              icon={<MapPin className="h-4 w-4 text-sky-600 shrink-0" />}
              defaultOpen
            >
              {!data.lotAddress && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-[11px] text-amber-900">
                  <Lock className="h-3.5 w-3.5 mt-0.5 shrink-0 text-amber-600" />
                  <span>
                    <b>상세 주소(지번)를 아직 안 넣으셨어요:</b> 지금은 동네 대표 위치 기준 참고 점수입니다. 위 [상세 지번]에 번지수를 넣으시면 내 땅 기준 규제·공시지가·주변 거리까지 정확히 계산됩니다.
                  </span>
                </div>
              )}
              <p className="text-[11px] text-slate-500 tabular-nums">
                {data.officialData.vworldLandInfo.address} ({data.officialData.vworldLandInfo.lat},{' '}
                {data.officialData.vworldLandInfo.lng})
              </p>

              {data.officialData.vworldLandInfo.landUseZones.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-600">용도지역:</span>
                  {data.officialData.vworldLandInfo.landUseZones.map((zone, i) => (
                    <span
                      key={i}
                      className="rounded-lg border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-700"
                    >
                      {zone}
                    </span>
                  ))}
                </div>
              )}

              {data.officialData.vworldLandInfo.officialLandPricePerPyeongManwon && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-600">나라에서 정한 땅값 (공시지가):</span>
                  <span className="rounded-lg border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 tabular-nums">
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
                  <span className="text-[11px] font-bold text-slate-600">규제 점검:</span>
                  {data.officialData.vworldLandInfo.regulatoryAlerts.length > 0 ? (
                    data.officialData.vworldLandInfo.regulatoryAlerts.map((alert, i) => (
                      <span
                        key={i}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700"
                      >
                        ⚠️ {alert}
                      </span>
                    ))
                  ) : (
                    <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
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
                          ? 'border-rose-200 bg-rose-50 text-rose-700'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-700'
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


          {/* 상위 국가 국토·수도권정비·철도·국가산단 계획 매핑 */}
          {data.officialData?.nationalPlanContext &&
            data.officialData.nationalPlanContext.matchedPlans.length > 0 && (
              <AccordionCard
                title="국가 국토 · 수도권정비 · 철도 · 산단 계획"
                badge={data.officialData.nationalPlanContext.capitalZone}
                badgeTone={
                  data.officialData.nationalPlanContext.capitalZone === '자연보전권역'
                    ? 'rose'
                    : data.officialData.nationalPlanContext.capitalZone === '과밀억제권역'
                    ? 'amber'
                    : 'sky'
                }
                icon={<Layers className="h-4 w-4 text-sky-600 shrink-0" />}
              >
                <div className="flex flex-wrap gap-1.5">
                  {data.officialData.nationalPlanContext.matchedPlans.map((plan, idx) => (
                    <span
                      key={idx}
                      className="rounded-lg border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-800"
                    >
                      {plan}
                    </span>
                  ))}
                </div>
                {data.officialData.nationalPlanContext.summaryNotes.length > 0 && (
                  <ul className="space-y-1 text-xs text-slate-700 leading-relaxed pt-1">
                    {data.officialData.nationalPlanContext.summaryNotes.map((note, idx) => (
                      <li key={idx}>· {note}</li>
                    ))}
                  </ul>
                )}
              </AccordionCard>
            )}

          {/* 정부·지자체 공고 타임라인 (기본 접힘) */}
          <AccordionCard
            title="정부·지자체 주요 공고 타임라인"
            badge={`${data.tab1Infra.announcements.length}건`}
            badgeTone="emerald"
            icon={<FileText className="h-4 w-4 text-emerald-600 shrink-0" />}
          >
            <div className="space-y-2">
              {data.tab1Infra.announcements.map((item, idx) => {
                const isOpen = openAnnouncementIdx === idx;
                const impactBadge =
                  item.impact === '긍정'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : item.impact === '부정'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200';

                return (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200/80 bg-slate-50 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenAnnouncementIdx(isOpen ? null : idx)}
                      className="w-full p-3 text-left flex items-start justify-between gap-2"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="text-slate-500 tabular-nums">{item.date}</span>
                          <span className="text-slate-300">·</span>
                          <span className="font-semibold text-sky-600">{item.source}</span>
                          <span className={`rounded border px-1.5 py-0.5 font-bold ${impactBadge}`}>
                            {item.impact}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-slate-900 leading-snug">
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
                      <div className="px-3 pb-3 pt-2 text-xs leading-relaxed text-slate-700 border-t border-slate-200 bg-white">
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
            icon={<Train className="h-4 w-4 text-sky-600 shrink-0" />}
          >
            <div className="space-y-2.5">
              {data.tab1Infra.infraItems.map((infra, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200/80 bg-slate-50 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="shrink-0 rounded bg-sky-50 border border-sky-200 px-1.5 py-0.5 text-[10px] font-bold text-sky-700">
                        {infra.category}
                      </span>
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {infra.name}
                      </span>
                    </div>
                    <span className="shrink-0 text-xs font-extrabold text-emerald-600 tabular-nums">
                      {infra.progressPercent}%
                    </span>
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500"
                      style={{ width: `${Math.min(100, Math.max(0, infra.progressPercent))}%` }}
                    />
                  </div>

                  <p className="text-[11px] font-semibold text-amber-700">
                    일정: {infra.timeline}
                  </p>
                  <p className="text-xs text-slate-600 leading-relaxed">{infra.description}</p>
                </div>
              ))}
            </div>
          </AccordionCard>

          {/* 초등학교 신설·배정 및 학군 수용 진단 (주거·복합 유형 전용) */}
          {data.schoolCapacity &&
            ![
              'commercial',
              'factory_warehouse',
              'data_center',
              'land',
            ].includes(data.propertyType || '') && (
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
              icon={<GraduationCap className="h-4 w-4 text-emerald-600 shrink-0" />}
            >
              <p className="text-xs text-slate-700 leading-relaxed">
                {data.schoolCapacity.note}
              </p>
            </AccordionCard>
          )}

        </div>
      )}

      {/* 탭 2: 부동산 시장 데이터 & 수급 비교 */}
      {activeTab === 'market' && (
        <div className="space-y-2.5">
          {(data.officialData?.aptTradeAvg84 || data.officialData?.populationTrend) && (
            <AccordionCard
              title="국토부 실거래가 · 인구 순이동"
              badge={
                data.officialData.aptTradeCount
                  ? `거래 ${data.officialData.aptTradeCount}건`
                  : '공식 API'
              }
              badgeTone="emerald"
              icon={<TrendingUp className="h-4 w-4 text-emerald-600 shrink-0" />}
              defaultOpen
            >
              {data.officialData.aptTradeAvg84 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                  <div>
                    <span className="block text-[11px] font-bold text-emerald-700">
                      {data.officialData.sourceLabel}
                    </span>
                    <p className="text-xs text-slate-600 mt-0.5">
                      최근 거래 {data.officialData.aptTradeCount}건
                      {data.officialData.aptJeonseAvg84
                        ? ` · 전세 ${formatKoreanPrice(data.officialData.aptJeonseAvg84)}`
                        : ''}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="block text-base font-extrabold text-slate-900">
                      {tradePriceDisplay}
                    </span>
                    <div className="flex flex-wrap justify-end gap-1 mt-1">
                      {data.officialData.tradeVolumeChangePercent != null && (
                        <span className="rounded bg-sky-50 border border-sky-200 px-1.5 py-0.5 text-[10px] font-bold text-sky-700">
                          거래량{' '}
                          {data.officialData.tradeVolumeChangePercent >= 0
                            ? `+${data.officialData.tradeVolumeChangePercent}`
                            : data.officialData.tradeVolumeChangePercent}
                          %
                        </span>
                      )}
                      {data.officialData.aging20PlusRatioPercent != null && (
                        <span className="rounded bg-violet-50 border border-violet-200 px-1.5 py-0.5 text-[10px] font-bold text-violet-700">
                          20년+ 노후 {data.officialData.aging20PlusRatioPercent}%
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {data.officialData.populationTrend && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold border ${
                      data.officialData.populationTrend.status === '유입'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : data.officialData.populationTrend.status === '유출'
                        ? 'border-rose-200 bg-rose-50 text-rose-700'
                        : 'border-slate-200 bg-slate-100 text-slate-700'
                    }`}
                  >
                    인구 순이동: {data.officialData.populationTrend.status}
                  </span>
                  <span className="text-[11px] text-slate-600">
                    {data.officialData.populationTrend.note}
                  </span>
                </div>
              )}
            </AccordionCard>
          )}


          {(data.officialData?.futureIndicators ||
            data.officialData?.vworldLandInfo?.urbanPlanSummary) && (
            <AccordionCard
              title="5대 미래가치 선행지표 (인허가·미분양·도시계획)"
              badge={data.officialData.futureIndicators?.supplyPressureStatus || '공식 실측'}
              badgeTone="sky"
              icon={<Sparkles className="h-4 w-4 text-sky-600 shrink-0" />}
            >
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {data.officialData.vworldLandInfo?.urbanPlanSummary && (
                  <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-emerald-700 font-semibold">
                    도시계획:{' '}
                    {data.officialData.vworldLandInfo.urbanPlanSummary.highlights
                      .slice(0, 2)
                      .join(', ')}
                  </span>
                )}
                {data.officialData.futureIndicators?.recentPermitCount != null && (
                  <span className="rounded-md border border-cyan-200 bg-cyan-50 px-2 py-1 text-cyan-700 font-semibold">
                    인허가 {data.officialData.futureIndicators.recentPermitCount}건 (
                    {data.officialData.futureIndicators.supplyPressureStatus || '보통'})
                  </span>
                )}
                {data.officialData.futureIndicators?.unsoldHousingNote && (
                  <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-amber-700 font-semibold">
                    {data.officialData.futureIndicators.unsoldHousingNote}
                  </span>
                )}
                {data.officialData.futureIndicators?.factoryRegistryNote && (
                  <span className="rounded-md border border-violet-200 bg-violet-50 px-2 py-1 text-violet-700 font-semibold">
                    {data.officialData.futureIndicators.factoryRegistryNote}
                  </span>
                )}
              </div>
            </AccordionCard>
          )}


          {data.officialData?.onbidAuction && (
            <AccordionCard
              title="캠코 온비드 공매 감정평가 · 최저입찰가"
              badge={
                data.officialData.onbidAuction.sampleCount > 0
                  ? `${
                      data.officialData.onbidAuction.avgMinBidRatePercent < 70 ||
                      data.officialData.onbidAuction.avgFailedCount >= 3 ||
                      data.officialData.onbidAuction.sampleItems.some(
                        (it) => it.propertyDivision === '신탁·기타'
                      )
                        ? '주의 · '
                        : ''
                    }최저가율 ${data.officialData.onbidAuction.avgMinBidRatePercent}%`
                  : '내역 없음'
              }
              badgeTone={
                data.officialData.onbidAuction.sampleCount > 0 &&
                (data.officialData.onbidAuction.avgMinBidRatePercent < 70 ||
                  data.officialData.onbidAuction.avgFailedCount >= 3 ||
                  data.officialData.onbidAuction.sampleItems.some(
                    (it) => it.propertyDivision === '신탁·기타'
                  ))
                  ? 'rose'
                  : 'amber'
              }
              icon={<Gavel className="h-4 w-4 text-amber-600 shrink-0" />}
            >
              {/* 1줄 압축 법적 주의 바 + 펼침 시 4대 실무 체크리스트 */}
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setIsOnbidLegalOpen((v) => !v)}
                  className="w-full min-h-[38px] flex items-center justify-between gap-2 px-3 py-1.5 text-left text-[11px]"
                >
                  <span className="inline-flex items-center gap-1.5 font-bold text-rose-800 truncate">
                    <span className="h-2 w-2 rounded-full bg-rose-500 shrink-0" />
                    <span className="truncate">
                      인도명령 없음(명도소송) · 압류/신탁 권리 확인 필수
                    </span>
                  </span>
                  <span className="shrink-0 font-extrabold text-rose-700">
                    {isOnbidLegalOpen ? '접기 ▴' : '필수 체크 4 ▾'}
                  </span>
                </button>
                {isOnbidLegalOpen && (
                  <ul className="border-t border-rose-200/80 bg-white px-3 py-2 space-y-1 text-[11px] text-slate-700 leading-snug">
                    <li>
                      <strong className="text-rose-700">· 인도명령 부재:</strong> 법원 경매와 달리 점유자 강제집행이 불가해 <b>명도소송 기간·비용</b>이 발생할 수 있습니다.
                    </li>
                    <li>
                      <strong className="text-amber-700">· 당해세 최우선 &amp; 법정기일:</strong> 재산세·종부세 등 <b>당해세</b>는 법정기일과 무관하게 선순위 근저당보다 우선 배분될 수 있으며, 일반 조세는 <b>세금 법정기일</b>과 근저당 설정일 선후로 배분·배당 순위가 결정됩니다.
                    </li>
                    <li>
                      <strong className="text-sky-700">· 경매 vs 공매 배분 차이:</strong> 법원 경매는 배당요구종기·인도명령이 적용되나, 온비드 공매는 배분요구종기 확인이 필수이며 인도명령이 없어 명도소송 리스크를 별도 산정해야 합니다.
                    </li>
                    <li>
                      <strong className="text-violet-700">· 신탁공매 인수위험:</strong> 신탁재산은 <b>신탁원부·우선수익권·미지급 보증금</b> 등 매각조건별 인수 위험을 반드시 확인하세요.
                    </li>
                    <li>
                      <strong className="text-slate-800">· 입찰 취소 불가:</strong> 온비드 입찰서 제출 후 수정·취소가 불가하며 잔금 미납 시 <b>보증금이 몰수</b>됩니다.
                    </li>
                  </ul>
                )}
              </div>

              <p className="text-xs text-slate-700">
                {data.officialData.onbidAuction.summaryNote}
              </p>
              {data.officialData.onbidAuction.sampleCount > 0 && (
                <>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-700 font-semibold tabular-nums">
                      최저가율 {data.officialData.onbidAuction.avgMinBidRatePercent}%
                    </span>
                    <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-slate-700 font-semibold tabular-nums">
                      평균 유찰 {data.officialData.onbidAuction.avgFailedCount}회
                    </span>
                    {data.officialData.onbidAuction.appraisalPricePerPyeong != null && (
                      <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-emerald-700 font-semibold tabular-nums">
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
                      {(showAllOnbidItems
                        ? data.officialData.onbidAuction.sampleItems
                        : data.officialData.onbidAuction.sampleItems.slice(0, 3)
                      ).map((item, idx) => {
                        const pyeong = item.landSqm
                          ? Math.round((item.landSqm / 3.305785) * 10) / 10
                          : null;
                        const divLabel =
                          item.propertyDivision === '압류재산'
                            ? '압류'
                            : item.propertyDivision === '신탁·기타'
                            ? '신탁·기타'
                            : item.propertyDivision === '국유재산'
                            ? '국유'
                            : '공매';
                        const divColor =
                          divLabel === '압류'
                            ? 'bg-rose-100 text-rose-800'
                            : divLabel === '신탁·기타'
                            ? 'bg-violet-100 text-violet-800'
                            : 'bg-slate-200 text-slate-700';
                        return (
                          <div
                            key={`${item.name}-${idx}`}
                            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] space-y-1"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <span className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold shrink-0 ${divColor}`}>
                                  {divLabel}
                                </span>
                                <span className="font-bold text-slate-800 leading-snug">
                                  {item.name}
                                </span>
                              </div>
                              <span className="shrink-0 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800 tabular-nums">
                                유찰 {item.failedCount}회 · {item.minBidRatePercent}%
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-600">
                              {item.address && <span>{item.address}</span>}
                              {item.categoryLabel && <span>· {item.categoryLabel}</span>}
                              {pyeong && <span>· 토지 {pyeong.toLocaleString('ko-KR')}평</span>}
                              {item.bidCloseDate && <span>· 마감 {item.bidCloseDate}</span>}
                              {item.manageNo && <span>· 관리번호 {item.manageNo}</span>}
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] tabular-nums">
                              <span className="text-slate-500">
                                감정 {item.appraisalManwon.toLocaleString('ko-KR')}만
                              </span>
                              <span className="text-amber-700 font-extrabold">
                                최저 {item.minBidManwon.toLocaleString('ko-KR')}만
                              </span>
                            </div>
                          </div>
                        );
                      })}
                      {data.officialData.onbidAuction.sampleItems.length > 3 && (
                        <button
                          type="button"
                          onClick={() => setShowAllOnbidItems((v) => !v)}
                          className="w-full min-h-[38px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-slate-700 transition"
                        >
                          {showAllOnbidItems
                            ? '공매 목록 접기'
                            : `나머지 ${data.officialData.onbidAuction.sampleItems.length - 3}건 더보기`}
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </AccordionCard>
          )}


          {data.officialData?.courtAuction && (
            <AccordionCard
              title="법원 경매 현황 · 진행·가격인하(유찰) 물건"
              badge={
                data.officialData.courtAuction.avgWinningRatePercent != null
                  ? `시세 대비 낙찰 ${data.officialData.courtAuction.avgWinningRatePercent}%`
                  : `${data.officialData.courtAuction.items.length}건`
              }
              badgeTone="sky"
              icon={<Gavel className="h-4 w-4 text-sky-600 shrink-0" />}
            >
              <p className="text-xs text-slate-700 leading-relaxed">
                {data.officialData.courtAuction.recentCasesNote}
              </p>
              {data.officialData.courtAuction.items.length > 0 && (
                <div className="space-y-1.5">
                  {data.officialData.courtAuction.items.map((item, idx) => (
                    <div
                      key={`${item.caseNumber}-${idx}`}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] space-y-1"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold text-slate-900">
                          [{item.caseNumber}] {item.propertyCategory}
                        </span>
                        <span className="shrink-0 rounded-md bg-sky-100 px-1.5 py-0.5 text-[10px] font-extrabold text-sky-800 tabular-nums">
                          {item.auctionStatus} · {item.minBidRatePercent}%
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-700">{item.address}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
                        <span className="text-slate-500">
                          감정 {item.appraisalManwon.toLocaleString('ko-KR')}만 · 유찰 {item.failedCount}회
                        </span>
                        <span className="text-sky-700 font-extrabold">
                          최저 {item.minBidManwon.toLocaleString('ko-KR')}만
                          {typeof item.effectiveCostRatePercent === 'number'
                            ? ` (실질부담 ${item.effectiveCostRatePercent}%)`
                            : ''}
                        </span>
                      </div>
                      {((item.assumedRightsAmountManwon ?? 0) > 0 ||
                        (item.specialRightsFlags && item.specialRightsFlags.length > 0)) && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {(item.assumedRightsAmountManwon ?? 0) > 0 && (
                            <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                              인수권리 약 {(item.assumedRightsAmountManwon ?? 0).toLocaleString('ko-KR')}만
                            </span>
                          )}
                          {(item.specialRightsFlags || []).map((flag, fIdx) => (
                            <span
                              key={fIdx}
                              className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800"
                            >
                              ⚠️ {flag}
                            </span>
                          ))}
                        </div>
                      )}
                      {item.note && (
                        <p className="text-[10px] text-amber-700 font-medium">※ {item.note}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <p className="text-[10px] text-slate-500">
                * 개정 세법에 따라 임차인 확정일자가 당해세 법정기일보다 빠른 경우 배당 순위가 달라질 수 있습니다. 입찰 전 대법원 법원경매정보(courtauction.go.kr)에서 최신 기일과 권리관계를 반드시 확인하세요.
              </p>
            </AccordionCard>
          )}


          {!isPersonal &&
            data.officialData?.deterministicNotes &&
            data.officialData.deterministicNotes.length > 0 && (
              <AccordionCard
                title="공공데이터 기반 가·감점 내역"
                badge={`${data.officialData.deterministicNotes.length}항목`}
                badgeTone="emerald"
                icon={<Layers className="h-4 w-4 text-emerald-600 shrink-0" />}
              >
                <ul className="space-y-1.5">
                  {data.officialData.deterministicNotes.map((note, idx) => (
                    <li key={idx} className="text-xs text-slate-700 leading-snug">
                      • {note}
                    </li>
                  ))}
                </ul>
              </AccordionCard>
            )}

          {data.crossBorderCompetitors && data.crossBorderCompetitors.length > 0 && (
            <AccordionCard
              title="인접 시·군 실질 경쟁 생활권 비교"
              badge={`${data.crossBorderCompetitors.length}곳`}
              badgeTone="sky"
              icon={<Compass className="h-4 w-4 text-sky-600 shrink-0" />}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {data.crossBorderCompetitors.map((comp, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-bold text-sky-600">
                          {comp.regionName} ({comp.distanceNote})
                        </span>
                        <p className="text-xs font-bold text-slate-900">{comp.complexName}</p>
                      </div>
                      <span className="shrink-0 text-xs font-extrabold text-amber-600 tabular-nums">
                        {formatKoreanPrice(comp.price84)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 leading-snug">
                      {comp.competitiveness}
                    </p>
                  </div>
                ))}
              </div>
            </AccordionCard>
          )}


          <AccordionCard
            title="인근 비교 단지 분양가 · 실거래가"
            badge={`${data.tab2Market.nearbyComplexes.length}개 단지`}
            badgeTone="slate"
            icon={<Building className="h-4 w-4 text-slate-600 shrink-0" />}
          >
            <p className="text-xs text-slate-600 leading-relaxed">
              {data.tab2Market.recentCompetitionSummary}
            </p>
            <div className="space-y-2">
              {data.tab2Market.nearbyComplexes.map((cx, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs sm:text-sm font-bold text-slate-900">{cx.name}</p>
                      <p className="text-[11px] text-slate-500">{cx.location}</p>
                    </div>
                    <span className="shrink-0 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      {cx.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-slate-200 text-xs">
                    <div>
                      <span className="block text-[10px] text-slate-500">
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
                      <span className="font-bold text-emerald-600 tabular-nums">
                        {formatKoreanPrice(cx.price84)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-500">전용 59㎡</span>
                      <span className="font-semibold text-slate-800 tabular-nums">
                        {formatKoreanPrice(cx.price59)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] text-slate-500">경쟁률</span>
                      <span className="font-semibold text-amber-600">{cx.competitionRate}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </AccordionCard>

          <AccordionCard
            title="향후 3년 입주물량 · 시군 미분양 차트"
            badge="수급 그래프"
            badgeTone="violet"
            icon={<BarChart3 className="h-4 w-4 text-violet-600 shrink-0" />}
          >
            <div className="space-y-4">
              <div>
                <span className="block text-xs font-bold text-slate-800 mb-2">
                  향후 3년 연도별 입주 물량 vs 적정 수요
                </span>
                <div className="h-52 w-full rounded-xl border border-slate-200 bg-slate-50 p-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.tab2Market.supplyForecast}
                      margin={{ top: 8, right: 8, left: -14, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="year" tick={{ fill: '#475569', fontSize: 11 }} />
                      <YAxis tick={{ fill: '#475569', fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          borderColor: '#E2E8F0',
                          borderRadius: '10px',
                          fontSize: '12px',
                          color: '#0F172A',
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
                <span className="block text-xs font-bold text-slate-800 mb-2">
                  시·군 단위 미분양 물량 추이
                </span>
                <div className="h-44 w-full rounded-xl border border-slate-200 bg-slate-50 p-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={data.tab2Market.unsoldStats}
                      margin={{ top: 8, right: 12, left: -14, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="unsoldGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#F43F5E" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#F43F5E" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="period" tick={{ fill: '#475569', fontSize: 10 }} />
                      <YAxis tick={{ fill: '#475569', fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          borderColor: '#E2E8F0',
                          borderRadius: '10px',
                          fontSize: '12px',
                          color: '#0F172A',
                        }}
                        formatter={(value) => [
                          `${Number(value).toLocaleString('ko-KR')}세대`,
                          '미분양',
                        ]}
                      />
                      <Area
                        type="monotone"
                        dataKey="count"
                        stroke="#E11D48"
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
          <AccordionCard
            title="실시간 뉴스·커뮤니티 시장 심리"
            badge={`긍정 ${data.tab3Strategy.sentiment.positive}%`}
            badgeTone="emerald"
            icon={<MessageSquareHeart className="h-4 w-4 text-emerald-600 shrink-0" />}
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
                      isAnimationActive={false}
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
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E2E8F0',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: '#0F172A',
                      }}
                      formatter={(value) => [`${value}%`]}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-700">핵심 여론 키워드</span>
                <div className="flex flex-wrap gap-1.5">
                  {data.tab3Strategy.keywords.map((kw, idx) => {
                    const toneStyle =
                      kw.tone === 'positive'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : kw.tone === 'negative'
                        ? 'border-rose-200 bg-rose-50 text-rose-700'
                        : 'border-slate-200 bg-slate-100 text-slate-700';
                    return (
                      <span
                        key={idx}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${toneStyle}`}
                      >
                        #{kw.text}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          </AccordionCard>

          <AccordionCard
            title="핵심 호재 vs 주의할 점"
            badge={`호재 ${data.tab3Strategy.opportunities.length} · 주의 ${data.tab3Strategy.risks.length}`}
            badgeTone="slate"
            icon={<ShieldAlert className="h-4 w-4 text-rose-600 shrink-0" />}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  <h4 className="text-xs font-bold">호재 요인</h4>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
                  {data.tab3Strategy.opportunities.map((op, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                      <span>{op}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-rose-700">
                  <AlertTriangle className="h-4 w-4" />
                  <h4 className="text-xs font-bold">주의할 점</h4>
                </div>
                <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed">
                  {data.tab3Strategy.risks.map((rk, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" />
                      <span>{rk}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </AccordionCard>

          <AccordionCard
            title={isPersonal ? 'AI 실거주 · 가격 전략 요약' : 'AI 사업성 · 분양 전략 제언'}
            badge={isPersonal ? '적정가·타이밍' : '분양가·타이밍'}
            badgeTone="amber"
            icon={<Lightbulb className="h-4 w-4 text-amber-600 shrink-0" />}
          >
            <div className="space-y-2 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <span className="block font-bold text-emerald-700 mb-1">1. 권장 분양가 밴드</span>
                <p className="text-slate-700 leading-relaxed">
                  {data.tab3Strategy.strategy.recommendedPriceBand}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <span className="block font-bold text-sky-700 mb-1">2. 최적 분양 타이밍</span>
                <p className="text-slate-700 leading-relaxed">
                  {data.tab3Strategy.strategy.optimalTiming}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <span className="block font-bold text-amber-700 mb-1">
                  3. 금융 · 상품 특화 조건
                </span>
                <p className="text-slate-700 leading-relaxed">
                  {data.tab3Strategy.strategy.productAndFinance}
                </p>
              </div>
              {data.tab3Strategy.unsoldDiscountStatus && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-1">
                  <span className="block font-bold text-emerald-800">
                    4. 인근 미분양 할인분양 · 실거주 비교 ({data.tab3Strategy.unsoldDiscountStatus})
                  </span>
                  {data.tab3Strategy.unsoldDiscountNote && (
                    <p className="text-slate-700">{data.tab3Strategy.unsoldDiscountNote}</p>
                  )}
                  {data.tab3Strategy.nearbyLivingComparison && (
                    <p className="text-slate-600">{data.tab3Strategy.nearbyLivingComparison}</p>
                  )}
                </div>
              )}
            </div>
          </AccordionCard>

          <AccordionCard
            title="내 연봉으로 대출 얼마까지 나올까? (DSR)"
            badge="연소득·신용대출 연동"
            badgeTone="sky"
            icon={<Lightbulb className="h-4 w-4 text-sky-600 shrink-0" />}
          >
            {(() => {
              const isMetro = /서울|경기|인천/.test(data.region);
              const stressAddon = isMetro ? 1.5 : 0.75; // 3단계 스트레스 금리 (수도권 +1.5%p / 비수도권 +0.75%p)
              const baseRate = 4.2;
              const creditPenalty = hasCreditLoanOver1Eok ? 0.6 : 0;
              const appliedRate = baseRate + stressAddon + creditPenalty;
              const monthlyRate = appliedRate / 100 / 12;
              const months = 360; // 30년 만기
              const maxAnnualDebtService = Math.max(0, dsrIncomeManwon * 0.4 - dsrExistingDebtManwon);
              const maxMonthlyPay = maxAnnualDebtService / 12;
              const factor =
                (Math.pow(1 + monthlyRate, months) - 1) /
                (monthlyRate * Math.pow(1 + monthlyRate, months));
              const maxLoanManwon = Math.max(0, Math.round(maxMonthlyPay * factor));
              const target84 = data.priceBenchmark.defaultTargetPrice84 || 45000;
              const ltvRatio = Math.min(70, Math.round((maxLoanManwon / target84) * 100));

              return (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="block space-y-1">
                      <span className="font-bold text-slate-700">
                        {isPersonal ? '내 연소득 (만 원)' : '차주 연소득 (만 원)'}
                      </span>
                      <input
                        type="number"
                        min={1000}
                        step={500}
                        value={dsrIncomeManwon}
                        onChange={(e) => setDsrIncomeManwon(Math.max(0, Number(e.target.value) || 0))}
                        className={`w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-900 tabular-nums focus:outline-none ${
                          isPersonal ? 'focus:border-sky-500' : 'focus:border-emerald-500'
                        }`}
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="font-bold text-slate-700">
                        {isPersonal ? '기존 대출 연간 상환액 (만 원)' : '기존 대출 연 원리금 (만 원)'}
                      </span>
                      <input
                        type="number"
                        min={0}
                        step={100}
                        value={dsrExistingDebtManwon}
                        onChange={(e) =>
                          setDsrExistingDebtManwon(Math.max(0, Number(e.target.value) || 0))
                        }
                        className={`w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-900 tabular-nums focus:outline-none ${
                          isPersonal ? 'focus:border-sky-500' : 'focus:border-emerald-500'
                        }`}
                      />
                    </label>
                  </div>
                  <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasCreditLoanOver1Eok}
                      onChange={(e) => setHasCreditLoanOver1Eok(e.target.checked)}
                      className={`h-4 w-4 ${isPersonal ? 'accent-sky-600' : 'accent-emerald-600'}`}
                    />
                    <span className="font-semibold text-slate-800">
                      신용대출 잔액 1억 원 초과 (스트레스 가산 +0.6%p 추가 적용)
                    </span>
                  </label>
                  <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 space-y-1.5">
                    <div className="flex items-center justify-between font-extrabold text-sky-950">
                      <span>내 연봉 기준 예상 최대 대출 한도 (DSR)</span>
                      <span className="text-sm tabular-nums text-sky-700">
                        {Math.floor(maxLoanManwon / 10000)}억 {(maxLoanManwon % 10000).toLocaleString('ko-KR')}만 원
                      </span>
                    </div>
                    <p className="text-[11px] text-sky-800 tabular-nums">
                      심사금리 연 {appliedRate.toFixed(2)}% ({isMetro ? '수도권 +1.5%p' : '지방 +0.75%p'}) · 국토부 기준 {(target84 / 10000).toFixed(1)}억 (은행 담보예상 93% 약 {((target84 * 0.93) / 10000).toFixed(1)}억) 대비 {ltvRatio}%
                    </p>
                    <p className="text-[10px] text-slate-600">
                      ※ MCI/MCG 보증 미가입 시 지역별 방 공제({/서울/.test(data.region) ? '5,500만' : isMetro ? '4,800만' : '2,500~2,800만'}원) 차감, 실제 창구 심사 시 KB시세(일반/하위평균) 확인 필요
                    </p>
                  </div>
                </div>
              );
            })()}
          </AccordionCard>
        </div>
      )}
    </section>
  );
}
