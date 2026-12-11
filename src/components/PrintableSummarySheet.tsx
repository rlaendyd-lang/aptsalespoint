'use client';

import { getPropertyTypeMeta } from '@/lib/propertyTypes';
import { formatKoreanPrice, getScoreGradeInfo } from '@/lib/scoring';
import { RegionAnalysisResult } from '@/types/analysis';

interface PrintableSummarySheetProps {
  data: RegionAnalysisResult;
  simulatedTotal: number;
}

/**
 * A4 인쇄 / PDF 저장 시에만 출력되는 깔끔한 흰색 배경 요약 보고서
 */
export default function PrintableSummarySheet({
  data,
  simulatedTotal,
}: PrintableSummarySheetProps) {
  const propMeta = getPropertyTypeMeta(data.propertyType);
  const simGrade = getScoreGradeInfo(simulatedTotal);
  const official = data.officialData;
  const vworld = official?.vworldLandInfo;

  return (
    <div className="hidden print:block bg-white text-slate-900 p-6 space-y-4 text-xs leading-relaxed">
      <div className="border-b-2 border-slate-900 pb-3 flex items-end justify-between">
        <div>
          <p className="text-[10px] font-bold text-slate-500">
            랜드 인사이트 · 입지·분양성·사업성 종합 리포트 ({propMeta.label})
          </p>
          <h1 className="text-xl font-black text-slate-900">
            {data.region} {data.lotAddress ? `(${data.lotAddress})` : ''}
          </h1>
        </div>
        <div className="text-right">
          <span className="text-2xl font-black text-emerald-700">{simulatedTotal}점</span>
          <p className="text-[11px] font-bold text-slate-700">
            등급: {simGrade.grade} ({simGrade.description})
          </p>
        </div>
      </div>

      <p className="bg-slate-100 p-2.5 rounded border border-slate-300 font-medium">
        {data.summary}
      </p>

      {/* 4대 항목 점수표 */}
      <div className="grid grid-cols-4 gap-2 text-center">
        <div className="border border-slate-300 rounded p-2">
          <div className="text-[10px] text-slate-500">입지·인프라(30)</div>
          <div className="text-base font-extrabold">{data.scores.locationInfra.score}점</div>
        </div>
        <div className="border border-slate-300 rounded p-2">
          <div className="text-[10px] text-slate-500">가격·수급(30)</div>
          <div className="text-base font-extrabold">{data.scores.priceSupply.score}점</div>
        </div>
        <div className="border border-slate-300 rounded p-2">
          <div className="text-[10px] text-slate-500">정책·개발(20)</div>
          <div className="text-base font-extrabold">{data.scores.policyDev.score}점</div>
        </div>
        <div className="border border-slate-300 rounded p-2">
          <div className="text-[10px] text-slate-500">시장 분위기·거래량(20)</div>
          <div className="text-base font-extrabold">{data.scores.sentimentMomentum.score}점</div>
        </div>
      </div>

      {/* 공식 API 실측 요약 */}
      {official && (
        <div className="border border-slate-300 rounded p-3 space-y-1">
          <h2 className="font-bold text-slate-900">1. 공공데이터 실측 및 규제 현황</h2>
          {official.aptTradeAvg84 && (
            <p>
              • 국토부 실거래가:{' '}
              {official.landAvgPerPyeongManwon
                ? `평당 ${official.landAvgPerPyeongManwon.toLocaleString('ko-KR')}만 원${
                    official.landFilterNote ? ` (${official.landFilterNote})` : ''
                  }`
                : `${
                    data.propertyType === 'villa'
                      ? '59㎡ 환산'
                      : data.propertyType === 'officetel'
                      ? '오피스텔'
                      : '84㎡ 환산'
                  } ${formatKoreanPrice(official.aptTradeAvg84)}`}
              {official.jeonseRatioPercent != null
                ? ` (전세가율 ${official.jeonseRatioPercent}%)`
                : ''}
            </p>
          )}
          {vworld && (
            <p>
              • 브이월드 용도지역: {vworld.landUseZones.join(', ') || '미확인'} · 규제:{' '}
              {vworld.regulatoryAlerts && vworld.regulatoryAlerts.length > 0
                ? vworld.regulatoryAlerts.join(', ')
                : '특이 제한구역 미검출'}
              {vworld.officialLandPricePerPyeongManwon
                ? ` · 공시지가 평당 ${vworld.officialLandPricePerPyeongManwon.toLocaleString('ko-KR')}만 원`
                : ''}
            </p>
          )}
        </div>
      )}

      {/* 5년/10년 예측 및 사업 전략 */}
      <div className="border border-slate-300 rounded p-3 space-y-1">
        <h2 className="font-bold text-slate-900">2. 중장기 전망 및 사업성 전략</h2>
        {data.forecast5Y && (
          <p>
            • 5년 뒤(2031년) 예상: <strong>{data.forecast5Y.targetScore}점</strong> —{' '}
            {data.forecast5Y.catalyst}
          </p>
        )}
        {data.forecast10Y && (
          <p>
            • 10년 뒤(2036년) 예상: <strong>{data.forecast10Y.targetScore}점</strong> —{' '}
            {data.forecast10Y.catalyst}
          </p>
        )}
        <p>• 권장 분양/매각 밴드: {data.tab3Strategy.strategy.recommendedPriceBand}</p>
        <p>• 최적 추진 시기: {data.tab3Strategy.strategy.optimalTiming}</p>
      </div>

      <p className="text-[10px] text-slate-400 text-right">
        출력 일시: {new Date().toLocaleString('ko-KR')} · https://aptsalespoint-fa.vercel.app
      </p>
    </div>
  );
}
