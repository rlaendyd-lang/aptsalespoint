'use client';

import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  ShieldAlert,
} from 'lucide-react';
import { getPersonalAssetMeta, TRANSACTION_TYPES } from '@/lib/propertyTypes';
import {
  PersonalAssetType,
  RegionAnalysisResult,
  TransactionType,
} from '@/types/analysis';

interface PersonalAssetScorecardProps {
  data: RegionAnalysisResult;
  assetType: PersonalAssetType;
  transactionType: TransactionType;
}

interface SignalItem {
  title: string;
  tone: 'emerald' | 'amber' | 'rose';
  badge: string;
  desc: string;
}

/**
 * 개인용 전 부동산 유형(아파트·오피스텔·빌라·상가·단독·토지) × 거래방식(분양·매입·전월세)
 * 맞춤형 4대 정밀 점수표 + 실측 치명 리스크 신호등 카드
 */
export default function PersonalAssetScorecard({
  data,
  assetType,
  transactionType,
}: PersonalAssetScorecardProps) {
  const assetMeta = getPersonalAssetMeta(assetType);
  const txMeta =
    TRANSACTION_TYPES.find((t) => t.id === transactionType) || TRANSACTION_TYPES[0];
  const txLabel =
    assetType === 'commercial' && transactionType === 'rent'
      ? txMeta.commercialLabel || '임대·월세'
      : txMeta.label;

  const off = data.officialData;
  const vworld = off?.vworldLandInfo;
  const courtRate = off?.courtAuction?.avgWinningRatePercent;
  const onbid = off?.onbidAuction;
  const jeonseRatio = off?.jeonseRatioPercent;
  const unsold = off?.futureIndicators?.unsoldHousingCount ?? 0;
  const supplyStatus = off?.futureIndicators?.supplyPressureStatus;
  const hasRegAlert = (vworld?.regulatoryAlerts?.length ?? 0) > 0;
  const landRatio =
    off?.landAvgPerPyeongManwon && vworld?.officialLandPricePerPyeongManwon
      ? Number((off.landAvgPerPyeongManwon / vworld.officialLandPricePerPyeongManwon).toFixed(1))
      : null;

  const scoreRows = [
    {
      label: assetMeta.scoreLabels.location,
      score: data.scores.locationInfra.score,
      max: 30,
      hint: data.scores.locationInfra.highlights?.[0] || data.scores.locationInfra.rationale,
    },
    {
      label: assetMeta.scoreLabels.priceSupply,
      score: data.scores.priceSupply.score,
      max: 30,
      hint: data.scores.priceSupply.highlights?.[0] || data.scores.priceSupply.rationale,
    },
    {
      label: assetMeta.scoreLabels.policyDev,
      score: data.scores.policyDev.score,
      max: 20,
      hint: data.scores.policyDev.highlights?.[0] || data.scores.policyDev.rationale,
    },
    {
      label: assetMeta.scoreLabels.sentiment,
      score: data.scores.sentimentMomentum.score,
      max: 20,
      hint:
        data.scores.sentimentMomentum.highlights?.[0] ||
        data.scores.sentimentMomentum.rationale,
    },
  ];

  // 유형 × 거래방식별 실측 핵심 리스크 신호등 구성
  const signals: SignalItem[] = [];

  if (assetType === 'commercial') {
    signals.push(
      onbid?.sampleCount && onbid.avgMinBidRatePercent > 0 && onbid.avgMinBidRatePercent < 70
        ? {
            title: '상권 공실 · 공매 위험',
            tone: 'rose',
            badge: `주의 · 최저가율 ${onbid.avgMinBidRatePercent}%`,
            desc: '주변 상가 공매 유찰·할인이 감지됩니다. 고분양가·임대료 거품과 공매 인도명령 부재(명도소송)에 유의하세요.',
          }
        : {
            title: '상권 활력 · 공실 방어',
            tone: 'emerald',
            badge: '양호',
            desc: '배후 세대와 유동인구 대비 극단적인 상권 침체 신호가 감지되지 않았습니다.',
          }
    );
    signals.push(
      (off?.futureIndicators?.populationChangePercent ?? 0) < -1
        ? {
            title: '배후 세대수 추이',
            tone: 'amber',
            badge: `인구 ${off?.futureIndicators?.populationChangePercent}%`,
            desc: '인구가 소폭 감소 중이므로 고정 수요가 탄탄한 1층·코너·병원/학원 업종을 우선 보세요.',
          }
        : {
            title: '배후 세대 · 집객력',
            tone: 'emerald',
            badge: '배후 탄탄',
            desc: '주거 배후수요가 유지·유입되는 상권으로 생활밀착 업종 임차 수요에 유리합니다.',
          }
    );
    signals.push({
      title: '대출(RTI) · 세금·업종',
      tone: 'amber',
      badge: 'RTI 1.5배·취득세 4.6%',
      desc: '상가는 임대업 이자상환비율(RTI 1.5배 이상)과 지구단위계획 권장/불허 업종을 꼭 확인하세요.',
    });
  } else if (assetType === 'officetel' || assetType === 'villa') {
    signals.push(
      typeof jeonseRatio === 'number' && jeonseRatio >= 80
        ? {
            title: '깡통전세 · 역전세 경보',
            tone: 'rose',
            badge: `위험 · 전세가율 ${jeonseRatio}%`,
            desc: '전세가율 80% 이상 고위험 구간입니다. HUG 공시가 126% 이내인지 반드시 검증하세요.',
          }
        : typeof jeonseRatio === 'number' && jeonseRatio > 0
        ? {
            title: '전세가율 · 보증금 안전',
            tone: jeonseRatio >= 72 ? 'amber' : 'emerald',
            badge: `전세가율 ${jeonseRatio}%`,
            desc:
              jeonseRatio >= 72
                ? '보통 수준입니다. 계약 전 선순위 근저당과 HUG 보증보험 가입 여부를 꼭 확인하세요.'
                : '전세가율이 안정 구간으로 깡통전세 위험이 상대적으로 낮습니다.',
          }
        : {
            title: 'HUG 126% 보증 한도',
            tone: 'amber',
            badge: '사전 확인 필수',
            desc: '오피스텔·빌라는 공시가×126% 이내 보증금 여부와 위반건축물 등재 여부를 확인하세요.',
          }
    );
    signals.push(
      supplyStatus === '공급과잉경고' || unsold >= 1500
        ? {
            title: '인근 공급과잉 · 공실 주의',
            tone: 'amber',
            badge: '공급 많음',
            desc: '주변 신규 입주·인허가 물량이 많아 월세 하락 또는 임차인 구하기 경쟁이 생길 수 있습니다.',
          }
        : {
            title: '공급 수급 균형',
            tone: 'emerald',
            badge: '수급 적정',
            desc: '단기 입주 폭탄 없이 역세권·직주근접 임차 수요를 안정적으로 흡수하는 편입니다.',
          }
    );
    signals.push(
      typeof courtRate === 'number' && courtRate > 0 && courtRate < 75
        ? {
            title: '경매 하방 · 환금성',
            tone: 'rose',
            badge: `낙찰가율 ${courtRate}%`,
            desc: '경매 낙찰가율이 75% 미만으로 매매 환금성이 약하므로 시세 대비 저렴한 급매만 검토하세요.',
          }
        : {
            title: '경매 하방 · 세제 체크',
            tone: 'emerald',
            badge: assetType === 'officetel' ? '주택수 여부 확인' : '하방 지지',
            desc:
              assetType === 'officetel'
                ? '주거용 전입 시 주택수에 포함될 수 있으므로 세제(취득·종부)와 수익률을 함께 따져보세요.'
                : '노후 빌라의 경우 권리산정기준일 이후 신축·지분쪼개기(현금청산) 여부와 대지지분을 꼭 확인하세요.',
          }
    );
  } else if (assetType === 'land') {
    signals.push(
      hasRegAlert
        ? {
            title: '개발제한 · 규제 구역 경보',
            tone: 'rose',
            badge: `규제 ${vworld?.regulatoryAlerts?.[0] || '확인 필요'}`,
            desc: '그린벨트·상수원·군사보호 등 건축 행위가 엄격히 제한되는 구역이 감지되었습니다.',
          }
        : {
            title: '용도지역 · 3대 규제 없음',
            tone: 'emerald',
            badge: vworld?.landUseZones?.[0] || '규제 통과',
            desc: '개발제한·상수원·군사보호 등 치명적 건축 불가 규제가 감지되지 않았습니다.',
          }
    );
    signals.push(
      landRatio && landRatio >= 5
        ? {
            title: '공시지가 대비 고평가 주의',
            tone: 'rose',
            badge: `공시지가의 ${landRatio}배`,
            desc: '인근 실거래가가 공시지가 대비 5배 이상 높습니다. 기획부동산·고평가 매물에 주의하세요.',
          }
        : landRatio
        ? {
            title: '공시지가 대비 가격 적정',
            tone: landRatio <= 3 ? 'emerald' : 'amber',
            badge: `공시지가의 ${landRatio}배`,
            desc:
              landRatio <= 3
                ? '공시지가 대비 저평가 구간으로 토지 매입 가성비가 양호합니다.'
                : '평균적인 실거래가 수준입니다. 지목(대지 vs 전·답·임야) 전용 비용을 포함해 계산하세요.',
          }
        : {
            title: '맹지 · 지목(도로 접도) 체크',
            tone: 'amber',
            badge: '지적도 필수 확인',
            desc: '개인 토지 매입 전 지적도상 4m 이상 도로와 접해 있는지(맹지 아님) 반드시 확인하세요.',
          }
    );
    signals.push(
      onbid && onbid.sampleCount > 0 && onbid.avgMinBidRatePercent > 0
        ? {
            title: '공매 · 농취증 · 취득세',
            tone: onbid.avgMinBidRatePercent < 70 ? 'rose' : 'amber',
            badge: '보증금=입찰가10% · 농취증주의',
            desc: `주변 공매 ${onbid.sampleCount}건(평균 최저가율 ${onbid.avgMinBidRatePercent}%). 온비드는 내 입찰가 10%가 보증금·인도명령이 없으며, 전·답은 농취증 미발급 시 보증금이 몰수됩니다.`,
          }
        : {
            title: '농취증 · 분묘 · 취득세',
            tone: 'amber',
            badge: '취득세 3.4~4.6%',
            desc: '전·답은 기한 내 농취증 미발급 시 보증금이 몰수되며, 임야는 분묘기지권·경사도·산지전용 허가를 확인하세요.',
          }
    );
  } else if (assetType === 'house') {
    signals.push({
      title: '다가구 선순위 보증금 체크',
      tone: 'amber',
      badge: '확정일자 열람 필수',
      desc: '다가구 매입·전세 시 기존 세입자 선순위 보증금 합계가 시세의 70% 이내인지 반드시 확인하세요.',
    });
    signals.push(
      hasRegAlert
        ? {
            title: '용도지역 · 증축 제한',
            tone: 'rose',
            badge: '규제 확인',
            desc: '자연녹지·보전지역 등은 건폐율·용적률이 낮아 증축·신축이 제한됩니다.',
          }
        : {
            title: '도로 접도 · 대지가치',
            tone: 'emerald',
            badge: vworld?.landUseZones?.[0] || '주거용 양호',
            desc: '단독·다가구는 건물 감가보다 토지 대지지분과 4m 이상 도로 접도 여부가 핵심 가치입니다.',
          }
    );
    signals.push({
      title: '위반건축물 · 수선비 체크',
      tone: 'amber',
      badge: '건축물대장 확인',
      desc: '불법 증축(옥탑·베란다 확장) 등재 시 대출이 거절되고 매년 이행강제금이 부과됩니다.',
    });
  } else {
    // 아파트
    signals.push(
      typeof courtRate === 'number' && courtRate > 0 && courtRate < 78
        ? {
            title: '시세 하방 · 경매 주의',
            tone: 'amber',
            badge: `낙찰가율 ${courtRate}%`,
            desc: '최근 경매 낙찰가율이 다소 낮아 급매 가격과 전세가율 안전 마진을 꼼꼼히 따져야 합니다.',
          }
        : {
            title: '시세 방어 · 환금성',
            tone: 'emerald',
            badge: '거래·하방 양호',
            desc: '아파트 실거래 환금성과 경매 낙찰 지지선이 비교적 안정적인 편입니다.',
          }
    );
    signals.push(
      supplyStatus === '공급과잉경고' || unsold >= 1500
        ? {
            title: '향후 입주물량 · 미분양',
            tone: 'amber',
            badge: '물량 많음',
            desc:
              transactionType === 'rent'
                ? '입주 물량이 많아 전세 가격은 안정적이나 역전세(보증금 반환) 여부를 확인하세요.'
                : '인근 입주·미분양 물량이 있어 급매·할인 분양 조건을 유리하게 협상할 수 있습니다.',
          }
        : {
            title: '입주·미분양 수급',
            tone: 'emerald',
            badge: '수급 안정',
            desc: '향후 3년간 과도한 공급 폭탄 없이 실거주 가격 방어가 가능한 수급 흐름입니다.',
          }
    );
    const isRegulatedCore = /서울.*(강남|서초|송파|용산)/.test(data.region || '');
    const est84Price = off?.aptTradeAvg84 ?? data.priceBenchmark?.defaultTargetPrice84 ?? 0;
    const isOver15Eok = est84Price > 150000;
    signals.push({
      title:
        transactionType === 'presale'
          ? '청약·특공·자금 여력'
          : transactionType === 'rent'
          ? '전세보증보험 · 대항력'
          : '주담대 DSR · 취득세',
      tone:
        transactionType === 'purchase' && (isRegulatedCore || isOver15Eok)
          ? 'amber'
          : 'emerald',
      badge:
        transactionType === 'presale'
          ? '가점/특공 확인'
          : transactionType === 'rent'
          ? 'HUG 보증 권장'
          : isRegulatedCore
          ? '규제 LTV 50%'
          : isOver15Eok
          ? '15억↑ 스트레스 DSR'
          : 'LTV 70~80%',
      desc:
        transactionType === 'presale'
          ? '청약·특공 탭에서 내 가점·다자녀·신생아 특공 자격과 자금 여력을 바로 점검하세요.'
          : transactionType === 'rent'
          ? '전입신고·확정일자와 함께 HUG 전세보증보험 가입으로 보증금을 100% 보호하세요.'
          : isRegulatedCore
          ? '강남3구·용산구 규제지역은 주담대 LTV 50% 제한 및 토지거래허가·자금조달계획서 대상 여부를 확인하세요.'
          : isOver15Eok
          ? '시세 15억 초과 구간은 스트레스 DSR 상향(3.0%p)이 적용되므로 3장 대출 계산기에서 실제 한도를 먼저 확인하세요.'
          : '3장 대출 계산기에서 내 연봉·현금 기준 월 상환 부담을 바로 확인하세요.',
    });
  }

  const toneMap = {
    emerald: {
      box: 'border-emerald-200 bg-emerald-50/70',
      badge: 'bg-emerald-100 text-emerald-800',
      Icon: CheckCircle2,
      iconColor: 'text-emerald-600',
    },
    amber: {
      box: 'border-amber-200 bg-amber-50/70',
      badge: 'bg-amber-100 text-amber-800',
      Icon: AlertTriangle,
      iconColor: 'text-amber-600',
    },
    rose: {
      box: 'border-rose-200 bg-rose-50/70',
      badge: 'bg-rose-100 text-rose-800',
      Icon: ShieldAlert,
      iconColor: 'text-rose-600',
    },
  } as const;

  return (
    <section className="rounded-3xl border border-sky-200/90 bg-white p-4 sm:p-5 shadow-[0_6px_24px_rgba(2,132,199,0.08)] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-5 w-5 text-sky-600 shrink-0" />
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
              {assetMeta.emoji} {assetMeta.label} ({txLabel}) 맞춤 점수표 · 리스크 체크
            </h3>
            <p className="text-[11px] text-slate-500">
              선택한 유형과 거래 방식에 맞춰 4대 핵심 평가 항목과 치명적 주의 신호를 바로 보여줍니다
            </p>
          </div>
        </div>
        <span className="rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[10px] font-extrabold text-sky-700">
          100점 정밀 기준
        </span>
      </div>

      {/* 2x2 유형별 핵심 점수표 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {scoreRows.map((row) => {
          const pct = Math.min(100, Math.round((row.score / row.max) * 100));
          return (
            <div
              key={row.label}
              className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-800">{row.label}</span>
                <span className="text-xs font-black text-sky-700 tabular-nums">
                  {row.score} / {row.max}점 ({pct}%)
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full rounded-full bg-sky-600 transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-600 line-clamp-1">{row.hint}</p>
            </div>
          );
        })}
      </div>

      {/* 유형 × 거래방식별 치명 리스크 신호등 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {signals.map((sig) => {
          const st = toneMap[sig.tone];
          const Icon = st.Icon;
          return (
            <div key={sig.title} className={`rounded-2xl border p-3 space-y-1.5 ${st.box}`}>
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-900">
                  <Icon className={`h-3.5 w-3.5 ${st.iconColor} shrink-0`} />
                  {sig.title}
                </span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${st.badge}`}>
                  {sig.badge}
                </span>
              </div>
              <p className="text-[11px] text-slate-700 leading-relaxed">{sig.desc}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
