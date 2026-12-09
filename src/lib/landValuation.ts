/**
 * 시행사 토지 매입 협상용 적정 땅값(대지 평당 상한선) 역산 계산기 (잔여법 기반)
 */

export interface LandValuationInput {
  /** 전용 84㎡ (공급 약 34평 기준) 목표 분양가 (만원) */
  targetPrice84Manwon: number;
  /** 예상 용적률 (%) - 예: 200 */
  farPercent: number;
  /** 지주 호가 (대지 평당 만원) - 예: 350 */
  askingLandPricePerPyeong: number;
}

export interface LandValuationResult {
  /** 분양 평당가 (만원) */
  salePricePerPyeong: number;
  /** 사업성 확보 최대 토지비 (대지 평당 상한선, 만원) */
  maxLandPricePerPyeong: number;
  /** 호가 대비 적정가 차이 (%) */
  gapPercent: number;
  /** 판정 등급 */
  verdict: '추천' | '협상필요' | '위험';
  /** 판정 안내 문구 */
  verdictMessage: string;
  /** 지주 설득용 복사 문구 */
  persuasionScript: string;
}

/**
 * 전용 84㎡(공급 약 34평) 분양가와 용적률을 바탕으로
 * 표준 건축비·간접비·금융비·시행이윤을 제외한 대지 평당 매입 상한선을 계산합니다.
 */
export function calculateMaxLandPrice(
  regionName: string,
  input: LandValuationInput
): LandValuationResult {
  const supplyPyeong = 34; // 전용 84㎡ 기준 평균 공급면적 34평
  const salePricePerPyeong = Math.round(input.targetPrice84Manwon / supplyPyeong);

  // 표준 도급 건축비 + 간접비·금융비·마케팅·시행 최소이윤 (연면적 평당 약 920만원 + 분양가의 약 22%)
  const buildAndIndirectPerFloorPyeong = 920 + salePricePerPyeong * 0.22;

  // 연면적 평당 남는 토지 가용액 (분양가 - 공사/사업비)
  const residualPerFloorPyeong = Math.max(
    0,
    salePricePerPyeong - buildAndIndirectPerFloorPyeong
  );

  // 대지 평당 상한선 = 연면적 가용액 * (용적률 / 100) * 전용률 보정(1.22)
  const effectiveFarRatio = Math.max(0.8, input.farPercent / 100);
  const maxLandPricePerPyeong = Math.max(
    50,
    Math.round(residualPerFloorPyeong * effectiveFarRatio * 1.15)
  );

  const asking = Math.max(1, input.askingLandPricePerPyeong);
  const gapPercent = Number(
    (((asking - maxLandPricePerPyeong) / maxLandPricePerPyeong) * 100).toFixed(1)
  );

  let verdict: LandValuationResult['verdict'] = '추천';
  let verdictMessage =
    '충분히 사업성이 나오는 좋은 가격입니다. 계약 조건을 검토해 보세요.';

  if (gapPercent > 15) {
    verdict = '위험';
    verdictMessage = `적정 상한선보다 ${gapPercent}% 비쌉니다. 이 가격에 매입하면 적자 위험이 큽니다.`;
  } else if (gapPercent > 0) {
    verdict = '협상필요';
    verdictMessage = `상한선보다 ${gapPercent}% 높습니다. 평당 ${maxLandPricePerPyeong.toLocaleString('ko-KR')}만 원 이하로 가격 협상이 필요합니다.`;
  }

  const eok = Math.floor(input.targetPrice84Manwon / 10000);
  const man = input.targetPrice84Manwon % 10000;
  const priceLabel = man > 0 ? `${eok}억 ${man.toLocaleString('ko-KR')}만 원` : `${eok}억 원`;

  const persuasionScript = `[${regionName} 토지 협의 안내] 현재 이 지역 신축 아파트(84㎡) 적정 분양가는 ${priceLabel} 수준으로 형성되어 있습니다. 최근 상승한 건축비와 금융이자, 기반시설 부담금을 감안할 때 용적률 ${input.farPercent}% 기준 대지 매입 단가는 평당 ${maxLandPricePerPyeong.toLocaleString('ko-KR')}만 원 이하로 맞춰야 정상적인 사업 추진이 가능합니다.`;

  return {
    salePricePerPyeong,
    maxLandPricePerPyeong,
    gapPercent,
    verdict,
    verdictMessage,
    persuasionScript,
  };
}

export interface LandParcelItem {
  id: string;
  region: string;
  lotNumber: string;
  areaPyeong: number;
  pricePerPyeong: number;
  status: '미접촉' | '협의중' | '약정' | '계약완료';
}
