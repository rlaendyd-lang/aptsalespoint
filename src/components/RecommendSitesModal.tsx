'use client';

import { useEffect, useMemo, useState } from 'react';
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

const STATUS_ORDER: ParcelStatus[] = [
  '미접촉',
  '협의중',
  '약정',
  '계약완료',
  '매각거부',
];

/**
 * 70대 어르신도 쓰기 쉬운 유망 개발지 추천 & 다필지·다지주 토지 매입 도우미 모달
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
  const [statusInput, setStatusInput] = useState<ParcelStatus>('협의중');
  const [importanceInput, setImportanceInput] = useState<ParcelImportance>('핵심(필수)');
  const [memoInput, setMemoInput] = useState('');
  const [showNegotiationCards, setShowNegotiationCards] = useState(false);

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

  const regionParcels = useMemo(
    () => parcels.filter((p) => p.region === workRegion),
    [parcels, workRegion]
  );

  const multiSummary = useMemo(
    () => summarizeMultiParcels(regionParcels, valuation.maxLandPricePerPyeong),
    [regionParcels, valuation.maxLandPricePerPyeong]
  );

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

  const handleCopyText = (text: string, notice: string) => {
    try {
      navigator.clipboard?.writeText(text);
      showToast(notice);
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
      importance: importanceInput,
      ownerMemo: memoInput.trim() || undefined,
    };
    saveParcels([newItem, ...parcels]);
    setLotInput('');
    setAreaInput('');
    setPriceInput('');
    setMemoInput('');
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

  const handleExportCsv = () => {
    if (regionParcels.length === 0) return;
    const header = ['지역', '지번', '구분', '면적(평)', '평당가(만원)', '총액(만원)', '상태', '지주메모'];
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
    a.download = `${workRegion.replace(/\s+/g, '_')}_필지현황.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('필지 현황 엑셀(CSV) 파일이 저장되었습니다!');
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
                후보지 추천부터 다필지 단가·동의율·협상까지 한눈에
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

              {sites.length > 0 && (
                <div className="space-y-4">
                  {sites.map((site, idx) => {
                    const grade = getScoreGradeInfo(site.expectedScore);
                    const isRegOpen = expandedPublicIdx === idx;
                    const fullQuery = site.representativeLot
                      ? `${site.region} ${site.representativeLot}`
                      : `${site.region} ${site.sampleAreaHint}`;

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
                              <span>
                                1,000세대+ 가용 일대: {site.sampleAreaHint}
                                {site.representativeLot
                                  ? ` (중심 지번: ${site.representativeLot})`
                                  : ''}
                              </span>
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
            /* 탭 2: 적정 땅값 계산기 & 다필지·다지주 매입 관리 */
            <div className="space-y-5">
              {/* ① 적정 땅값 역산 계산기 */}
              <div className="rounded-2xl border border-amber-400/40 bg-[#1E293B] p-4 space-y-4">
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-white">
                    1. 이 땅 얼마에 사야 남을까? (적정 땅값 계산기)
                  </h3>
                  <p className="text-sm text-slate-300">
                    대상 동네: <strong className="text-emerald-300">{workRegion}</strong>
                  </p>
                </div>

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
                  </div>
                </div>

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
                    onClick={() =>
                      handleCopyText(
                        valuation.persuasionScript,
                        '지주 설득용 문구가 복사되었습니다!'
                      )
                    }
                    className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-[#0F172A]/80 px-3 py-2 text-sm font-bold text-white hover:bg-[#0F172A]"
                  >
                    <Copy className="h-4 w-4" />
                    <span>지주 설득용 설명 문구 복사하기 (카톡 전송용)</span>
                  </button>
                </div>
              </div>

              {/* ② 다필지·다지주 매입 진행률 기록장 */}
              <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ClipboardList className="h-5 w-5 text-emerald-400" />
                    <div>
                      <h3 className="text-base sm:text-lg font-extrabold text-white">
                        2. 쪼개진 필지·지주별 작업장 ({workRegion})
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-300">
                        남은 땅 탄력 상한가 계산 · 외곽 제척 · 엑셀 저장 지원
                      </p>
                    </div>
                  </div>

                  {regionParcels.length > 0 && (
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-3 py-1.5 text-sm font-bold text-emerald-300 hover:bg-emerald-500/25"
                    >
                      <Download className="h-4 w-4" />
                      <span>엑셀(CSV) 저장</span>
                    </button>
                  )}
                </div>

                {/* 확보율 & 잔여 필지 탄력 상한가 요약 */}
                <div className="rounded-xl border border-[#475569] bg-[#0F172A]/90 p-3.5 space-y-3">
                  <div className="grid grid-cols-2 gap-3 tabular-nums">
                    <div>
                      <span className="text-xs text-slate-300 block">
                        확보 면적 / 전체 면적
                      </span>
                      <span className="text-lg font-extrabold text-white">
                        {multiSummary.securedArea.toLocaleString('ko-KR')} /{' '}
                        {multiSummary.totalArea.toLocaleString('ko-KR')}평 (
                        <span className="text-emerald-400">
                          {multiSummary.securedRate}%
                        </span>
                        )
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-xs text-slate-300 block">
                        전체 평균 평당가
                      </span>
                      <span className="text-lg font-extrabold text-amber-300">
                        {multiSummary.avgPrice.toLocaleString('ko-KR')}만 원
                      </span>
                    </div>
                  </div>

                  {/* 잔여 필지 탄력 상한가 박스 */}
                  {multiSummary.remainingArea > 0 && (
                    <div className="rounded-xl border border-sky-400/40 bg-sky-500/10 p-3 text-sm text-sky-100">
                      <span className="font-bold text-sky-300 block mb-0.5">
                        💡 남은 땅({multiSummary.remainingArea.toLocaleString('ko-KR')}평) 협상 한도
                      </span>
                      기확보 단가를 반영할 때, 남은 필지에는 평당 최대{' '}
                      <strong className="text-white text-base underline">
                        {multiSummary.remainingFlexibleMaxPrice.toLocaleString('ko-KR')}만 원
                      </strong>
                      까지 줘도 전체 사업성이 유지됩니다.
                    </div>
                  )}

                  {/* 외곽 매각거부 필지 제척 시뮬레이션 */}
                  {multiSummary.excludedRefusalArea > 0 && (
                    <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 p-3 text-sm text-emerald-100">
                      ✂️ 외곽 매각거부 땅(
                      {multiSummary.excludedRefusalArea.toLocaleString('ko-KR')}평)을 빼고
                      설계(제척)하면 확보율이{' '}
                      <strong className="text-emerald-300 text-base">
                        {multiSummary.effectiveRateAfterExclusion}%
                      </strong>
                      로 올라갑니다!
                    </div>
                  )}

                  {multiSummary.coreRefusalCount > 0 && (
                    <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 p-3 text-sm font-bold text-rose-200 flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                      <span>
                        진입로·중앙 핵심 필지 {multiSummary.coreRefusalCount}곳이 매각 거부
                        상태입니다. 아래 우회 협상 카드를 활용해 보세요!
                      </span>
                    </div>
                  )}

                  <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        multiSummary.effectiveRateAfterExclusion >= 95
                          ? 'bg-emerald-400'
                          : multiSummary.effectiveRateAfterExclusion >= 80
                          ? 'bg-sky-400'
                          : 'bg-amber-400'
                      }`}
                      style={{
                        width: `${Math.min(100, multiSummary.effectiveRateAfterExclusion)}%`,
                      }}
                    />
                  </div>

                  <div className="flex flex-wrap gap-2 text-xs font-bold">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                        multiSummary.effectiveRateAfterExclusion >= 80
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      사업계획승인(80%){' '}
                      {multiSummary.effectiveRateAfterExclusion >= 80 ? '달성!' : '미달'}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                        multiSummary.effectiveRateAfterExclusion >= 95
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      매도청구(95%){' '}
                      {multiSummary.effectiveRateAfterExclusion >= 95 ? '달성!' : '미달'}
                    </span>
                  </div>
                </div>

                {/* 필지 추가 폼 */}
                <form
                  onSubmit={handleAddParcel}
                  className="grid grid-cols-2 sm:grid-cols-6 gap-2"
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
                    value={importanceInput}
                    onChange={(e) =>
                      setImportanceInput(e.target.value as ParcelImportance)
                    }
                    className="min-h-[46px] rounded-xl border border-[#475569] bg-[#0F172A] px-2 py-2 text-sm font-bold text-white"
                  >
                    <option value="핵심(필수)">핵심(필수)</option>
                    <option value="외곽(제척가능)">외곽(제척가능)</option>
                  </select>
                  <select
                    value={statusInput}
                    onChange={(e) => setStatusInput(e.target.value as ParcelStatus)}
                    className="min-h-[46px] rounded-xl border border-[#475569] bg-[#0F172A] px-2 py-2 text-sm font-bold text-white"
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
                    placeholder="지주 이름 · 성향 메모 (예: 박씨 종중 / 양도세 걱정)"
                    className="col-span-2 sm:col-span-6 min-h-[46px] rounded-xl border border-[#475569] bg-[#0F172A] px-3 py-2 text-sm text-white placeholder:text-slate-400"
                  />
                  <button
                    type="submit"
                    className="col-span-2 sm:col-span-6 min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-base font-extrabold text-slate-950 hover:bg-emerald-400"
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
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-base font-extrabold text-white">
                              {p.lotNumber} ({p.areaPyeong.toLocaleString('ko-KR')}평)
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 text-xs font-bold ${
                                p.importance === '외곽(제척가능)'
                                  ? 'bg-slate-700 text-slate-200'
                                  : 'bg-sky-500/20 text-sky-300'
                              }`}
                            >
                              {p.importance || '핵심(필수)'}
                            </span>
                          </div>
                          <span className="text-sm text-slate-300 tabular-nums block">
                            평당 {p.pricePerPyeong.toLocaleString('ko-KR')}만 원 · 총{' '}
                            {formatKoreanPrice(p.areaPyeong * p.pricePerPyeong)}원
                          </span>
                          {p.ownerMemo && (
                            <span className="text-xs text-amber-200 block">
                              메모: {p.ownerMemo}
                            </span>
                          )}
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
                                : p.status === '매각거부'
                                ? 'bg-rose-500 text-white'
                                : 'bg-slate-700 text-slate-200'
                            }`}
                          >
                            {p.status} (변경)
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

                {/* 안 판다는 지주 설득 우회 협상 카드 */}
                <button
                  type="button"
                  onClick={() => setShowNegotiationCards((v) => !v)}
                  className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2.5 text-sm font-extrabold text-amber-200 hover:bg-amber-500/25"
                >
                  <Handshake className="h-4 w-4" />
                  <span>
                    {showNegotiationCards
                      ? '▲ 안 판다는 지주 설득 카드 닫기'
                      : '▼ 안 판다는 지주 설득용 우회 협상 카드 4가지 보기'}
                  </span>
                </button>

                {showNegotiationCards && (
                  <div className="space-y-2.5 pt-1">
                    {NEGOTIATION_ALTERNATIVES.map((card) => (
                      <div
                        key={card.title}
                        className="rounded-xl border border-[#475569] bg-[#0F172A]/90 p-3.5 space-y-2"
                      >
                        <h4 className="text-sm sm:text-base font-extrabold text-amber-300">
                          {card.title}
                        </h4>
                        <p className="text-sm text-slate-200 leading-relaxed">
                          {card.desc}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(
                              card.copyText,
                              `"${card.title}" 설득 문구가 복사되었습니다!`
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#475569] bg-[#1E293B] px-3 py-1.5 text-xs font-bold text-white hover:border-emerald-400"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          <span>이 설명 문구 복사하기</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* ③ 4대 공적장부 원클릭 확인 */}
              <div className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 space-y-3">
                <h3 className="text-base font-extrabold text-white">
                  3. 땅 규제·시세·지적도·등기 한 번에 확인하기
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
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
