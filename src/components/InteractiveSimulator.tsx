'use client';

import { Sliders, RotateCcw } from 'lucide-react';
import { DEFAULT_WEIGHTS, formatKoreanPrice } from '@/lib/scoring';
import { RegionAnalysisResult, WeightConfig } from '@/types/analysis';

interface InteractiveSimulatorProps {
  data: RegionAnalysisResult;
  targetPrice84: number;
  priceGapPercent: number;
  weights: WeightConfig;
  onChangeTargetPrice: (price: number) => void;
  onChangeWeights: (weights: WeightConfig) => void;
  onReset: () => void;
}

/**
 * 인터랙티브 목표 분양가(84㎡) & 4대 항목 가중치 시뮬레이터
 */
export default function InteractiveSimulator({
  data,
  targetPrice84,
  priceGapPercent,
  weights,
  onChangeTargetPrice,
  onChangeWeights,
  onReset,
}: InteractiveSimulatorProps) {
  const benchmark = data.priceBenchmark.nearbyNewAvg84 || 50000;
  const minPrice = Math.max(20000, Math.round((benchmark * 0.65) / 500) * 500);
  const maxPrice = Math.round((benchmark * 1.35) / 500) * 500;

  const weightSum =
    weights.locationInfra +
    weights.priceSupply +
    weights.policyDev +
    weights.sentimentMomentum;

  const handleWeightSlider = (key: keyof WeightConfig, value: number) => {
    onChangeWeights({
      ...weights,
      [key]: value,
    });
  };

  const isPriceCheaper = priceGapPercent <= 0;

  const weightItems: Array<{
    key: keyof WeightConfig;
    label: string;
    defaultVal: number;
    accent: string;
  }> = [
    { key: 'locationInfra', label: '입지·인프라', defaultVal: DEFAULT_WEIGHTS.locationInfra, accent: 'accent-emerald-500' },
    { key: 'priceSupply', label: '가격·수급', defaultVal: DEFAULT_WEIGHTS.priceSupply, accent: 'accent-sky-500' },
    { key: 'policyDev', label: '정책·개발', defaultVal: DEFAULT_WEIGHTS.policyDev, accent: 'accent-violet-500' },
    { key: 'sentimentMomentum', label: '심리·모멘텀', defaultVal: DEFAULT_WEIGHTS.sentimentMomentum, accent: 'accent-amber-500' },
  ];

  return (
    <section className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 sm:p-5 shadow-lg space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
            <Sliders className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">
              목표 분양가 &amp; 가중치 시뮬레이터
            </h3>
            <p className="text-[11px] text-slate-400">
              슬라이더 조정 시 종합 점수와 등급이 실시간 변동됩니다
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1 rounded-lg border border-[#334155] bg-[#0F172A] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-slate-500 hover:text-white"
        >
          <RotateCcw className="h-3 w-3" />
          기본값
        </button>
      </div>

      {/* 1. 목표 분양가 슬라이더 (전용 84㎡ 기준) */}
      <div className="rounded-xl border border-[#334155] bg-[#0F172A]/70 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-semibold text-slate-200">
              목표 분양가 (전용 84㎡ 기준)
            </span>
            <p className="text-[11px] text-slate-400 tabular-nums">
              인근 신축 평균 {formatKoreanPrice(benchmark)} · 구축 평균{' '}
              {formatKoreanPrice(data.priceBenchmark.nearbyOldAvg84)}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-base font-extrabold text-white tabular-nums">
              {formatKoreanPrice(targetPrice84)}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                isPriceCheaper
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/40'
                  : 'bg-rose-500/15 text-rose-400 border border-rose-500/40'
              }`}
            >
              {priceGapPercent > 0 ? `+${priceGapPercent}%` : `${priceGapPercent}%`}
            </span>
          </div>
        </div>

        <input
          type="range"
          min={minPrice}
          max={maxPrice}
          step={500}
          value={targetPrice84}
          onChange={(e) => onChangeTargetPrice(Number(e.target.value))}
          className="w-full h-2 rounded-lg bg-slate-800 cursor-pointer accent-emerald-500"
        />

        <div className="flex justify-between text-[10px] text-slate-500 tabular-nums">
          <span>{formatKoreanPrice(minPrice)}</span>
          <span className="text-slate-400">
            인근 신축 평균: {formatKoreanPrice(benchmark)}
          </span>
          <span>{formatKoreanPrice(maxPrice)}</span>
        </div>
      </div>

      {/* 2. 4대 항목 가중치 슬라이더 */}
      <div className="rounded-xl border border-[#334155] bg-[#0F172A]/70 p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200">
            사업 전략별 평가 가중치 조절
          </span>
          <span className="text-[11px] text-slate-400 tabular-nums">
            원점수 합계 {weightSum} (100% 자동 환산)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {weightItems.map((item) => {
            const val = weights[item.key];
            const normalizedPct = weightSum > 0 ? Math.round((val / weightSum) * 100) : 25;
            return (
              <div key={item.key} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-300">{item.label}</span>
                  <span className="font-semibold text-slate-100 tabular-nums">
                    {normalizedPct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={60}
                  step={5}
                  value={val}
                  onChange={(e) => handleWeightSlider(item.key, Number(e.target.value))}
                  className={`w-full h-1.5 rounded-lg bg-slate-800 cursor-pointer ${item.accent}`}
                />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
