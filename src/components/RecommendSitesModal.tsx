'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Calculator,
  CheckCircle2,
  ClipboardList,
  Compass,
  Copy,
  ExternalLink,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  calculateMaxLandPrice,
  LandParcelItem,
} from '@/lib/landValuation';
import { formatKoreanPrice, getScoreGradeInfo } from '@/lib/scoring';
import { RecommendedSite } from '@/types/analysis';

interface RecommendSitesModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentRegion: string;
  currentDefaultPrice84: number;
  onSelectRegion: (region: string) => void;
}

const AREA_SCOPES = [
  '전국',
  '수도권 남부 (용인·평택·안성·화성)',
  '수도권 북부·서부 (파주·고양·김포·인천)',
  '충청권 (아산·천안·청주·대전·세종)',
  '영남·호남·강원',
];

const STRATEGY_FOCUS = [
  '산단·대기업 일자리 배후 + 저평가',
  '신설 철도·고속도로 IC 예정지 인접',
  '향후 3년 입주물량 부족(공급 공백) 지역',
];

const PARCEL_STORAGE_KEY = 'ai_realestate_land_parcels_v1';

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

const STATUS_ORDER: LandParcelItem['status'][] = [
  '미접촉',
  '협의중',
  '약정',
  '계약완료',
];

/**
 * 70대 어르신도 쓰기 쉬운 유망 개발지 추천 & 토지 매입 도우미 모달
 */
export default function RecommendSitesModal({
  isOpen,
  onClose,
  currentRegion,
  currentDefaultPrice84,
  onSelectRegion,
}: RecommendSitesModalProps) {
  const [activeTab, setActiveTab] = useState<'recommend' | 'landwork'>('recommend');

  // 탭 1: 유망 후보지 추천 상태
  const [areaScope, setAreaScope] = useState(AREA_SCOPES[1]);
  const [focus, setFocus] = useState(STRATEGY_FOCUS[0]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sites, setSites] = useState<RecommendedSite[]>([]);
  const [expandedPublicIdx, setExpandedPublicIdx] = useState<number | null>(null);
  const [copiedNotice, setCopiedNotice] = useState<string | null>(null);

  // 탭 2: 적정 땅값 계산기 상태
  const [workRegion, setWorkRegion] = useState(currentRegion);
  const [targetPrice84, setTargetPrice84] = useState(currentDefaultPrice84 || 45500);
  const [farPercent, setFarPercent] = useState(200);
  const [askingPerPyeong, setAskingPerPyeong] = useState(350);

  // 탭 2: 필지 매입 기록장 상태
  const [parcels, setParcels] = useState<LandParcelItem[]>([]);
  const [lotInput, setLotInput] = useState('');
  const [areaInput, setAreaInput] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [statusInput, setStatusInput] = useState<LandParcelItem['status']>('협의중');

  useEffect(() => {
    setWorkRegion(currentRegion);
    if (currentDefaultPrice84 > 0) {
      setTargetPrice84(currentDefaultPrice84);
    }
  }, [currentRegion, currentDefaultPrice84]);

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

  const valuation = useMemo(
    () =>
      calculateMaxLandPrice(workRegion, {
        targetPrice84Manwon: targetPrice84,
        farPercent,
        askingLandPricePerPyeong: askingPerPyeong,
      }),
    [workRegion, targetPrice84, farPercent, askingPerPyeong]
  );

  // 현재 작업 지역 필지 집계
  const regionParcels = useMemo(
    () => parcels.filter((p) => p.region === workRegion),
    [parcels, workRegion]
  );

  const parcelSummary = useMemo(() => {
    const totalArea = regionParcels.reduce((s, p) => s + p.areaPyeong, 0);
    const securedArea = regionParcels
      .filter((p) => p.status === '약정' || p.status === '계약완료')
      .reduce((s, p) => s + p.areaPyeong, 0);
    const totalCostManwon = regionParcels.reduce(
      (s, p) => s + p.areaPyeong * p.pricePerPyeong,
      0
    );
    const securedRate =
      totalArea > 0 ? Math.round((securedArea / totalArea) * 1000) / 10 : 0;
    const avgPrice = totalArea > 0 ? Math.round(totalCostManwon / totalArea) : 0;
    return { totalArea, securedArea, securedRate, avgPrice, totalCostManwon };
  }, [regionParcels]);

  if (!isOpen) return null;

  const showToast = (msg: string) => {
    setCopiedNotice(msg);
    setTimeout(() => setCopiedNotice(null), 4000);
  };

  const handleRecommend = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/recommend-sites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ areaScope, focus }),
      });
      const json = (await res.json()) as {
        sites?: RecommendedSite[];
        error?: string;
      };
      if (!res.ok || !json.sites) {
        throw new Error(json.error || '후보지를 불러오지 못했습니다.');
      }
      setSites(json.sites);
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

  const handleCopyPersuasion = () => {
    try {
      navigator.clipboard?.writeText(valuation.persuasionScript);
      showToast('지주 설명용 문구가 복사되었습니다! 카톡이나 문자에 붙여넣기 하세요.');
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
      region: workRegion,
      lotNumber: lot,
      areaPyeong: area,
      pricePerPyeong: price,
      status: statusInput,
    };
    saveParcels([newItem, ...parcels]);
    setLotInput('');
    setAreaInput('');
    setPriceInput('');
  };

  const handleCycleStatus = (id: string) => {
    const next = parcels.map((p) => {
      if (p.id !== id) return p;
      const curIdx = STATUS_ORDER.indexOf(p.status);
      const nextStatus = STATUS_ORDER[(curIdx + 1) % STATUS_ORDER.length];
      return { ...p, status: nextStatus };
    });
    saveParcels(next);
  };

  const handleDeleteParcel = (id: string) => {
    saveParcels(parcels.filter((p) => p.id !== id));
  };

  const parsePriceFromText = (text: string): number => {
    const eokMatch = text.match(/(\d+)\s*억/);
    const manMatch = text.match(/(\d{1,4})\s*만/);
    const eok = eokMatch ? Number(eokMatch[1]) * 10000 : 0;
    const man = manMatch ? Number(manMatch[1].replace(/,/g, '')) : 0;
    return eok + man > 0 ? eok + man : 45000;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[93vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl border border-[#334155] bg-[#0F172A] shadow-2xl animate-fadeIn"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 헤더 */}
        <div className="flex items-center justify-between gap-3 border-b border-[#334155] bg-[#1E293B] px-4 py-4 sm:px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white">
                유망 개발지 · 토지 매입 도우미
              </h2>
              <p className="text-xs sm:text-sm text-slate-300">
                후보지 추천부터 적정 땅값 계산·필지 동의율까지 한눈에
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-xl border border-[#475569] bg-[#0F172A] p-2.5 text-slate-300 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 큰 상단 2개 탭 */}
        <div className="border-b border-[#334155] bg-[#1E293B]/60 px-4 py-2.5">
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#0F172A] p-1 border border-[#475569]">
            <button
              type="button"
              onClick={() => setActiveTab('recommend')}
              className={`min-h-[46px] flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-sm font-extrabold transition ${
                activeTab === 'recommend'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Compass className="h-4 w-4 shrink-0" />
              <span>유망 후보지 찾기</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('landwork')}
              className={`min-h-[46px] flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-sm font-extrabold transition ${
                activeTab === 'landwork'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Calculator className="h-4 w-4 shrink-0" />
              <span>땅값 계산 · 필지 기록</span>
            </button>
          </div>
        </div>

        {/* 스크롤 본문 */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {copiedNotice && (
            <div className="rounded-xl border border-emerald-400/60 bg-emerald-500/20 p-3.5 text-sm font-bold text-emerald-200">
              {copiedNotice}
            </div>
          )}

          {activeTab === 'recommend' ? (
            <>
              {/* 권역 및 조건 선택 */}
              <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 space-y-3.5">
                <div className="space-y-2">
                  <label className="block text-base font-bold text-white">
                    1. 어느 지역을 찾아볼까요?
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {AREA_SCOPES.map((area) => (
                      <button
                        key={area}
                        type="button"
                        onClick={() => setAreaScope(area)}
                        className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
                          areaScope === area
                            ? 'border-emerald-400 bg-emerald-500 text-slate-950 font-extrabold'
                            : 'border-[#475569] bg-[#0F172A] text-slate-200 hover:border-slate-400'
                        }`}
                      >
                        {area}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <label className="block text-base font-bold text-white">
                    2. 어떤 조건으로 찾을까요?
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {STRATEGY_FOCUS.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setFocus(item)}
                        className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
                          focus === item
                            ? 'border-sky-400 bg-sky-500 text-slate-950 font-extrabold'
                            : 'border-[#475569] bg-[#0F172A] text-slate-200 hover:border-slate-400'
                        }`}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleRecommend}
                  disabled={isLoading}
                  className="w-full min-h-[54px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-base font-extrabold text-slate-950 transition hover:bg-emerald-400 active:scale-[0.99] disabled:opacity-50"
                >
                  <Sparkles className={`h-5 w-5 ${isLoading ? 'animate-spin' : ''}`} />
                  <span>
                    {isLoading
                      ? '유망 후보지 5곳을 실시간 찾는 중...'
                      : '유망 개발 후보지 5곳 추천받기'}
                  </span>
                </button>
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/15 p-3.5 text-sm text-rose-200">
                  {errorMsg}
                </div>
              )}

              {/* 추천 결과 카드 */}
              {sites.length > 0 && (
                <div className="space-y-4">
                  {sites.map((site, idx) => {
                    const grade = getScoreGradeInfo(site.expectedScore);
                    const isRegOpen = expandedPublicIdx === idx;
                    const fullQuery = `${site.region} ${site.sampleAreaHint}`;

                    return (
                      <div
                        key={idx}
                        className="rounded-2xl border border-[#475569] bg-[#1E293B] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="rounded-lg bg-emerald-500/20 px-2.5 py-0.5 text-xs font-extrabold text-emerald-300">
                                후보 {idx + 1}
                              </span>
                              <h3 className="text-lg font-extrabold text-white">
                                {site.region}
                              </h3>
                            </div>
                            <p className="mt-1 text-sm font-semibold text-sky-300 flex items-center gap-1">
                              <MapPin className="h-4 w-4 shrink-0" />
                              <span>검토 일대: {site.sampleAreaHint}</span>
                            </p>
                          </div>

                          <span
                            className={`rounded-xl border px-3 py-1.5 text-sm font-extrabold tabular-nums ${grade.bgClass} ${grade.borderClass} ${grade.colorClass}`}
                          >
                            예상 {site.expectedScore}점 ({grade.grade})
                          </span>
                        </div>

                        <div className="space-y-2 rounded-xl border border-[#334155] bg-[#0F172A]/80 p-3.5 text-sm leading-relaxed text-slate-200">
                          <p>
                            <strong className="text-emerald-300">• 개발 호재:</strong>{' '}
                            {site.catalystSummary}
                          </p>
                          <p>
                            <strong className="text-sky-300">• 수급·가격:</strong>{' '}
                            {site.supplyGapReason}
                          </p>
                          <p>
                            <strong className="text-amber-300">• 권장 분양가(84㎡):</strong>{' '}
                            {site.recommendedPrice84}
                          </p>
                          <p>
                            <strong className="text-rose-300">• 땅 확인 포인트:</strong>{' '}
                            {site.landCheckTip}
                          </p>
                        </div>

                        {/* 큰 액션 버튼 3개 */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectRegion(site.region);
                              onClose();
                            }}
                            className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-emerald-400"
                          >
                            <Search className="h-4 w-4" />
                            <span>이 동네 분양점수 보기</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setWorkRegion(site.region);
                              setTargetPrice84(parsePriceFromText(site.recommendedPrice84));
                              setActiveTab('landwork');
                            }}
                            className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/60 bg-amber-500/20 px-3 py-2.5 text-sm font-extrabold text-amber-200 hover:bg-amber-500/30"
                          >
                            <Calculator className="h-4 w-4" />
                            <span>적정 땅값 계산 &amp; 필지 기록</span>
                          </button>
                        </div>

                        {/* 4대 공적장부 원클릭 펼치기 */}
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPublicIdx(isRegOpen ? null : idx)
                          }
                          className="w-full min-h-[46px] rounded-xl border border-[#475569] bg-[#0F172A] px-3 py-2 text-sm font-bold text-slate-200 hover:border-slate-400"
                        >
                          {isRegOpen
                            ? '▲ 공적장부(토지이음·실거래·지적도·등기) 닫기'
                            : '▼ 공적장부 4종 확인하기 (토지이음·실거래·지적도·등기)'}
                        </button>

                        {isRegOpen && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                            {PUBLIC_REGISTERS.map((reg) => (
                              <button
                                key={reg.name}
                                type="button"
                                onClick={() => handleOpenRegister(reg.url, fullQuery)}
                                className="min-h-[46px] flex items-center justify-between gap-2 rounded-xl border border-sky-400/40 bg-sky-500/10 px-3 py-2 text-left text-sm font-bold text-sky-200 hover:bg-sky-500/20"
                              >
                                <span>{reg.name}</span>
                                <ExternalLink className="h-4 w-4 shrink-0" />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            /* 탭 2: 적정 땅값 계산기 & 필지 매입 동의율 기록장 */
            <div className="space-y-5">
              {/* ① 지주 협상용 적정 땅값 역산 계산기 */}
              <div className="rounded-2xl border border-amber-400/40 bg-[#1E293B] p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base sm:text-lg font-extrabold text-white">
                      1. 이 땅 얼마에 사야 남을까? (적정 땅값 계산기)
                    </h3>
                    <p className="text-sm text-slate-300">
                      대상 동네: <strong className="text-emerald-300">{workRegion}</strong>
                    </p>
                  </div>
                </div>

                {/* 입력 3칸 */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-sm font-bold text-slate-200">
                      예상 분양가 (84㎡, 만원)
                    </label>
                    <input
                      type="number"
                      step={500}
                      value={targetPrice84}
                      onChange={(e) => setTargetPrice84(Number(e.target.value) || 0)}
                      className="w-full min-h-[48px] rounded-xl border border-[#475569] bg-[#0F172A] px-3 py-2 text-base font-bold text-white tabular-nums focus:border-amber-400 focus:outline-none"
                    />
                    <span className="block text-xs text-amber-300 font-semibold">
                      = {formatKoreanPrice(targetPrice84)}원
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-sm font-bold text-slate-200">
                      적용 용적률 (%)
                    </label>
                    <div className="flex gap-1.5">
                      {[150, 200, 250].map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setFarPercent(v)}
                          className={`flex-1 min-h-[48px] rounded-xl border text-sm font-bold tabular-nums ${
                            farPercent === v
                              ? 'border-amber-400 bg-amber-500 text-slate-950 font-extrabold'
                              : 'border-[#475569] bg-[#0F172A] text-slate-200'
                          }`}
                        >
                          {v}%
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-sm font-bold text-slate-200">
                      지주 요구 땅값 (평당 만원)
                    </label>
                    <input
                      type="number"
                      step={10}
                      value={askingPerPyeong}
                      onChange={(e) => setAskingPerPyeong(Number(e.target.value) || 0)}
                      className="w-full min-h-[48px] rounded-xl border border-[#475569] bg-[#0F172A] px-3 py-2 text-base font-bold text-white tabular-nums focus:border-emerald-400 focus:outline-none"
                    />
                    <span className="block text-xs text-slate-300">
                      지주가 부르는 평당 가격
                    </span>
                  </div>
                </div>

                {/* 신호등 결과 박스 */}
                <div
                  className={`rounded-2xl border-2 p-4 space-y-2.5 ${
                    valuation.verdict === '추천'
                      ? 'border-emerald-400 bg-emerald-500/15'
                      : valuation.verdict === '협상필요'
                      ? 'border-amber-400 bg-amber-500/15'
                      : 'border-rose-400 bg-rose-500/15'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="block text-sm font-bold text-slate-200">
                        사업성 확보 최대 땅값 (평당 상한선)
                      </span>
                      <span className="text-2xl sm:text-3xl font-black text-white tabular-nums">
                        평당 {valuation.maxLandPricePerPyeong.toLocaleString('ko-KR')}만 원
                      </span>
                    </div>

                    <span
                      className={`rounded-xl px-4 py-2 text-base font-black ${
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
                        ? '🟡 가격 협상 필요'
                        : '🔴 매입 위험'}
                    </span>
                  </div>

                  <p className="text-sm sm:text-base font-semibold text-slate-100 leading-relaxed">
                    {valuation.verdictMessage}
                  </p>

                  <button
                    type="button"
                    onClick={handleCopyPersuasion}
                    className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-[#0F172A]/80 px-3 py-2 text-sm font-bold text-white hover:bg-[#0F172A]"
                  >
                    <Copy className="h-4 w-4" />
                    <span>지주 설득용 설명 문구 복사하기 (카톡 전송용)</span>
                  </button>
                </div>
              </div>

              {/* ② 4대 공적장부 원클릭 확인 */}
              <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 space-y-3">
                <h3 className="text-base font-extrabold text-white">
                  2. 땅 규제·시세·등기 한 번에 확인하기
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PUBLIC_REGISTERS.map((reg) => (
                    <button
                      key={reg.name}
                      type="button"
                      onClick={() => handleOpenRegister(reg.url, workRegion)}
                      className="min-h-[48px] flex items-center justify-between gap-2 rounded-xl border border-sky-400/40 bg-[#0F172A] px-3.5 py-2.5 text-left text-sm font-bold text-sky-200 hover:border-sky-400"
                    >
                      <span>{reg.name}</span>
                      <ExternalLink className="h-4 w-4 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>

              {/* ③ 내 토지 매입 진행률 기록장 (동의율 80% / 95%) */}
              <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 space-y-4">
                <div className="flex items-center gap-2">
                  <ClipboardList className="h-5 w-5 text-emerald-400" />
                  <div>
                    <h3 className="text-base font-extrabold text-white">
                      3. 필지별 매입 진행률 기록장 ({workRegion})
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-300">
                      필지를 적어두면 사업승인(80%)·매도청구(95%) 달성률을 자동 계산합니다
                    </p>
                  </div>
                </div>

                {/* 확보율 요약 */}
                <div className="rounded-xl border border-[#475569] bg-[#0F172A]/85 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
                    <div>
                      <span className="text-xs text-slate-300 block">
                        확보 면적 / 전체 등록 면적
                      </span>
                      <span className="text-lg font-extrabold text-white">
                        {parcelSummary.securedArea.toLocaleString('ko-KR')}평 /{' '}
                        {parcelSummary.totalArea.toLocaleString('ko-KR')}평 (
                        <span className="text-emerald-400">
                          {parcelSummary.securedRate}%
                        </span>
                        )
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-xs text-slate-300 block">평균 평당가</span>
                      <span className="text-lg font-extrabold text-amber-300">
                        {parcelSummary.avgPrice.toLocaleString('ko-KR')}만 원
                      </span>
                    </div>
                  </div>

                  <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        parcelSummary.securedRate >= 95
                          ? 'bg-emerald-400'
                          : parcelSummary.securedRate >= 80
                          ? 'bg-sky-400'
                          : 'bg-amber-400'
                      }`}
                      style={{ width: `${Math.min(100, parcelSummary.securedRate)}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs font-bold">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                        parcelSummary.securedRate >= 80
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      사업계획승인 기준(80%){' '}
                      {parcelSummary.securedRate >= 80 ? '달성!' : '미달'}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                        parcelSummary.securedRate >= 95
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      매도청구 기준(95%){' '}
                      {parcelSummary.securedRate >= 95 ? '달성!' : '미달'}
                    </span>
                  </div>
                </div>

                {/* 필지 추가 폼 */}
                <form
                  onSubmit={handleAddParcel}
                  className="grid grid-cols-2 sm:grid-cols-5 gap-2"
                >
                  <input
                    type="text"
                    value={lotInput}
                    onChange={(e) => setLotInput(e.target.value)}
                    placeholder="지번 (예: 123-4)"
                    className="col-span-2 sm:col-span-2 min-h-[46px] rounded-xl border border-[#475569] bg-[#0F172A] px-3 py-2 text-base text-white placeholder:text-slate-400"
                  />
                  <input
                    type="number"
                    value={areaInput}
                    onChange={(e) => setAreaInput(e.target.value)}
                    placeholder="평수 (평)"
                    className="min-h-[46px] rounded-xl border border-[#475569] bg-[#0F172A] px-3 py-2 text-base text-white placeholder:text-slate-400"
                  />
                  <input
                    type="number"
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    placeholder={`평당(${askingPerPyeong})`}
                    className="min-h-[46px] rounded-xl border border-[#475569] bg-[#0F172A] px-3 py-2 text-base text-white placeholder:text-slate-400"
                  />
                  <select
                    value={statusInput}
                    onChange={(e) =>
                      setStatusInput(e.target.value as LandParcelItem['status'])
                    }
                    className="col-span-2 sm:col-span-1 min-h-[46px] rounded-xl border border-[#475569] bg-[#0F172A] px-2 py-2 text-sm font-bold text-white"
                  >
                    {STATUS_ORDER.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="col-span-2 sm:col-span-5 min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-base font-extrabold text-slate-950 hover:bg-emerald-400"
                  >
                    <Plus className="h-5 w-5" />
                    <span>필지 추가하기</span>
                  </button>
                </form>

                {/* 등록된 필지 리스트 */}
                {regionParcels.length > 0 && (
                  <div className="space-y-2">
                    {regionParcels.map((p) => (
                      <div
                        key={p.id}
                        className="rounded-xl border border-[#475569] bg-[#0F172A]/80 p-3 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="space-y-0.5">
                          <span className="text-base font-extrabold text-white block">
                            {p.lotNumber} ({p.areaPyeong.toLocaleString('ko-KR')}평)
                          </span>
                          <span className="text-sm text-slate-300 tabular-nums">
                            평당 {p.pricePerPyeong.toLocaleString('ko-KR')}만 원 · 총{' '}
                            {formatKoreanPrice(p.areaPyeong * p.pricePerPyeong)}원
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCycleStatus(p.id)}
                            className={`min-h-[40px] rounded-lg px-3 py-1.5 text-sm font-extrabold ${
                              p.status === '계약완료'
                                ? 'bg-emerald-500 text-slate-950'
                                : p.status === '약정'
                                ? 'bg-sky-500 text-slate-950'
                                : p.status === '협의중'
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-slate-700 text-slate-200'
                            }`}
                          >
                            {p.status} (눌러서 변경)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteParcel(p.id)}
                            aria-label="삭제"
                            className="p-2 text-slate-400 hover:text-rose-400"
                          >
                            <Trash2 className="h-5 w-5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
