'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ClipboardList,
  Compass,
  Copy,
  Download,
  ExternalLink,
  Handshake,
  MapPin,
  Phone,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  calculateMaxLandPrice,
  LandParcelItem,
  NEGOTIATION_ALTERNATIVES,
  ParcelImportance,
  ParcelStatus,
  summarizeMultiParcels,
} from '@/lib/landValuation';
import { getPropertyTypeMeta, PROPERTY_TYPES } from '@/lib/propertyTypes';
import { parseEncryptedResponse } from '@/lib/payloadCipher';
import { formatKoreanPrice, getScoreGradeInfo } from '@/lib/scoring';
import { PropertyType, RecommendedSite } from '@/types/analysis';
import type { UserMode } from '@/components/ModeSelectorModal';

interface RecommendSitesModalProps {
  isOpen: boolean;
  userMode?: UserMode;
  onClose: () => void;
  onSelectRegion: (
    region: string,
    futureOverride?: {
      currentScore?: number;
      targetScore: number;
      catalyst: string;
      targetScore10Y?: number;
    },
    propertyType?: PropertyType,
    representativeLot?: string
  ) => void;
}

const AREA_SCOPES = [
  '전국',
  '수도권 남부 (용인·평택·안성·화성)',
  '수도권 북부·서부 (파주·고양·김포·인천)',
  '충청권 (아산·천안·청주·대전·세종)',
  '부산·울산·경남',
  '대구·경북',
  '호남권 (광주·전남·전북)',
  '강원권',
  '제주권',
];

const STRATEGY_FOCUS = [
  '첨단산단·반도체/AI 일자리 배후 (과잉 지산·물류 제외)',
  '신설 철도·고속도로 IC 예정지 인접',
  '향후 3년 입주물량 부족(공급 공백) 지역',
  '데이터센터·AI시설 (전력·수자원·비주거 법령 적합)',
];

const PERSONAL_STRATEGY_FOCUS = [
  '우수 학군·예체능·AI교육 + 저평가 주거지',
  '신설 교통망(GTX·전철) 호재 + 출퇴근 편리',
  '향후 3년 신축 공급 부족(희소성) 지역',
  '전세가율 안정·실거주 가성비 유망지',
];

const PERSONAL_ALLOWED_TYPES: PropertyType[] = [
  'apt_large',
  'apt_small',
  'villa',
  'house',
  'officetel',
  'commercial',
];

const PUBLIC_REGISTERS = [
  {
    name: '1. 토지이음 (용도·건폐율·용적률)',
    url: 'https://www.eum.go.kr/web/ar/lu/luLandDet.jsp',
  },
  {
    name: '2. 국토부 토지 실거래가',
    url: 'https://rt.molit.go.kr/',
  },
  {
    name: '3. 브이월드 지적도 (맹지 확인)',
    url: 'https://map.vworld.kr/',
  },
  {
    name: '4. 인터넷등기소 (소유자·빚)',
    url: 'https://www.iros.go.kr/',
  },
];

const PARCEL_STORAGE_KEY = 'ai_realestate_land_parcels_v1';
const STATUS_ORDER: ParcelStatus[] = [
  '미접촉',
  '협의중',
  '약정',
  '계약완료',
  '매각거부',
];

function parsePriceFromText(text: string): number {
  const eokMatch = text.match(/(\d+)\s*억/);
  const manMatch = text.match(/(\d{1,4})\s*만/);
  const eok = eokMatch ? Number(eokMatch[1]) * 10000 : 0;
  const man = manMatch ? Number(manMatch[1].replace(/,/g, '')) : 0;
  return eok + man > 0 ? eok + man : 45000;
}

interface SiteLandHelperProps {
  site: RecommendedSite;
  propertyType: PropertyType;
  parcels: LandParcelItem[];
  onSaveParcels: (next: LandParcelItem[]) => void;
  onToast: (msg: string) => void;
}

/**
 * 추천된 각 후보지 카드 바로 아래에 붙는 적정 땅값 계산기 & 다필지·다지주 매입 도우미
 */
function SiteLandHelper({
  site,
  propertyType,
  parcels,
  onSaveParcels,
  onToast,
}: SiteLandHelperProps) {
  const isApartmentLike = propertyType === 'apt_large' || propertyType === 'apt_small' || propertyType === 'villa';
  const isLandOnly = propertyType === 'land';
  const [targetPrice84, setTargetPrice84] = useState(() =>
    parsePriceFromText(site.recommendedPrice84)
  );
  const [nonResSalePerPyeong, setNonResSalePerPyeong] = useState(() =>
    propertyType === 'data_center' ? 2200 : propertyType === 'commercial' ? 2800 : 780
  );
  void setNonResSalePerPyeong;
  const [farPercent, setFarPercent] = useState(200);
  const [donationRatePercent, setDonationRatePercent] = useState(20);
  const [projectYears, setProjectYears] = useState(2.5);
  const [askingPerPyeong, setAskingPerPyeong] = useState(350);

  const [lotInput, setLotInput] = useState('');
  const [areaInput, setAreaInput] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [statusInput, setStatusInput] = useState<ParcelStatus>('협의중');
  const [importanceInput, setImportanceInput] =
    useState<ParcelImportance>('핵심(필수)');
  const [memoInput, setMemoInput] = useState('');
  const [showCards, setShowCards] = useState(false);

  const valuation = useMemo(() => {
    if (isApartmentLike) {
      return calculateMaxLandPrice(site.region, {
        targetPrice84Manwon: targetPrice84,
        farPercent,
        askingLandPricePerPyeong: askingPerPyeong,
        donationRatePercent,
        projectYears,
      });
    }
    // 비주거(데이터센터·공장/지산·물류·상가)는 연면적 평당가 기준 잔여법 역산으로 34평 아파트 왜곡 차단
    const buildPerPyeong =
      propertyType === 'data_center' ? 1450 : propertyType === 'commercial' ? 680 : 480;
    const indirectPerPyeong = Math.round(nonResSalePerPyeong * 0.18);
    const residual = Math.max(0, nonResSalePerPyeong - buildPerPyeong - indirectPerPyeong);
    const usableRatio = (100 - Math.min(40, Math.max(0, donationRatePercent))) / 100;
    const financeFactor = 1 / (1 + Math.max(0.5, projectYears) * 0.075);
    const maxLandPricePerPyeong = isLandOnly
      ? askingPerPyeong
      : Math.max(
          50,
          Math.round(residual * Math.max(0.8, farPercent / 100) * usableRatio * financeFactor)
        );
    const gapPercent = Number(
      (((Math.max(1, askingPerPyeong) - maxLandPricePerPyeong) / maxLandPricePerPyeong) * 100).toFixed(1)
    );
    const verdict: '추천' | '협상필요' | '위험' =
      gapPercent > 15 ? '위험' : gapPercent > 0 ? '협상필요' : '추천';
    return {
      salePricePerPyeong: nonResSalePerPyeong,
      maxLandPricePerPyeong,
      usableLandRatePercent: 100 - donationRatePercent,
      financeCostImpactPercent: Number(((1 - financeFactor) * 100).toFixed(1)),
      gapPercent,
      verdict,
      verdictMessage: isLandOnly
        ? '단순 토지 매입은 분양 역산 대신 공시지가·실거래 평당가와 다필지 매입 현황을 기준으로 비교하세요.'
        : `연면적 평당 ${nonResSalePerPyeong.toLocaleString('ko-KR')}만 원 가정 시 원토지 적정 상한은 평당 ${maxLandPricePerPyeong.toLocaleString('ko-KR')}만 원입니다.`,
      persuasionScript: `[${site.region} 부지 협의 안내] 연면적 평당 매각/가치 ${nonResSalePerPyeong.toLocaleString('ko-KR')}만 원 기준 원토지 매입 상한선은 평당 ${maxLandPricePerPyeong.toLocaleString('ko-KR')}만 원입니다.`,
    };
  }, [
    isApartmentLike,
    isLandOnly,
    propertyType,
    site.region,
    targetPrice84,
    nonResSalePerPyeong,
    farPercent,
    askingPerPyeong,
    donationRatePercent,
    projectYears,
  ]);

  const regionParcels = useMemo(
    () => parcels.filter((p) => p.region === site.region),
    [parcels, site.region]
  );

  const multiSummary = useMemo(
    () => summarizeMultiParcels(regionParcels, valuation.maxLandPricePerPyeong),
    [regionParcels, valuation.maxLandPricePerPyeong]
  );

  const handleCopyText = (text: string, notice: string) => {
    try {
      navigator.clipboard?.writeText(text);
      onToast(notice);
    } catch {
      // 무시
    }
  };

  const handleAddParcel = (e: React.FormEvent) => {
    e.preventDefault();
    const lot = lotInput.trim();
    const area = Number(areaInput);
    const price = Number(priceInput) || askingPerPyeong;
    if (!lot || area <= 0) return;

    const newItem: LandParcelItem = {
      id: `${Date.now()}`,
      region: site.region,
      lotNumber: lot,
      areaPyeong: area,
      pricePerPyeong: price,
      status: statusInput,
      importance: importanceInput,
      ownerMemo: memoInput.trim() || undefined,
    };
    onSaveParcels([newItem, ...parcels]);
    setLotInput('');
    setAreaInput('');
    setPriceInput('');
    setMemoInput('');
  };

  const handleCycleStatus = (id: string) => {
    const next = parcels.map((p) => {
      if (p.id !== id) return p;
      const curIdx = STATUS_ORDER.indexOf(p.status);
      return { ...p, status: STATUS_ORDER[(curIdx + 1) % STATUS_ORDER.length] };
    });
    onSaveParcels(next);
  };

  const handleDeleteParcel = (id: string) => {
    onSaveParcels(parcels.filter((p) => p.id !== id));
  };

  const handleExportCsv = () => {
    if (regionParcels.length === 0) return;
    const header = [
      '지역',
      '지번',
      '구분',
      '면적(평)',
      '평당가(만원)',
      '총액(만원)',
      '상태',
      '지주메모',
    ];
    const rows = regionParcels.map((p) => [
      p.region,
      p.lotNumber,
      p.importance || '핵심(필수)',
      String(p.areaPyeong),
      String(p.pricePerPyeong),
      String(p.areaPyeong * p.pricePerPyeong),
      p.status,
      (p.ownerMemo || '').replace(/,/g, ' '),
    ]);
    const csv = '\uFEFF' + [header, ...rows].map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${site.region.replace(/\s+/g, '_')}_필지현황.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('필지 현황 엑셀(CSV) 파일이 저장되었습니다!');
  };

  return (
    <div className="mt-2 space-y-4 rounded-2xl border border-amber-200 bg-slate-50 p-4">
      {/* 1. 적정 땅값 계산기 */}
      <div className="space-y-3">
        <h4 className="text-base font-extrabold text-amber-700 flex items-center gap-1.5">
          <Calculator className="h-4 w-4" />
          <span>이 후보지 적정 땅값 계산기 (실거래 매입 기준)</span>
        </h4>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-600">
              예상 {getPropertyTypeMeta(propertyType).recommendedPriceTitle} (만원)
            </label>
            <input
              type="text"
              inputMode="numeric"
              placeholder="예: 45000"
              value={targetPrice84 === 0 ? '' : String(targetPrice84)}
              onChange={(e) => {
                const digits = e.target.value.replace(/[^0-9]/g, '');
                setTargetPrice84(digits ? Number(digits) : 0);
              }}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-base font-bold text-slate-900 tabular-nums"
            />
            <span className="block text-xs text-amber-700 font-semibold">
              = {formatKoreanPrice(targetPrice84)}원
            </span>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-600">
              용적률 (%)
            </label>
            <div className="flex gap-1">
              {[150, 200, 250].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setFarPercent(v)}
                  className={`flex-1 min-h-[44px] rounded-xl border text-sm font-bold tabular-nums ${
                    farPercent === v
                      ? 'border-amber-400 bg-amber-500 text-slate-950 font-extrabold'
                      : 'border-slate-200 bg-white text-slate-800'
                  }`}
                >
                  {v}%
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-600">
              지주 요구 땅값 (평당 만원)
            </label>
            <input
              type="text"
              inputMode="numeric"
              placeholder="예: 350"
              value={askingPerPyeong === 0 ? '' : String(askingPerPyeong)}
              onChange={(e) => {
                const digits = e.target.value.replace(/[^0-9]/g, '');
                setAskingPerPyeong(digits ? Number(digits) : 0);
              }}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-base font-bold text-slate-900 tabular-nums"
            />
          </div>
        </div>

        {/* 기부채납 비율 & 인허가 기간(금융이자) 실전 옵션 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-600">
              기부채납 비율 (도로·공원 등 제외)
            </label>
            <div className="flex gap-1">
              {[15, 20, 25].map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setDonationRatePercent(rate)}
                  className={`flex-1 min-h-[40px] rounded-xl border text-xs font-bold tabular-nums ${
                    donationRatePercent === rate
                      ? 'border-sky-400 bg-sky-500 text-slate-950 font-extrabold'
                      : 'border-slate-200 bg-white text-slate-800'
                  }`}
                >
                  {rate}% (가용 {100 - rate}%)
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-600">
              인허가·사업기간 (금융이자 반영)
            </label>
            <div className="flex gap-1">
              {[1.5, 2.5, 3.5].map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setProjectYears(yr)}
                  className={`flex-1 min-h-[40px] rounded-xl border text-xs font-bold tabular-nums ${
                    projectYears === yr
                      ? 'border-violet-400 bg-violet-500 text-slate-950 font-extrabold'
                      : 'border-slate-200 bg-white text-slate-800'
                  }`}
                >
                  {yr}년
                </button>
              ))}
            </div>
          </div>
        </div>

        <div
          className={`rounded-xl border-2 p-3.5 space-y-2 ${
            valuation.verdict === '추천'
              ? 'border-emerald-400 bg-emerald-50'
              : valuation.verdict === '협상필요'
              ? 'border-amber-400 bg-amber-50'
              : 'border-rose-400 bg-rose-50'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="block text-xs font-bold text-slate-800">
                사업성 확보 최대 땅값 (평당 상한선)
              </span>
              <span className="text-2xl font-black text-slate-900 tabular-nums">
                평당 {valuation.maxLandPricePerPyeong.toLocaleString('ko-KR')}만 원
              </span>
              <span className="block text-[11px] text-slate-600 tabular-nums">
                (기부채납 제외 가용 {valuation.usableLandRatePercent}% · 금융이자 -{valuation.financeCostImpactPercent}% 반영)
              </span>
            </div>
            <span
              className={`rounded-xl px-3 py-1.5 text-sm font-black ${
                valuation.verdict === '추천'
                  ? 'bg-emerald-500 text-slate-950'
                  : valuation.verdict === '협상필요'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-rose-500 text-white'
              }`}
            >
              {valuation.verdict === '추천'
                ? '🟢 매입 추천'
                : valuation.verdict === '협상필요'
                ? '🟡 협상 필요'
                : '🔴 매입 위험'}
            </span>
          </div>
          <p className="text-sm font-semibold text-slate-900">
            {valuation.verdictMessage}
          </p>
          <button
            type="button"
            onClick={() =>
              handleCopyText(
                valuation.persuasionScript,
                '지주 설득용 문구가 복사되었습니다!'
              )
            }
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white px-3 py-2 text-xs sm:text-sm font-bold text-slate-900 hover:bg-slate-100"
          >
            <Copy className="h-4 w-4" />
            <span>지주 설득용 문구 복사 (카톡 전송용)</span>
          </button>
        </div>
      </div>

      {/* 2. 다필지·다지주 매입 도우미 */}
      <div className="space-y-3 pt-2 border-t border-slate-200/80">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-base font-extrabold text-emerald-700 flex items-center gap-1.5">
            <ClipboardList className="h-4 w-4" />
            <span>쪼개진 필지·지주 매입 도우미</span>
          </h4>
          {regionParcels.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="min-h-[38px] inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700"
            >
              <Download className="h-3.5 w-3.5" />
              <span>엑셀(CSV) 저장</span>
            </button>
          )}
        </div>

        {/* 요약 (확보율 + 탄력 상한가 + 제척) */}
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2 text-sm">
          <div className="flex justify-between tabular-nums">
            <span className="font-bold text-slate-900">
              확보 {multiSummary.securedArea.toLocaleString('ko-KR')} /{' '}
              {multiSummary.totalArea.toLocaleString('ko-KR')}평 (
              <span className="text-emerald-600">{multiSummary.securedRate}%</span>)
            </span>
            <span className="font-bold text-amber-700">
              평균 {multiSummary.avgPrice.toLocaleString('ko-KR')}만/평
            </span>
          </div>

          {multiSummary.remainingArea > 0 && (
            <div className="rounded-lg bg-sky-50 border border-sky-400/30 p-2.5 text-xs sm:text-sm text-sky-100">
              💡 남은 땅({multiSummary.remainingArea.toLocaleString('ko-KR')}평)에는 평당
              최대{' '}
              <strong className="text-slate-900 underline">
                {multiSummary.remainingFlexibleMaxPrice.toLocaleString('ko-KR')}만 원
              </strong>
              까지 줘도 사업성이 유지됩니다.
            </div>
          )}

          {multiSummary.excludedRefusalArea > 0 && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-400/30 p-2.5 text-xs sm:text-sm text-emerald-100">
              ✂️ 외곽 매각거부 땅(
              {multiSummary.excludedRefusalArea.toLocaleString('ko-KR')}평) 빼고 설계 시
              확보율{' '}
              <strong className="text-emerald-700">
                {multiSummary.effectiveRateAfterExclusion}%
              </strong>
            </div>
          )}

          {multiSummary.coreRefusalCount > 0 && (
            <div className="rounded-lg bg-rose-50 border border-rose-400/40 p-2.5 text-xs sm:text-sm font-bold text-rose-800 flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>
                핵심 필지 {multiSummary.coreRefusalCount}곳 매각거부! 아래 우회 협상 카드
                참고
              </span>
            </div>
          )}

          <div className="flex flex-wrap gap-2 text-xs font-bold pt-1">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 ${
                multiSummary.effectiveRateAfterExclusion >= 80
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              사업승인(80%){' '}
              {multiSummary.effectiveRateAfterExclusion >= 80 ? '달성' : '미달'}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 ${
                multiSummary.effectiveRateAfterExclusion >= 95
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-slate-100 text-slate-500'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              매도청구(95%){' '}
              {multiSummary.effectiveRateAfterExclusion >= 95 ? '달성' : '미달'}
            </span>
          </div>
        </div>

        {/* 필지 입력 폼 */}
        <form onSubmit={handleAddParcel} className="grid grid-cols-2 sm:grid-cols-6 gap-2">
          <input
            type="text"
            value={lotInput}
            onChange={(e) => setLotInput(e.target.value)}
            placeholder="지번 (예: 123-4)"
            className="col-span-2 sm:col-span-2 min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 placeholder:text-slate-500"
          />
          <input
            type="number"
            value={areaInput}
            onChange={(e) => setAreaInput(e.target.value)}
            placeholder="평수"
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 placeholder:text-slate-500"
          />
          <input
            type="number"
            value={priceInput}
            onChange={(e) => setPriceInput(e.target.value)}
            placeholder={`평당(${askingPerPyeong})`}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 placeholder:text-slate-500"
          />
          <select
            value={importanceInput}
            onChange={(e) => setImportanceInput(e.target.value as ParcelImportance)}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-2 py-2 text-sm font-bold text-slate-900"
          >
            <option value="핵심(필수)">핵심(필수)</option>
            <option value="외곽(제척가능)">외곽(제척가능)</option>
          </select>
          <select
            value={statusInput}
            onChange={(e) => setStatusInput(e.target.value as ParcelStatus)}
            className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-2 py-2 text-sm font-bold text-slate-900"
          >
            {STATUS_ORDER.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={memoInput}
            onChange={(e) => setMemoInput(e.target.value)}
            placeholder="지주 메모 (예: 박씨 종중 / 양도세 걱정)"
            className="col-span-2 sm:col-span-6 min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500"
          />
          <button
            type="submit"
            className="col-span-2 sm:col-span-6 min-h-[46px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-sm font-extrabold text-slate-950 hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" />
            <span>이 후보지에 필지 추가</span>
          </button>
        </form>

        {/* 필지 목록 */}
        {regionParcels.length > 0 && (
          <div className="space-y-2">
            {regionParcels.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-slate-200 bg-white p-3 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-extrabold text-slate-900">
                      {p.lotNumber} ({p.areaPyeong.toLocaleString('ko-KR')}평)
                    </span>
                    <span className="rounded bg-slate-700 px-1.5 py-0.5 text-[11px] font-bold text-slate-800">
                      {p.importance || '핵심(필수)'}
                    </span>
                  </div>
                  <span className="text-xs text-slate-600 tabular-nums block">
                    평당 {p.pricePerPyeong.toLocaleString('ko-KR')}만 ·{' '}
                    {formatKoreanPrice(p.areaPyeong * p.pricePerPyeong)}원
                  </span>
                  {p.ownerMemo && (
                    <span className="text-xs text-amber-800 block">
                      메모: {p.ownerMemo}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleCycleStatus(p.id)}
                    className={`min-h-[38px] rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                      p.status === '계약완료'
                        ? 'bg-emerald-500 text-slate-950'
                        : p.status === '약정'
                        ? 'bg-sky-500 text-slate-950'
                        : p.status === '협의중'
                        ? 'bg-amber-500 text-slate-950'
                        : p.status === '매각거부'
                        ? 'bg-rose-500 text-white'
                        : 'bg-slate-700 text-slate-800'
                    }`}
                  >
                    {p.status} (변경)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteParcel(p.id)}
                    aria-label="삭제"
                    className="p-1.5 text-slate-500 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 안 판다는 지주 우회 협상 카드 */}
        <button
          type="button"
          onClick={() => setShowCards((v) => !v)}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs sm:text-sm font-extrabold text-amber-800"
        >
          <Handshake className="h-4 w-4" />
          <span>
            {showCards
              ? '▲ 안 판다는 지주 우회 협상 카드 닫기'
              : '▼ 안 판다는 지주 설득용 우회 협상 카드 4가지 보기'}
          </span>
        </button>

        {showCards && (
          <div className="space-y-2">
            {NEGOTIATION_ALTERNATIVES.map((card) => (
              <div
                key={card.title}
                className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5"
              >
                <h5 className="text-sm font-extrabold text-amber-700">{card.title}</h5>
                <p className="text-xs sm:text-sm text-slate-800">{card.desc}</p>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(
                      card.copyText,
                      `"${card.title}" 설득 문구가 복사되었습니다!`
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-900"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>설득 문구 복사</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * 1,000세대+ 유망 개발 후보지 추천 모달
 * (추천된 각 후보지 카드 안에 적정 땅값 계산기 & 다필지 매입 도우미 내장)
 */
export default function RecommendSitesModal({
  isOpen,
  userMode = 'pro',
  onClose,
  onSelectRegion,
}: RecommendSitesModalProps) {
  const isPersonal = userMode === 'personal';
  const visiblePropertyTypes = useMemo(
    () =>
      isPersonal
        ? PROPERTY_TYPES.filter((pt) => PERSONAL_ALLOWED_TYPES.includes(pt.id))
        : PROPERTY_TYPES,
    [isPersonal]
  );
  const strategyList = isPersonal ? PERSONAL_STRATEGY_FOCUS : STRATEGY_FOCUS;

  const [selectedPropertyType, setSelectedPropertyType] =
    useState<PropertyType>('apt_large');
  const [areaScope, setAreaScope] = useState(AREA_SCOPES[1]);
  const [focus, setFocus] = useState(STRATEGY_FOCUS[0]);

  useEffect(() => {
    if (isPersonal && !PERSONAL_ALLOWED_TYPES.includes(selectedPropertyType)) {
      setSelectedPropertyType('apt_large');
      setSites([]);
    }
    if (!strategyList.includes(focus)) {
      setFocus(strategyList[0]);
    }
  }, [isPersonal, selectedPropertyType, strategyList, focus]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sites, setSites] = useState<RecommendedSite[]>([]);
  const [expandedPublicIdx, setExpandedPublicIdx] = useState<number | null>(null);
  const [expandedHelperIdx, setExpandedHelperIdx] = useState<number | null>(null);
  const [copiedNotice, setCopiedNotice] = useState<string | null>(null);
  const [searchCompletedBanner, setSearchCompletedBanner] = useState<string | null>(null);
  const [excludedRegions, setExcludedRegions] = useState<string[]>([]);
  const [parcels, setParcels] = useState<LandParcelItem[]>([]);
  const resultsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(PARCEL_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as LandParcelItem[];
        if (Array.isArray(parsed)) setParcels(parsed);
      }
    } catch {
      // 무시
    }
  }, []);

  const saveParcels = (next: LandParcelItem[]) => {
    setParcels(next);
    try {
      localStorage.setItem(PARCEL_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // 무시
    }
  };

  if (!isOpen) return null;

  const showToast = (msg: string) => {
    setCopiedNotice(msg);
    setTimeout(() => setCopiedNotice(null), 4000);
  };

  const scrollToResultsTop = (isExtraSearch: boolean) => {
    setSearchCompletedBanner(
      isExtraSearch
        ? '이전 지역을 제외한 새로운 유망 후보지 5곳 검색이 완료되었습니다!'
        : '유망 개발 후보지 5곳 검색이 완료되었습니다! 아래 후보 1부터 확인해 보세요.'
    );
    window.setTimeout(() => {
      resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 90);
  };

  const handleRecommend = async (forceRefresh = false, excludePrevious = false) => {
    const cacheKey = `${selectedPropertyType}__${areaScope}__${focus}`;
    const nextExcluded = excludePrevious
      ? Array.from(new Set([...excludedRegions, ...sites.map((s) => s.region)]))
      : [];
    if (!excludePrevious) {
      setExcludedRegions([]);
    } else {
      setExcludedRegions(nextExcluded);
    }

    if (!forceRefresh && !excludePrevious) {
      try {
        const raw = localStorage.getItem('ai_realestate_recommend_cache_v7');
        if (raw) {
          const parsed = JSON.parse(raw) as Record<
            string,
            { cachedAt: number; sites: RecommendedSite[] }
          >;
          const hit = parsed[cacheKey];
          if (hit && Date.now() - hit.cachedAt < 6 * 60 * 60 * 1000) {
            setSites(hit.sites);
            scrollToResultsTop(false);
            return;
          }
        }
      } catch {
        // 무시
      }
    }

    setIsLoading(true);
    setErrorMsg(null);
    setExpandedHelperIdx(null);
    setExpandedPublicIdx(null);
    try {
      const res = await fetch('/api/recommend-sites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          areaScope,
          focus,
          forceRefresh: forceRefresh || excludePrevious,
          propertyType: selectedPropertyType,
          excludedRegions: nextExcluded,
        }),
      });
      const json = await parseEncryptedResponse<{
        sites?: RecommendedSite[];
        error?: string;
      }>(res);
      if (!res.ok || !json.sites) {
        throw new Error(json.error || '후보지를 불러오지 못했습니다.');
      }
      setSites(json.sites);
      scrollToResultsTop(excludePrevious);
      if (!excludePrevious) {
        try {
          const raw = localStorage.getItem('ai_realestate_recommend_cache_v7');
          const parsed = raw ? JSON.parse(raw) : {};
          parsed[cacheKey] = { cachedAt: Date.now(), sites: json.sites };
          localStorage.setItem('ai_realestate_recommend_cache_v7', JSON.stringify(parsed));
        } catch {
          // 무시
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '오류가 발생했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenRegister = (url: string, addressText: string) => {
    try {
      navigator.clipboard?.writeText(addressText);
      showToast(`"${addressText}" 복사 완료! 열린 사이트 검색창에 붙여넣기 하세요.`);
    } catch {
      // 무시
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      className="fixed inset-0 z-[2000] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-slate-50 shadow-2xl animate-fadeIn"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 헤더 */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-4 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 break-keep">
                유망 개발 후보지 추천 (5~10년 미래가치)
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                유형별 10년 실거래와 공시·법령을 보수적으로 분석해 5~10년 뒤 도약 입지를 추천합니다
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
          {copiedNotice && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-bold text-emerald-800">
              {copiedNotice}
            </div>
          )}

          {/* 권역 및 조건 선택 */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3.5">
            <div className="space-y-2">
              <label className="block text-base font-bold text-slate-900">
                0. 어떤 부동산 유형을 찾으시나요?
              </label>
              <div className="flex flex-wrap gap-1.5">
                {visiblePropertyTypes.map((pt) => (
                  <button
                    key={pt.id}
                    type="button"
                    onClick={() => {
                      setSelectedPropertyType(pt.id);
                      setSites([]);
                      setExcludedRegions([]);
                    }}
                    className={`min-h-[40px] rounded-xl px-3 py-1.5 text-xs sm:text-sm transition ${
                      selectedPropertyType === pt.id
                        ? isPersonal
                          ? 'border-2 border-sky-600 bg-white text-sky-700 font-extrabold ring-2 ring-sky-500/15 shadow-sm'
                          : 'border-2 border-emerald-600 bg-white text-emerald-700 font-extrabold ring-2 ring-emerald-500/15 shadow-sm'
                        : 'border border-slate-200 bg-slate-50/80 text-slate-700 font-semibold hover:border-slate-400 hover:text-slate-900'
                    }`}
                  >
                    {pt.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="block text-base font-bold text-slate-900">
                1. 어느 지역을 찾아볼까요?
              </label>
              <div className="flex flex-wrap gap-2">
                {AREA_SCOPES.map((area) => (
                  <button
                    key={area}
                    type="button"
                    onClick={() => setAreaScope(area)}
                    className={`min-h-[44px] rounded-xl px-3.5 py-2 text-sm transition ${
                      areaScope === area
                        ? 'border-2 border-emerald-600 bg-white text-emerald-700 font-extrabold ring-2 ring-emerald-500/15 shadow-sm'
                        : 'border border-slate-200 bg-slate-50/80 text-slate-700 font-semibold hover:border-emerald-300 hover:text-slate-900'
                    }`}
                  >
                    {area}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="block text-base font-bold text-slate-900">
                2. 어떤 조건으로 찾을까요?
              </label>
              <div className="flex flex-wrap gap-2">
                {strategyList.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setFocus(item)}
                    className={`min-h-[44px] rounded-xl px-3.5 py-2 text-sm transition ${
                      focus === item
                        ? isPersonal
                          ? 'border-2 border-sky-600 bg-white text-sky-700 font-extrabold ring-2 ring-sky-500/15 shadow-sm'
                          : 'border-2 border-emerald-600 bg-white text-emerald-700 font-extrabold ring-2 ring-emerald-500/15 shadow-sm'
                        : 'border border-slate-200 bg-slate-50/80 text-slate-700 font-semibold hover:border-slate-400 hover:text-slate-900'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleRecommend(false)}
              disabled={isLoading}
              className="w-full min-h-[54px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-base font-extrabold text-slate-950 transition hover:bg-emerald-400 active:scale-[0.99] disabled:opacity-50"
            >
              <Sparkles className={`h-5 w-5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>
                {isLoading
                  ? '전국 공공데이터 조회 · AI 정밀 채점 중... (약 20~35초 소요)'
                  : '유망 개발 후보지 5곳 추천받기'}
              </span>
            </button>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
              {errorMsg}
            </div>
          )}

          {/* 추천 결과 카드 */}
          {sites.length > 0 && (
            <div ref={resultsRef} className="space-y-4 scroll-mt-3">
              {searchCompletedBanner && (
                <div className="flex items-center gap-2 rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-extrabold text-emerald-900 shadow-sm animate-fadeIn">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>{searchCompletedBanner}</span>
                </div>
              )}
              {sites.map((site, idx) => {
                const curGrade = getScoreGradeInfo(site.currentScore);
                const futGrade = getScoreGradeInfo(site.futureScore5Y);
                const scoreDiff = site.futureScore5Y - site.currentScore;
                const isRegOpen = expandedPublicIdx === idx;
                const isHelperOpen = expandedHelperIdx === idx;
                const fullQuery = site.representativeLot
                  ? `${site.region} ${site.representativeLot}`
                  : `${site.region} ${site.sampleAreaHint}`;

                return (
                  <div
                    key={idx}
                    className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="shrink-0 whitespace-nowrap rounded-lg bg-emerald-50 px-2.5 py-0.5 text-xs font-extrabold text-emerald-700">
                            후보 {idx + 1}
                          </span>
                          <h3 className="text-lg font-extrabold text-slate-900">
                            {site.region}
                          </h3>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-sky-700 flex items-center gap-1">
                          <MapPin className="h-4 w-4 shrink-0" />
                          <span>
                            {getPropertyTypeMeta(selectedPropertyType).shortLabel} 유망 일대:{' '}
                            {site.sampleAreaHint}
                            {site.representativeLot
                              ? ` (중심 지번: ${site.representativeLot})`
                              : ''}
                          </span>
                        </p>
                      </div>

                      {/* 현재 점수 -> 5년 뒤 점수 변화 배지 */}
                      <div className="flex flex-col items-end gap-1">
                        <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                          <span
                            className={`rounded-xl border px-2.5 py-1 text-xs font-bold ${curGrade.bgClass} ${curGrade.borderClass} ${curGrade.colorClass}`}
                          >
                            현재(요약) {site.currentScore}점
                          </span>
                          <span className="text-slate-500 font-bold">→</span>
                          <span
                            className={`rounded-xl border px-3 py-1 text-sm font-extrabold ${futGrade.bgClass} ${futGrade.borderClass} ${futGrade.colorClass}`}
                          >
                            5년 뒤 {site.futureScore5Y}점 ({scoreDiff >= 0 ? `+${scoreDiff}` : scoreDiff}▲)
                          </span>
                          {site.futureScore10Y && (
                            <span className="rounded-xl border border-violet-400/50 bg-violet-50 px-2.5 py-1 text-xs font-extrabold text-violet-800">
                              10년 뒤 {site.futureScore10Y}점
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                            {`${
                              [
                                /국토부 실거래/.test(site.supplyGapReason || ''),
                                /브이월드 실조회/.test(site.developabilityCheck || ''),
                                /선행지표 실측/.test(site.scoreJumpReason || ''),
                              ].filter(Boolean).length
                            }/3종 실측 검증 · 보수적 채점`}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            정밀 분석 시 4단계 실측·과거 궤적이 함께 열립니다
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 왜 5년 뒤 80점 이상으로 오르는가? 핵심 개발 가치 박스 */}
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-sm leading-relaxed text-emerald-950">
                      <strong className="text-emerald-700 block mb-0.5">
                        📈 왜 5년 뒤 {site.futureScore5Y}점이 되나요? (개발 가치 근거)
                      </strong>
                      {site.scoreJumpReason}
                    </div>

                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-800">
                      <p>
                        <strong className="text-emerald-700">• 개발 호재:</strong>{' '}
                        {site.catalystSummary}
                      </p>
                      <p>
                        <strong className="text-sky-700">• 수급·가격:</strong>{' '}
                        {site.supplyGapReason}
                      </p>
                      <p>
                        <strong className="text-amber-700">
                          • {getPropertyTypeMeta(selectedPropertyType).recommendedPriceTitle}:
                        </strong>{' '}
                        {site.recommendedPrice84}
                      </p>
                      <p>
                        <strong className="text-rose-700">• 땅 확인 포인트:</strong>{' '}
                        {site.landCheckTip}
                      </p>
                      {site.developabilityCheck && (
                        <p>
                          <strong className="text-emerald-700">• 개발 가능 검증(기개발·예정·불가 제외):</strong>{' '}
                          {site.developabilityCheck}
                        </p>
                      )}
                    </div>

                    {/* 인근 부동산 & 시골 이장님/면사무소 바로 연결 */}
                    <div className="rounded-xl border border-sky-200 bg-slate-50 p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-sky-700">
                          <Phone className="h-4 w-4 shrink-0" />
                          인근 부동산 · {site.isRuralArea ? '이장님/마을·면사무소' : '지역'} 바로 연결
                        </span>
                        {site.isRuralArea && (
                          <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                            시골(읍·면·리) 지역
                          </span>
                        )}
                      </div>

                      {site.localContacts && site.localContacts.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {site.localContacts.map((contact, cIdx) => {
                            const hasPhone = Boolean(contact.phone && contact.phone.trim().length > 0);
                            const telDigits = (contact.phone || '').replace(/[^0-9]/g, '');
                            return (
                              <div
                                key={`${contact.name}-${cIdx}`}
                                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
                              >
                                <div className="min-w-0">
                                  <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 mb-0.5">
                                    {contact.role}
                                  </span>
                                  <p className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                                    {contact.name}
                                  </p>
                                  {contact.addressHint && (
                                    <p className="text-[11px] text-slate-500 truncate">
                                      {contact.addressHint}
                                    </p>
                                  )}
                                </div>

                                {hasPhone ? (
                                  <a
                                    href={`tel:${telDigits}`}
                                    className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 active:scale-95 transition"
                                  >
                                    <Phone className="h-3.5 w-3.5" />
                                    <span className="tabular-nums">{contact.phone}</span>
                                  </a>
                                ) : (
                                  <a
                                    href={`https://search.naver.com/search.naver?query=${encodeURIComponent(
                                      `${site.region} ${contact.name} 전화번호`
                                    )}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-[11px] font-bold text-sky-800 hover:bg-sky-500/25"
                                  >
                                    <span>번호 찾기</span>
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <a
                          href={`https://map.naver.com/p/search/${encodeURIComponent(
                            `${site.region} ${site.representativeLot || ''} 공인중개사`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50"
                        >
                          <span>📍 네이버 지도 인근 부동산 전체 보기</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        </a>

                        <a
                          href={`https://search.naver.com/search.naver?query=${encodeURIComponent(
                            site.isRuralArea
                              ? `${site.region} ${site.representativeLot || ''} 마을회관 이장 면사무소 전화번호`
                              : `${site.region} 주민센터 전화번호`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-50"
                        >
                          <span>
                            {site.isRuralArea
                              ? '🏡 이장님 · 마을회관 · 면사무소 찾기'
                              : '🏛️ 관할 주민센터 연락처 찾기'}
                          </span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        </a>
                      </div>
                    </div>

                    {/* 후보지별 액션 버튼 */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectRegion(
                            site.region,
                            {
                              currentScore: site.currentScore,
                              targetScore: site.futureScore5Y,
                              catalyst: site.scoreJumpReason,
                              targetScore10Y: site.futureScore10Y,
                            },
                            selectedPropertyType,
                            site.representativeLot
                          );
                          onClose();
                        }}
                        className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-400"
                      >
                        <Search className="h-4 w-4" />
                        <span>이 동네 정밀 점수 보기</span>
                      </button>

                      {!isPersonal && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedHelperIdx(isHelperOpen ? null : idx)
                          }
                          className={`min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-extrabold transition ${
                            isHelperOpen
                              ? 'border-amber-400 bg-amber-500 text-slate-950'
                              : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-500/30'
                          }`}
                        >
                          <Calculator className="h-4 w-4" />
                          <span>
                            {isHelperOpen
                              ? '땅값 계산 · 매입 도우미 닫기'
                              : '땅값 계산 · 토지 매입 도우미'}
                          </span>
                        </button>
                      )}
                    </div>

                    {/* 공적장부 확인 */}
                    <button
                      type="button"
                      onClick={() => setExpandedPublicIdx(isRegOpen ? null : idx)}
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-800 hover:border-slate-400"
                    >
                      {isRegOpen
                        ? '▲ 중심 지번 공적장부 닫기'
                        : '▼ 중심 지번 공적장부 확인 (토지이음·실거래·지적도·등기)'}
                    </button>

                    {isRegOpen && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        {PUBLIC_REGISTERS.map((reg) => (
                          <button
                            key={reg.name}
                            type="button"
                            onClick={() => handleOpenRegister(reg.url, fullQuery)}
                            className="min-h-[44px] flex items-center justify-between gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2 text-left text-sm font-bold text-sky-800 hover:bg-sky-50"
                          >
                            <span>{reg.name}</span>
                            <ExternalLink className="h-4 w-4 shrink-0" />
                          </button>
                        ))}
                      </div>
                    )}

                    {/* 후보지 전용 땅값 계산기 & 매입 도우미 아코디언 (기업·개발자 모드 전용) */}
                    {!isPersonal && isHelperOpen && (
                      <SiteLandHelper
                        site={site}
                        propertyType={selectedPropertyType}
                        parcels={parcels}
                        onSaveParcels={saveParcels}
                        onToast={showToast}
                      />
                    )}
                  </div>
                );
              })}

              {/* 방금 나온 지역 제외하고 새로운 후보지 더 추천받기 */}
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-sm font-extrabold text-slate-900">
                    다른 지역도 더 찾아보시겠어요?
                  </p>
                  <p className="text-xs text-slate-600">
                    방금 추천된 지역을 제외하고 완전히 새로운 유망 후보지를 다시 찾아드립니다.
                    {excludedRegions.length > 0 && ` (누적 제외 ${excludedRegions.length}곳)`}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleRecommend(true, true)}
                  className="shrink-0 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-sm font-extrabold text-white shadow-sm disabled:opacity-50 transition"
                >
                  <Sparkles className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                  <span>
                    {isLoading ? '새로운 5곳 찾는 중...' : '이 지역 외 추천받기'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
