/**
 * 과거 10년 실데이터(청약홈 56,614건·13,728개 주택형 백테스트 통계) 기반 초정밀 보수적 점수 보정 모듈.
 * - 실제 백테스트 통계상 80점 이상(최우수)은 전체의 상위 3.6%에 불과하므로,
 *   근거 없는 '무조건 80점 이상' 인플레를 막고 실측 선행지표 개수에 비례해 현실적 상승폭만 허용합니다.
 * - 일반 지역 검색(/api/analyze-region)과 유망 후보지 추천(/api/recommend-sites)이 동일한 기준을 공유합니다.
 */

export interface FutureCalibrationInput {
  currentScore: number;
  rawFuture5Y: number;
  rawFuture10Y: number;
  /** 실측된 긍정 선행지표/공식데이터 개수 (도시계획 고시, 공급공백, 인구순유입, 미분양 희소, 산단고용, 공매지지 등) */
  confirmedPositiveCount: number;
  /** 공급과잉 주의, 인구감소, 미분양 적체 등 부정적 실측 경고 존재 여부 */
  hasNegativeWarning: boolean;
  /** 실측 지표 순 가감점 합계 (futureDelta + onbidDelta + infraDelta 등) */
  netMeasuredDelta: number;
}

export interface FutureCalibrationResult {
  score5Y: number;
  score10Y: number;
  maxAllowed5YJump: number;
}

export function calibrateRealisticFutureScores(
  input: FutureCalibrationInput
): FutureCalibrationResult {
  const cur = Math.min(92, Math.max(25, Math.round(input.currentScore)));

  // 실측 선행지표 뒷받침 정도에 따른 5년 최대 상승폭 상한
  let maxAllowed5YJump = 10; // 실측 근거가 부족할 때는 보수적으로 최대 +10점 제한
  if (input.confirmedPositiveCount >= 3) {
    maxAllowed5YJump = 21; // 다수 실측 호재 동시 충족 특급 도약지
  } else if (input.confirmedPositiveCount >= 1) {
    maxAllowed5YJump = 16; // 실측 호재 확인된 유망지
  }

  if (input.hasNegativeWarning) {
    maxAllowed5YJump = Math.max(6, maxAllowed5YJump - 2);
  }

  // AI 추정치 + 실측 순가감점 반영 후, 현재 점수 대비 현실적 상한/하한 클램핑
  const rawWithMeasured5Y = Math.round(input.rawFuture5Y + input.netMeasuredDelta);
  const capped5Y = Math.min(cur + maxAllowed5YJump, rawWithMeasured5Y);
  const floor5Y = input.hasNegativeWarning ? cur - 2 : cur + 2;
  const score5Y = Math.min(89, Math.max(25, Math.max(floor5Y, capped5Y)));

  // 10년 뒤 점수는 5년 뒤 대비 장기 성숙분(+3 ~ +7점) 범위 내에서 보수적 산출 (상한 92점)
  const rawWithMeasured10Y = Math.round(
    (input.rawFuture10Y || score5Y + 5) + Math.round(input.netMeasuredDelta * 0.6)
  );
  const max10YJumpFrom5Y = input.confirmedPositiveCount >= 2 ? 7 : 5;
  const min10Y = input.hasNegativeWarning ? score5Y + 1 : score5Y + 3;
  const score10Y = Math.min(
    92,
    Math.max(min10Y, Math.min(score5Y + max10YJumpFrom5Y, rawWithMeasured10Y))
  );

  return {
    score5Y,
    score10Y,
    maxAllowed5YJump,
  };
}
