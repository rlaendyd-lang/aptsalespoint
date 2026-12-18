'use client';

import { useState } from 'react';
import {
  CheckSquare,
  ChevronDown,
  ExternalLink,
  Search,
  ShieldAlert,
  Square,
} from 'lucide-react';
import { getPersonalAssetMeta, TRANSACTION_TYPES } from '@/lib/propertyTypes';
import {
  PersonalAssetType,
  RegionAnalysisResult,
  TransactionType,
} from '@/types/analysis';

interface PersonalDealChecklistCardProps {
  data?: RegionAnalysisResult | null;
  assetType: PersonalAssetType;
  transactionType: TransactionType;
  onSelectQuickRegion?: (region: string) => void;
}

interface CheckItem {
  id: string;
  title: string;
  detail: string;
  critical?: boolean;
}

function getChecklistItems(
  assetType: PersonalAssetType,
  transactionType: TransactionType
): CheckItem[] {
  if (assetType === 'land') {
    return [
      {
        id: 'land-road',
        title: '지목상 도로(도) vs 현황도로 · 사도 지분 확인 (맹지 여부)',
        detail: '지적도상 도로가 아닌 현황도로·사도(사유지)는 지주 사용승낙서나 사도 지분 확보 없이는 건축허가가 제한될 수 있습니다.',
        critical: true,
      },
      {
        id: 'land-zone',
        title: '용도지역 및 3대 개발제한 규제(그린벨트·상수원·군사)',
        detail: '토지이음에서 계획관리·주거지역인지, 건폐율·용적률과 개발행위 제한이 없는지 확인하세요.',
        critical: true,
      },
      {
        id: 'land-jimok',
        title: '지목 확인 (농취증 미발급 시 보증금 몰수 · 임야 분묘기지권)',
        detail: '전·답은 기한 내 농지취득자격증명(농취증) 미발급 시 입찰보증금이 몰수되며, 임야는 분묘기지권·법정지상권·경사도를 현장 확인해야 합니다.',
        critical: true,
      },
      {
        id: 'land-share',
        title: '공유 지분 · 권리산정기준일 이후 지분쪼개기(현금청산) 여부',
        detail: '지분쪼개기 물건은 지자체 권리산정기준일 이후 분할 시 입주권 없이 현금청산 대상이 될 수 있으니 등기부·고시를 확인하세요.',
        critical: true,
      },
    ];
  }

  if (assetType === 'commercial') {
    if (transactionType === 'presale') {
      return [
        {
          id: 'com-pre-price',
          title: '인근 기축 상가 실거래 평당가 대비 분양가 거품 체크',
          detail: '시행사 제시 수익률(렌트프리 제외 착시)이 아닌 실제 주변 월세 시세로 연 5%+ 나오는지 계산하세요.',
          critical: true,
        },
        {
          id: 'com-pre-biz',
          title: '지구단위계획 권장·불허 업종 및 전용률 확인',
          detail: '상가 전용률이 50% 미만이면 실사용 면적이 크게 줄어들며, 업종 제한 여부를 확인해야 합니다.',
        },
        {
          id: 'com-pre-rti',
          title: '상업용 대출 RTI(1.5배 이상) · 부가세 환급 조건',
          detail: '임대업 이자상환비율(RTI) 미달 시 대출 한도가 줄어들 수 있습니다.',
        },
      ];
    }
    if (transactionType === 'rent') {
      return [
        {
          id: 'com-rent-law',
          title: '상가임대차보호법 환산보증금 & 10년 계약갱신요구권',
          detail: '보증금+(월세×100)이 지역별 환산보증금 기준 내인지 확인해 법적 보호를 받으세요.',
          critical: true,
        },
        {
          id: 'com-rent-use',
          title: '건축물대장 용도(1·2종 근린생활) 및 영업허가 가능 여부',
          detail: '음식점·카페·학원 등 창업 업종이 해당 호실 용도·정화조 용량에 맞는지 확인하세요.',
          critical: true,
        },
        {
          id: 'com-rent-right',
          title: '바닥·시설 권리금 적정성 및 원상복구 범위 특약',
          detail: '이전 임차인의 원상복구 의무 승계 여부를 계약서 특약으로 명확히 하세요.',
        },
      ];
    }
    return [
      {
        id: 'com-buy-tenant',
        title: '기존 세입자 이사(명도)·갱신권(10년) 확인',
        detail: '잔여 계약기간과 임대료 인상 제한(연 5% 상한)을 확인한 뒤 수익률을 산정하세요.',
        critical: true,
      },
      {
        id: 'com-buy-vac',
        title: '주변 공실률 및 관리비(공실 시 소유자 부담) 체크',
        detail: '공실 3~6개월 발생 시 대출이자와 관리비를 감당할 여유 자금을 확보하세요.',
      },
    ];
  }

  if (transactionType === 'rent') {
    return [
      {
        id: 'rent-hug',
        title: 'HUG 전세보증보험 가입 가능 여부 (공시가 126% 이내)',
        detail: '특히 빌라·오피스텔은 공시가격×126% 이하 전세가여야 보증보험 가입이 가능합니다.',
        critical: true,
      },
      {
        id: 'rent-debt',
        title: '등기부등본 선순위 근저당 · 신탁 · 가압류 및 다주택 선순위 보증금',
        detail: '다가구는 기존 세입자 보증금 총액(확정일자부여현황) + 내 보증금이 시세 70% 이내여야 안전합니다.',
        critical: true,
      },
      {
        id: 'rent-illegal',
        title: '건축물대장 위반건축물(불법 증축) 등재 여부',
        detail: '위반건축물은 전세대출과 전세보증보험이 거절되므로 반드시 사전 열람하세요.',
      },
      {
        id: 'rent-special',
        title: '계약 특약: "잔금 다음 날까지 근저당 미설정 · 보증보험 불가 시 무효"',
        detail: '대항력 발생 전 집주인의 추가 대출을 막는 필수 안전 특약을 꼭 넣으세요.',
      },
    ];
  }

  // 아파트 외(오피스텔/빌라/단독) 분양 또는 매입 + 아파트 매입 체크리스트
  return [
    {
      id: 'buy-price',
      title: '국토부 실거래가 대비 호가/분양가 안전마진 확인',
      detail: '최근 3~6개월 동일 평형 실거래와 경매 낙찰가율을 비교해 고점 매수를 피하세요.',
      critical: true,
    },
    {
      id: 'buy-illegal',
      title: '건축물대장 위반건축물 · 대지지분 · 주차대수 확인',
      detail: '오피스텔(업무용 vs 주거용 주택수), 빌라/단독(불법증축·자주식 주차)을 꼭 확인하세요.',
      critical: true,
    },
    {
      id: 'buy-rights',
      title: '등기부등본 압류·가처분·선순위 임차권 및 명도 조건',
      detail: '잔금 시 말소 조건과 기존 세입자 퇴거(명도) 일정을 계약서에 명시하세요.',
    },
  ];
}

/**
 * 개인용 거래방식·유형별 맞춤 체크리스트 (토지·상가·오피스텔·빌라·단독 매입/전세 전용)
 * - 아파트 분양(줍줍)과 분리되어 해당 자산에 꼭 필요한 등기·지적도·보증보험 체크를 제공합니다.
 */
export default function PersonalDealChecklistCard({
  data,
  assetType,
  transactionType,
  onSelectQuickRegion,
}: PersonalDealChecklistCardProps) {
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [showOnbidChecklist, setShowOnbidChecklist] = useState(false);
  const assetMeta = getPersonalAssetMeta(assetType);
  const txMeta =
    TRANSACTION_TYPES.find((t) => t.id === transactionType) || TRANSACTION_TYPES[1];
  const txLabel =
    assetType === 'commercial' && transactionType === 'rent'
      ? txMeta.commercialLabel || '임대·월세'
      : txMeta.label;

  const items = getChecklistItems(assetType, transactionType);
  const checkedCount = items.filter((it) => checkedIds[it.id]).length;

  const toggle = (id: string) => {
    setCheckedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section className="rounded-3xl border border-sky-200/90 bg-white p-4 sm:p-6 shadow-[0_6px_24px_rgba(2,132,199,0.08)] space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[10px] font-extrabold text-sky-700">
            <ShieldAlert className="h-3 w-3" />
            {assetMeta.emoji} {assetMeta.label} · {txLabel} 전용 체크
          </span>
          <h3 className="text-base sm:text-lg font-black text-slate-900">
            계약 전 반드시 확인할 {assetMeta.label}({txLabel}) 핵심 체크리스트
          </h3>
          <p className="text-xs text-slate-500">
            {assetType === 'land'
              ? '맹지·지분쪼개기·개발제한 구역 물림을 막기 위한 필수 확인 항목입니다.'
              : assetType === 'commercial'
              ? '고분양가·공실·권리금·상가임대차 분쟁을 막기 위한 필수 확인 항목입니다.'
              : transactionType === 'rent'
              ? '깡통전세·위반건축물·선순위 근저당 피해를 막기 위한 필수 확인 항목입니다.'
              : '사기·위반건축물·고분양가 물림을 막기 위한 필수 확인 항목입니다.'}
          </p>
        </div>

        <div className="rounded-2xl border border-sky-200 bg-sky-50 px-3 py-1.5 text-center">
          <span className="block text-[10px] font-bold text-sky-700">점검 완료</span>
          <span className="text-sm font-black text-sky-900 tabular-nums">
            {checkedCount} / {items.length}
          </span>
        </div>
      </div>

      <div className="space-y-2">
        {items.map((item) => {
          const checked = Boolean(checkedIds[item.id]);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => toggle(item.id)}
              className={`w-full text-left rounded-2xl border p-3.5 transition flex items-start gap-3 ${
                checked
                  ? 'border-sky-300 bg-sky-50/60'
                  : item.critical
                  ? 'border-amber-200 bg-amber-50/40 hover:border-sky-300'
                  : 'border-slate-200 bg-white hover:border-sky-300'
              }`}
            >
              {checked ? (
                <CheckSquare className="h-4 w-4 text-sky-600 shrink-0 mt-0.5" />
              ) : (
                <Square className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`text-xs sm:text-sm font-extrabold ${
                      checked ? 'text-sky-800 line-through' : 'text-slate-900'
                    }`}
                  >
                    {item.title}
                  </span>
                  {item.critical && !checked && (
                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                      필수
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">{item.detail}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* 전 유형 경·공매 및 신탁·당해세 접이식 필수 체크 (기본 접힘) */}
      <div className="rounded-2xl border border-amber-200/90 bg-amber-50/40 p-3 space-y-2">
        <button
          type="button"
          onClick={() => setShowOnbidChecklist((v) => !v)}
          className="w-full flex items-center justify-between gap-2 text-left text-xs font-extrabold text-amber-900"
        >
          <span>경·공매 · 담보신탁 · 당해세 필수 체크 (보증금·배당요구·인도명령)</span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 transition-transform ${
              showOnbidChecklist ? 'rotate-180' : ''
            }`}
          />
        </button>
        {showOnbidChecklist && (
          <ul className="space-y-1.5 text-[11px] text-slate-700 leading-relaxed pt-1 border-t border-amber-200/70">
            <li>
              • <b>담보신탁 매물</b>: 등기부상 소유자가 신탁사인 경우 임대차 계약 전 <b>신탁원부</b> 발급 및 신탁사(우선수익자) 서면 임대 동의를 반드시 확인하세요.
            </li>
            <li>
              • <b>압류공매 당해세 법정기일 예외</b>: 개정 세법에 따라 임차인의 확정일자가 당해세(재산세·종부세) 법정기일보다 빠르면 보증금이 우선 변제될 수 있습니다.
            </li>
            <li>
              • <b>법원 경매 선순위·특수권리</b>: 말소기준권리보다 앞선 대항력 임차인의 <b>배당요구 여부</b>, 전입세대열람내역, 유치권·법정지상권·가처분 등 특수권리를 확인하세요.
            </li>
            <li>
              • <b>보증금 · 인도명령 차이</b>: 법원 경매는 최저매각가의 10%·인도명령이 가능하지만, 온비드 공매는 <b>내가 써낸 입찰가의 10%</b>가 보증금이며 인도명령이 없어 명도소송이 필요할 수 있습니다.
            </li>
            <li className="pt-1 flex flex-wrap gap-2">
              <a
                href="https://www.onbid.co.kr"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-800 hover:bg-amber-50"
              >
                온비드 공매 조회 ↗
              </a>
              <a
                href="https://www.courtauction.go.kr"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-lg border border-sky-300 bg-white px-2.5 py-1 text-[11px] font-bold text-sky-800 hover:bg-sky-50"
              >
                대법원 경매정보 ↗
              </a>
            </li>
            <li>
              • <b>유찰 저감·감정시점</b>: 공매는 매주 10%씩 최대 50% 저감되므로 회차별 저감가와 감정평가 기준시점 시세 괴리를 비교하세요.
            </li>
          </ul>
        )}
      </div>

      {/* 공적장부 바로가기 (토지이음·브이월드·인터넷등기소·건축물대장) */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
        <span className="block text-xs font-extrabold text-slate-800">
          공식 사이트에서 직접 무료·열람 확인하기
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { name: '토지이음 (용도·규제)', url: 'https://www.eum.go.kr/web/ar/lu/luLandDet.jsp' },
            { name: '브이월드 지적도', url: 'https://map.vworld.kr/' },
            { name: '인터넷등기소 (근저당)', url: 'https://www.iros.go.kr/' },
            { name: '국토부 실거래가', url: 'https://rt.molit.go.kr/' },
          ].map((link) => (
            <a
              key={link.name}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-between gap-1 rounded-xl border border-sky-200 bg-white px-2.5 py-2 text-[11px] font-bold text-sky-800 hover:bg-sky-50 transition"
            >
              <span className="truncate">{link.name}</span>
              <ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          ))}
        </div>

        {!data && onSelectQuickRegion && (
          <button
            type="button"
            onClick={() =>
              onSelectQuickRegion(
                assetType === 'land'
                  ? '경기도 안성시 원곡면'
                  : assetType === 'commercial'
                  ? '서울특별시 강남구 개포동'
                  : '서울특별시 마포구 아현동'
              )
            }
            className="w-full mt-2 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-sky-500 transition"
          >
            <Search className="h-3.5 w-3.5" />
            <span>
              대표 {assetMeta.label} 지역 바로 분석해보기
            </span>
          </button>
        )}
      </div>
    </section>
  );
}
