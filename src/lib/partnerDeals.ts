/**
 * 토지작업 · 공동개발(랜드 파트너) 모드 전용 데이터 모델 및 사업성·성과보수 계산 유틸리티
 * - 대지주(지주공동사업), 공인중개사/부지발굴(PM), 시행사(디벨로퍼) 3가지 역할을 모두 지원합니다.
 * - 공인중개사법(법정 중개보수 상한 0.9%)과 부지발굴 PM 성과보수 용역 계약을 명확히 분리해 계산합니다.
 */

import type { EncryptedVaultPayload } from '@/lib/partnerCrypto';
import { calculateProjectFeasibility } from '@/lib/feasibilityEngine';
import { getLoanProgramsForPropertyType } from '@/lib/loanPrograms';
import { buildMassingSimulation } from '@/lib/massingEngine';
import { PropertyType } from '@/types/analysis';

export type PartnerRole = 'landowner' | 'agent_pm' | 'developer';

export type DealRegionGroup = 'seoul' | 'gyeonggi_south' | 'gyeonggi_north_incheon' | 'regional';

export type DealThemeTag = 'high_consent' | 'joint_dev' | 'high_irr' | 'station_core';

export type SafeTradeStage = 'open_blind' | 'ncnda_viewed' | 'escrow_locked' | 'completed';

export type DealRegulatoryStatus = 'eligible' | 'conditional' | 'blocked';

export interface DealRegulatoryCheckResult {
  status: DealRegulatoryStatus;
  /** 판정 사유 요약 (개발사 보드에도 명기됨) */
  headline: string;
  /** 세부 규제/용도지역 근거 */
  details: string[];
  /** 조건부 규제 시 자동 감점 (0 또는 음수, 예: -12) */
  scorePenalty: number;
  /** 제안자가 입력한 인허가·종상향 돌파 근거 */
  overrideReason?: string;
}

export interface SafeTradeLockInfo {
  /** 현재 안전거래 단계 */
  stage: SafeTradeStage;
  /** 파는 쪽 독점 보호 기간 (일: 30 | 60 | 90) */
  exclusivityDays: 30 | 60 | 90;
  /** 플랫폼 안심 중계 채널 코드 (개인 연락처 직접 노출 차단) */
  safeChannelCode: string;
  /** NCNDA 전자서명 기록 (시행사 법인/담당자 + 시각) */
  developerSignature?: string;
  signedAt?: string;
  /** LOI(의향서) 및 에스크로 잠금 요청 시행사 */
  lockedByDeveloper?: string;
  lockedAt?: string;
}

export interface AttachedMaterialItem {
  id: string;
  fileName: string;
  fileSizeKb: number;
  category: '등기부/토지대장' | '지적도/도면' | '감정/수지자료' | '기타자료';
}

export interface PrivateVaultContent {
  exactAddress: string;
  parcels: AssemblyParcelItem[];
  privateOwnerNote: string;
  contactHint: string;
  attachments: AttachedMaterialItem[];
}

export type PartnerPropertyCategory = 'apt' | 'officetel' | 'commercial' | 'industrial';

export interface PartnerPropertyPreset {
  id: PartnerPropertyCategory;
  label: string;
  targetUse: string;
  defaultFarPercent: number;
  defaultPresaleOrValuePerPyeongManwon: number;
  buildCostPerPyeongManwon: number;
  keyPitchForLandowner: string;
  keyPitchForDeveloper: string;
}

export const PARTNER_PROPERTY_PRESETS: Record<PartnerPropertyCategory, PartnerPropertyPreset> = {
  apt: {
    id: 'apt',
    label: '아파트 · 주상복합',
    targetUse: '주상복합·중소형 아파트',
    defaultFarPercent: 300,
    defaultPresaleOrValuePerPyeongManwon: 4850,
    buildCostPerPyeongManwon: 1050,
    keyPitchForLandowner: '연접 필지를 묶어 아파트/주상복합 규모를 맞추면 단독 매각보다 높은 토지 가치와 신축 세대 대물·분양수익 셰어가 가능합니다.',
    keyPitchForDeveloper: '연접성·동의율이 확보된 공동주택 부지로 초기 지주 작업 기간과 알박기 리스크를 대폭 줄일 수 있습니다.',
  },
  officetel: {
    id: 'officetel',
    label: '오피스텔 · 도생',
    targetUse: '역세권 오피스텔·도시형생활주택',
    defaultFarPercent: 450,
    defaultPresaleOrValuePerPyeongManwon: 4200,
    buildCostPerPyeongManwon: 980,
    keyPitchForLandowner: '소규모 역세권 필지도 합필 시 고밀도 개발이 가능해져 임대수익형 호실 지분 또는 높은 매각가를 기대할 수 있습니다.',
    keyPitchForDeveloper: '직주근접 역세권 소형 주거·수익형 상품으로 빠른 인허가와 분양 회전이 가능한 부지입니다.',
  },
  commercial: {
    id: 'commercial',
    label: '상가 · 메디컬빌딩',
    targetUse: '대로변 근린상가·메디컬빌딩',
    defaultFarPercent: 380,
    defaultPresaleOrValuePerPyeongManwon: 4500,
    buildCostPerPyeongManwon: 920,
    keyPitchForLandowner: '개별 노후 상가를 합쳐 대로변 전면성을 확보하면 병원·프랜차이즈(키테넌트) 입점으로 임대수익과 건물 가치가 급상승합니다.',
    keyPitchForDeveloper: '전면 노출과 주차 대수를 확보할 수 있는 상업·메디컬 합필 부지로 선임대 후분양(또는 통매각) 전략에 유리합니다.',
  },
  industrial: {
    id: 'industrial',
    label: '지산 · 물류 · 공장',
    targetUse: '지식산업센터·도심형 물류·공장',
    defaultFarPercent: 350,
    defaultPresaleOrValuePerPyeongManwon: 2400,
    buildCostPerPyeongManwon: 780,
    keyPitchForLandowner: '개별 나대지/노후 공장보다 대형 합필 시 화물 진입로·대형 면적 요건을 충족해 기업 매각 또는 장기 임대 셰어가 유리해집니다.',
    keyPitchForDeveloper: '준공업·공업지역 대형 연속 필지로 정책자금·PF 조달 및 앵커 테넌트(물류/제조) 유치에 적합합니다.',
  },
};

export type ConsentStage = '검토중' | '지주접촉' | '매도의향' | '약정확보';

export interface AssemblyParcelItem {
  /** 고유 식별자 */
  id: string;
  /** 지번 (예: 양재동 241-3) */
  jibun: string;
  /** 필지 면적 (㎡) */
  areaSqm: number;
  /** 용도지역 */
  landUse: string;
  /** 지주 작업 진행 단계 */
  stage: ConsentStage;
  /** 예상 토지 매입/평가 단가 (평당 만원) */
  pricePerPyeongManwon: number;
  /** 기존 필지와 연접(붙어있음) 여부 */
  isContiguous: boolean;
  /** 권리관계 상태 (정상 / 근저당 / 소송·압류 / 임차권 위험) */
  rightsStatus?: 'clean' | 'mortgage' | 'litigation' | 'lease_risk';
  /** 지주 소유 지분율 (%) - 100 미만이면 공유지분 */
  ownershipSharePercent?: number;
  /** 4m 이상 도로 접도 여부 */
  hasRoadFrontage?: boolean;
  /** 비고 (권리관계·지주 성향 등) */
  note?: string;
}

export interface PartnerDealCard {
  /** 딜 고유 ID */
  id: string;
  /** 지역명 (예: 서울특별시 서초구 양재동) */
  region: string;
  /** 블라인드 표기 지역 (NCNDA 체결 전 노출용) */
  maskedRegionLabel: string;
  /** 블라인드 필지 요약 (예: 역세권 연접 5필지 · 총 2,480㎡) */
  maskedParcelSummary: string;
  /** 상세 대표 지번 (NCNDA 체결 후 공개) */
  exactAddress: string;
  /** 총 합필 면적 (㎡) */
  totalAreaSqm: number;
  /** 합필 필지 수 */
  parcelCount: number;
  /** 연접 여부 (모든 필지가 붙어있는지) */
  allContiguous: boolean;
  /** 랜드 인사이트 종합 점수 */
  landInsightScore: number;
  /** 랜드 인사이트 등급 */
  landInsightGrade: string;
  /** 국토부·VWorld·국가계획 DB 실측 점수 연동 여부 */
  isDbVerifiedScore?: boolean;
  /** 적용된 DB 채점 엔진 버전 */
  dbScoringVersion?: string;
  /** 지주 동의율 (매도의향 + 약정확보 면적 비율 %) */
  consentRatePercent: number;
  /** 추천 개발 유형 카테고리 (필터링용) */
  propertyCategory?: PartnerPropertyCategory;
  /** 추천 개발 유형 (예: 아파트/주상복합, 오피스텔, 근린상가) */
  targetUse: string;
  /** 예상 적용 용적률 (%) */
  targetFarPercent: number;
  /** 예상 84㎡ 분양가 (만원) */
  estimatedPresalePrice84Manwon: number;
  /** 예상 총 개발이익 (억원) */
  estimatedDevProfitEok: number;
  /** 예상 사업 IRR (%) */
  estimatedIrrPercent: number;
  /** 등록자 역할 */
  role: PartnerRole;
  /** 등록자 표시명 */
  authorAlias: string;
  /** 등록자 인증 배지 (예: ✓ 인증 공인중개사 / ✓ 인증 대지주 / 비인증 회원) */
  authorVerificationBadge?: string;
  /** 등록자 인증 여부 */
  authorIsVerified?: boolean;
  /** 제안 PM 성과보수율 (개발이익의 %) */
  pmFeeRatePercent: number;
  /** 지주공동사업 시 지주 배분 비율 (분양수익/지분 %) */
  landownerSharePercent: number;
  /** 구성 필지 목록 */
  parcels: AssemblyParcelItem[];
  /** 권역 그룹 (개발사 지역 필터용) */
  regionGroup?: DealRegionGroup;
  /** 테마 태그 (개발사 테마 필터용) */
  themes?: DealThemeTag[];
  /** 대략적 공개 면적·규모 요약 (개발사 보드에는 개략치만 노출) */
  approxScaleLabel?: string;
  /** 클라이언트 AES-GCM-256 암호화 금고 (본인 열람 비밀번호 없이는 복호화 불가) */
  encryptedVault?: EncryptedVaultPayload;
  /** 첨부 자료 개수 (개략 표기용) */
  attachmentCount?: number;
  /** 쌍방 먹튀·발빼기 방지 안전거래 잠금 정보 */
  safeTrade?: SafeTradeLockInfo;
  /** 법규·용도지역 사전 검증 결과 (절대불가 차단 / 조건부 경고 및 감점 명기) */
  regulatoryCheck?: DealRegulatoryCheckResult;
  /** 등록 시각 (ISO) */
  createdAt: string;
  /** 기본 샘플 데이터 여부 */
  isSample?: boolean;
}

export interface AssemblyMetrics {
  totalAreaSqm: number;
  totalAreaPyeong: number;
  parcelCount: number;
  allContiguous: boolean;
  contiguousCount: number;
  /** 면적 가중 지주 동의율 (매도의향 70%, 약정확보 100%, 지주접촉 25%, 검토중 0%) */
  consentScorePercent: number;
  /** 매도의향 이상 확보된 실제 면적 비율 (%) */
  committedAreaPercent: number;
  /** 총 추정 토지 매입가 (억원) */
  totalLandCostEok: number;
  /** 평균 평당 토지가 (만원) */
  avgPricePerPyeongManwon: number;
  /** 사업 추진 준비도 판정 */
  readinessLabel: '시행 제안 가능' | '동의율 보완 필요' | '합필·연접 확인 필요';
}

export interface PartnerEconomicsResult {
  /** 총 예상 분양 매출 (억원) */
  totalRevenueEok: number;
  /** 총 토지비 (억원) */
  totalLandCostEok: number;
  /** 추정 건축비·금융·제경비 (억원) */
  constructionAndOtherCostEok: number;
  /** 세전 예상 개발이익 (억원) */
  grossDevProfitEok: number;
  /** 예상 사업 IRR (%) - 총투자비 기준 연환산 */
  estimatedIrrPercent: number;
  /** 프로젝트 IRR (%) */
  projectIrrPercent?: number;
  /** 자기자본 IRR (%) */
  equityIrrPercent?: number;
  /** 적자 시 하방 노출 손실액 (억원) */
  downsideExposureEok?: number;
  /** 적용 사업 방식 ('cash_buyout' | 'land_in_kind_trust') */
  dealStructure?: 'cash_buyout' | 'land_in_kind_trust';
  /** 손익분기 분양률 (%) */
  bepSaleRatePercent?: number;
  /** [대지주] 단독 매각 시 추정 가치 (억원, 소필지 할인 12% 반영) */
  soloSaleValueEok: number;
  /** [대지주] 합필 매각 시 추정 가치 (억원) */
  assembledSaleValueEok: number;
  /** [대지주] 지주공동사업 선택 시 총 기대 회수가치 (억원) */
  jointDevExpectedReturnEok: number;
  /** [대지주] 단독 매각 대비 공동개발 추가 기대이익 (억원) */
  jointDevUpsideEok: number;
  /** [중개사/PM] 법정 중개보수 상한 (만원, 토지 매입가 × 0.9%) */
  statutoryBrokerageManwon: number;
  /** [중개사/PM] 부지발굴·지주작업 PM 용역 성과보수 (만원, 개발이익 × 성과보수율) */
  pmConsultingFeeManwon: number;
  /** [중개사/PM] 총 기대 보수 합계 (만원) */
  totalPartnerCompensationManwon: number;
  /** [시행사] PM 성과보수 및 지주 셰어 반영 후 순수 시행이익 (억원) */
  netDeveloperProfitEok: number;
}

const STAGE_PROGRESS_WEIGHT: Record<ConsentStage, number> = {
  검토중: 0,
  지주접촉: 0.25,
  매도의향: 0.75,
  약정확보: 1.0,
};

/**
 * 합필 필지 목록을 바탕으로 총 면적, 연접 여부, 면적 가중 동의율 및 토지비를 계산합니다.
 */
export function calculateAssemblyMetrics(parcels: AssemblyParcelItem[]): AssemblyMetrics {
  if (parcels.length === 0) {
    return {
      totalAreaSqm: 0,
      totalAreaPyeong: 0,
      parcelCount: 0,
      allContiguous: false,
      contiguousCount: 0,
      consentScorePercent: 0,
      committedAreaPercent: 0,
      totalLandCostEok: 0,
      avgPricePerPyeongManwon: 0,
      readinessLabel: '합필·연접 확인 필요',
    };
  }

  const totalAreaSqm = parcels.reduce((sum, p) => sum + Math.max(0, p.areaSqm), 0);
  const totalAreaPyeong = totalAreaSqm / 3.3058;
  const contiguousCount = parcels.filter((p) => p.isContiguous).length;
  const allContiguous = contiguousCount === parcels.length;

  let weightedConsentArea = 0;
  let committedArea = 0;
  let totalCostManwon = 0;

  for (const parcel of parcels) {
    const area = Math.max(0, parcel.areaSqm);
    const pyeong = area / 3.3058;
    weightedConsentArea += area * STAGE_PROGRESS_WEIGHT[parcel.stage];
    if (parcel.stage === '매도의향' || parcel.stage === '약정확보') {
      committedArea += area;
    }
    totalCostManwon += pyeong * Math.max(0, parcel.pricePerPyeongManwon);
  }

  const consentScorePercent = totalAreaSqm > 0 ? Math.round((weightedConsentArea / totalAreaSqm) * 100) : 0;
  const committedAreaPercent = totalAreaSqm > 0 ? Math.round((committedArea / totalAreaSqm) * 100) : 0;
  const totalLandCostEok = Number((totalCostManwon / 10000).toFixed(1));
  const avgPricePerPyeongManwon = totalAreaPyeong > 0 ? Math.round(totalCostManwon / totalAreaPyeong) : 0;

  let readinessLabel: AssemblyMetrics['readinessLabel'] = '동의율 보완 필요';
  if (!allContiguous || totalAreaSqm < 660) {
    readinessLabel = '합필·연접 확인 필요';
  } else if (committedAreaPercent >= 67) {
    readinessLabel = '시행 제안 가능';
  }

  return {
    totalAreaSqm: Math.round(totalAreaSqm),
    totalAreaPyeong: Number(totalAreaPyeong.toFixed(1)),
    parcelCount: parcels.length,
    allContiguous,
    contiguousCount,
    consentScorePercent,
    committedAreaPercent,
    totalLandCostEok,
    avgPricePerPyeongManwon,
    readinessLabel,
  };
}

/**
 * 합필 면적, 용적률, 목표 분양가, 보수율을 기반으로
 * 대지주 / 공인중개사·PM / 시행사 3자 관점의 수익 구조를 동시에 시뮬레이션합니다.
 */
export function calculatePartnerEconomics(params: {
  metrics: AssemblyMetrics;
  targetFarPercent: number;
  presalePrice84Manwon: number;
  pmFeeRatePercent: number;
  landownerSharePercent: number;
  landInsightScore: number;
  buildCostPerPyeongManwon?: number;
  propertyCategory?: PartnerPropertyCategory;
  dealStructure?: 'cash_buyout' | 'land_in_kind_trust';
  saleRatePercent?: number;
}): PartnerEconomicsResult {
  const {
    metrics,
    targetFarPercent,
    presalePrice84Manwon,
    pmFeeRatePercent,
    landownerSharePercent,
    landInsightScore,
    buildCostPerPyeongManwon = 1050,
    propertyCategory = 'apt',
    dealStructure = 'cash_buyout',
    saleRatePercent = 100,
  } = params;

  const mappedPropType: PropertyType =
    propertyCategory === 'commercial'
      ? 'commercial'
      : propertyCategory === 'officetel'
      ? 'officetel'
      : propertyCategory === 'industrial'
      ? 'factory_warehouse'
      : 'apt_large';

  // massingEngine + feasibilityEngine 단일 엔진으로 지하층 가산·PF 이자·분양률 통합 계산
  const sim = buildMassingSimulation({
    propertyType: mappedPropType,
    regionName: '서울특별시',
    landUseZones: ['제3종일반주거지역'],
    customAreaPyeong: Math.max(100, metrics.totalAreaPyeong),
    donationRatePercent: 10,
  });
  sim.maxTotalFloorAreaPyeong = Math.round(metrics.totalAreaPyeong * (targetFarPercent / 100));
  sim.maxTotalFloorAreaSqm = Math.round(sim.maxTotalFloorAreaPyeong * 3.3058);

  const presalePerPyeongManwon = Math.round(presalePrice84Manwon / 34);
  const programPresets = getLoanProgramsForPropertyType(mappedPropType);
  const pfPreset =
    programPresets.find((p) => p.id === 'project_pf') || programPresets[0];

  const totalLandManwon = Math.round(metrics.totalLandCostEok * 10000);
  const equityManwon =
    dealStructure === 'land_in_kind_trust'
      ? Math.round(totalLandManwon * 0.8)
      : Math.round(totalLandManwon * 0.25);

  const feas = calculateProjectFeasibility(sim, {
    landPricePerPyeongManwon: metrics.avgPricePerPyeongManwon,
    salePricePerFloorPyeongManwon: presalePerPyeongManwon,
    buildCostPerFloorPyeongManwon: buildCostPerPyeongManwon,
    propertyType: mappedPropType,
    loanProgram: pfPreset,
    ltvPercent: dealStructure === 'land_in_kind_trust' ? 50 : 70,
    loanMonths: dealStructure === 'land_in_kind_trust' ? 24 : 30,
    saleRatePercent,
    equityManwon,
  });

  const totalRevenueEok = feas.totalRevenueEok;
  const totalLandCostEok = feas.landCostEok;
  const constructionAndOtherCostEok = Number(
    (feas.constructionCostEok + feas.indirectAndFinanceCostEok).toFixed(1)
  );
  const grossDevProfitEok = feas.netProfitEok;
  const downsideExposureEok =
    grossDevProfitEok < 0 ? Number(Math.abs(grossDevProfitEok).toFixed(1)) : 0;

  const years = dealStructure === 'land_in_kind_trust' ? 2.2 : 2.6;
  const totalCostSafe = Math.max(1, feas.totalCostEok);
  const equityEok = Math.max(1, equityManwon / 10000);
  const scoreAdj = (landInsightScore - 70) * 0.08;
  const projectIrrPercent = Number(
    Math.max(0, Math.min(30, ((grossDevProfitEok / totalCostSafe) * 100) / years + scoreAdj)).toFixed(1)
  );
  const equityIrrPercent = Number(
    Math.max(0, Math.min(45, ((grossDevProfitEok / equityEok) * 100) / years)).toFixed(1)
  );
  const estimatedIrrPercent = projectIrrPercent;

  const soloSaleValueEok = Number((totalLandCostEok * 0.88).toFixed(1));
  const assembledSaleValueEok = totalLandCostEok;
  const positiveProfitEok = Math.max(0, grossDevProfitEok);
  const jointDevBonusEok = Number((positiveProfitEok * (landownerSharePercent / 100)).toFixed(1));
  const jointDevExpectedReturnEok = Number((assembledSaleValueEok + jointDevBonusEok).toFixed(1));
  const jointDevUpsideEok = Number((jointDevExpectedReturnEok - soloSaleValueEok).toFixed(1));

  const statutoryBrokerageManwon = Math.round(totalLandCostEok * 10000 * 0.009);
  const pmConsultingFeeManwon = Math.round(positiveProfitEok * 10000 * (pmFeeRatePercent / 100));
  const totalPartnerCompensationManwon = statutoryBrokerageManwon + pmConsultingFeeManwon;

  const netDeveloperProfitEok = Number(
    (grossDevProfitEok - jointDevBonusEok - pmConsultingFeeManwon / 10000).toFixed(1)
  );

  return {
    totalRevenueEok,
    totalLandCostEok,
    constructionAndOtherCostEok,
    grossDevProfitEok,
    estimatedIrrPercent,
    projectIrrPercent,
    equityIrrPercent,
    downsideExposureEok,
    dealStructure,
    bepSaleRatePercent: feas.bepSaleRatePercent,
    soloSaleValueEok,
    assembledSaleValueEok,
    jointDevExpectedReturnEok,
    jointDevUpsideEok,
    statutoryBrokerageManwon,
    pmConsultingFeeManwon,
    totalPartnerCompensationManwon,
    netDeveloperProfitEok,
  };
}

/**
 * 지주 설득용 제안서 텍스트 생성
 */
export function buildLandownerProposalText(
  deal: Pick<PartnerDealCard, 'region' | 'targetUse' | 'totalAreaSqm' | 'parcelCount' | 'landInsightScore' | 'landownerSharePercent'>,
  metrics: AssemblyMetrics,
  economics: PartnerEconomicsResult
): string {
  return [
    `[랜드 인사이트 · 지주 합필/공동개발 제안 요약서]`,
    `• 대상 구역: ${deal.region} (연접 ${deal.parcelCount}필지 / 총 ${metrics.totalAreaSqm.toLocaleString()}㎡, 약 ${metrics.totalAreaPyeong}평)`,
    `• 입지 사업성 점수: ${deal.landInsightScore}점 (${deal.targetUse} 개발 적합)`,
    `• 현재 지주 동의 진행률: ${metrics.committedAreaPercent}% (시행 제안 기준 67% 이상 권장)`,
    ``,
    `[지주님 기대 가치 비교]`,
    `1) 개별 소필지 단독 매각 시: 약 ${economics.soloSaleValueEok}억원 (개발 규모 제약 반영)`,
    `2) 연접 필지 합필 매각 시: 약 ${economics.assembledSaleValueEok}억원`,
    `3) 지주공동사업(토지 현물출자 + 수익 ${deal.landownerSharePercent}% 셰어) 참여 시: 약 ${economics.jointDevExpectedReturnEok}억원`,
    `   → 단독 매각 대비 최대 +${economics.jointDevUpsideEok}억원 추가 가치 기대`,
    ``,
    `※ 본 제안은 국토부 실거래·브이월드 지적도·사업성 시뮬레이션 기반의 참고안이며, 실제 계약 시 신탁사 에스크로 및 세무·법률 검토가 병행됩니다.`,
  ].join('\n');
}

/**
 * 시행사·투자사 제안용 블라인드 딜 카드 텍스트 생성
 */
export function buildDeveloperProposalText(
  deal: Pick<
    PartnerDealCard,
    | 'maskedRegionLabel'
    | 'targetUse'
    | 'targetFarPercent'
    | 'landInsightScore'
    | 'landInsightGrade'
    | 'pmFeeRatePercent'
    | 'estimatedPresalePrice84Manwon'
  >,
  metrics: AssemblyMetrics,
  economics: PartnerEconomicsResult
): string {
  return [
    `[랜드 인사이트 · 시행사 제안 블라인드 딜 카드]`,
    `• 대상 위치: ${deal.maskedRegionLabel} (상세 지번은 비밀유지·성과보수 확약 후 공개)`,
    `• 부지 규모: 연접 ${metrics.parcelCount}필지 총 ${metrics.totalAreaSqm.toLocaleString()}㎡ (${metrics.totalAreaPyeong}평) · 연접검증 ${metrics.allContiguous ? '통과' : '보완필요'}`,
    `• 지주 작업 현황: 매도의향/약정 ${metrics.committedAreaPercent}% 확보`,
    `• 랜드 인사이트 점수: ${deal.landInsightScore}점 (${deal.landInsightGrade})`,
    ``,
    `[핵심 수지 요약]`,
    `• 추천 상품 / 용적률: ${deal.targetUse} / ${deal.targetFarPercent}%`,
    `• 추정 토지비: 약 ${economics.totalLandCostEok}억원 (평당 ${metrics.avgPricePerPyeongManwon.toLocaleString()}만원)`,
    `• 목표 84㎡ 분양가: ${deal.estimatedPresalePrice84Manwon.toLocaleString()}만원`,
    `• 예상 총 개발이익: 약 ${economics.grossDevProfitEok}억원 (예상 IRR ${economics.estimatedIrrPercent}%)`,
    `• 파트너(PM) 성과보수 제안: 법정 중개보수 별도 / 개발이익의 ${deal.pmFeeRatePercent}% (약 ${(economics.pmConsultingFeeManwon / 10000).toFixed(2)}억원)`,
  ].join('\n');
}

/**
 * 입력한 지역명을 바탕으로 개발사 지역 필터용 권역을 자동 판별합니다.
 */
export function inferRegionGroup(regionName: string): DealRegionGroup {
  if (regionName.includes('서울')) return 'seoul';
  if (
    regionName.includes('성남') ||
    regionName.includes('분당') ||
    regionName.includes('판교') ||
    regionName.includes('용인') ||
    regionName.includes('수원') ||
    regionName.includes('화성') ||
    regionName.includes('동탄') ||
    regionName.includes('평택') ||
    regionName.includes('과천') ||
    regionName.includes('안양')
  ) {
    return 'gyeonggi_south';
  }
  if (
    regionName.includes('인천') ||
    regionName.includes('고양') ||
    regionName.includes('파주') ||
    regionName.includes('김포') ||
    regionName.includes('남양주') ||
    regionName.includes('의정부') ||
    regionName.includes('하남')
  ) {
    return 'gyeonggi_north_incheon';
  }
  return 'regional';
}

/**
 * 개발사 보드에는 정확한 면적 대신 대략적인 규모대(백 단위 반올림)만 노출합니다.
 */
export function buildApproxScaleLabel(totalAreaSqm: number, parcelCount: number): string {
  const approxSqm = Math.max(100, Math.round(totalAreaSqm / 100) * 100);
  const approxPyeong = Math.max(30, Math.round(totalAreaSqm / 3.3058 / 50) * 50);
  return `${approxSqm.toLocaleString()}㎡대 (약 ${approxPyeong.toLocaleString()}평대 · ${parcelCount}필지 안팎)`;
}

/**
 * 블라인드 딜 보드 기본 검증 샘플 (실제 데이터 기반 초기 딜 목록)
 */
export const SAMPLE_BLIND_DEALS: PartnerDealCard[] = [
  {
    id: 'deal-sample-yangjae',
    region: '서울특별시 서초구 양재동',
    maskedRegionLabel: '서울 서초구 양재동 역세권 (상세 지번 NCNDA 후 공개)',
    maskedParcelSummary: '연접 5필지 · 총 2,480㎡ (약 750평)',
    exactAddress: '서울특별시 서초구 양재동 241-3 외 4필지',
    totalAreaSqm: 2480,
    parcelCount: 5,
    allContiguous: true,
    landInsightScore: 86,
    landInsightGrade: 'S등급 (최우수)',
    consentRatePercent: 82,
    propertyCategory: 'apt',
    regionGroup: 'seoul',
    themes: ['high_consent', 'high_irr', 'station_core'],
    approxScaleLabel: '2,000㎡대 (약 700평대 · 5필지 안팎)',
    targetUse: '주상복합·중소형 아파트',
    targetFarPercent: 320,
    estimatedPresalePrice84Manwon: 198000,
    estimatedDevProfitEok: 142.5,
    estimatedIrrPercent: 18.4,
    role: 'agent_pm',
    authorAlias: '서초부지발굴팀 (공인중개사·PM)',
    pmFeeRatePercent: 5,
    landownerSharePercent: 25,
    safeTrade: {
      stage: 'open_blind',
      exclusivityDays: 60,
      safeChannelCode: 'LD-SC241',
    },
    createdAt: '2026-12-14T09:30:00Z',
    isSample: true,
    parcels: [
      { id: 'p1', jibun: '양재동 241-3', areaSqm: 640, landUse: '제3종일반주거지역', stage: '약정확보', pricePerPyeongManwon: 6800, isContiguous: true, note: '핵심 코너 필지 · 매도약정 완료' },
      { id: 'p2', jibun: '양재동 241-4', areaSqm: 520, landUse: '제3종일반주거지역', stage: '약정확보', pricePerPyeongManwon: 6400, isContiguous: true, note: '노후 다가구 · 지주 동의 완료' },
      { id: 'p3', jibun: '양재동 241-5', areaSqm: 480, landUse: '제3종일반주거지역', stage: '매도의향', pricePerPyeongManwon: 6300, isContiguous: true, note: '가격 협의 완료, 계약서 검토 중' },
      { id: 'p4', jibun: '양재동 241-6', areaSqm: 430, landUse: '제3종일반주거지역', stage: '매도의향', pricePerPyeongManwon: 6200, isContiguous: true, note: '상속 지분 정리 완료' },
      { id: 'p5', jibun: '양재동 241-9', areaSqm: 410, landUse: '제3종일반주거지역', stage: '지주접촉', pricePerPyeongManwon: 6500, isContiguous: true, note: '대토 또는 현금청산 조건 조율 중' },
    ],
  },
  {
    id: 'deal-sample-jeongja',
    region: '경기도 성남시 분당구 정자동',
    maskedRegionLabel: '성남 분당구 정자동 신분당선 도보권 (상세 지번 비공개)',
    maskedParcelSummary: '대지주 보유 1필지 + 연접 3필지 · 총 1,920㎡ (약 581평)',
    exactAddress: '경기도 성남시 분당구 정자동 118-2 외 3필지',
    totalAreaSqm: 1920,
    parcelCount: 4,
    allContiguous: true,
    landInsightScore: 84,
    landInsightGrade: 'A등급 (우수)',
    consentRatePercent: 78,
    propertyCategory: 'officetel',
    regionGroup: 'gyeonggi_south',
    themes: ['high_consent', 'joint_dev', 'high_irr', 'station_core'],
    approxScaleLabel: '1,900㎡대 (약 500평대 · 4필지 안팎)',
    targetUse: '오피스텔·근린생활시설 복합',
    targetFarPercent: 450,
    estimatedPresalePrice84Manwon: 148000,
    estimatedDevProfitEok: 96.4,
    estimatedIrrPercent: 16.9,
    role: 'landowner',
    authorAlias: '정자 핵심지주 공동사업단',
    pmFeeRatePercent: 4,
    landownerSharePercent: 30,
    safeTrade: {
      stage: 'open_blind',
      exclusivityDays: 90,
      safeChannelCode: 'LD-BD118',
    },
    createdAt: '2026-12-13T15:10:00Z',
    isSample: true,
    parcels: [
      { id: 'j1', jibun: '정자동 118-2', areaSqm: 890, landUse: '준주거지역', stage: '약정확보', pricePerPyeongManwon: 5900, isContiguous: true, note: '제안 대지주 본인 소유(46% 지분)' },
      { id: 'j2', jibun: '정자동 118-3', areaSqm: 380, landUse: '준주거지역', stage: '매도의향', pricePerPyeongManwon: 5600, isContiguous: true, note: '지주공동사업 동참 의향' },
      { id: 'j3', jibun: '정자동 118-4', areaSqm: 350, landUse: '준주거지역', stage: '매도의향', pricePerPyeongManwon: 5500, isContiguous: true, note: '현금 매각 희망' },
      { id: 'j4', jibun: '정자동 118-5', areaSqm: 300, landUse: '준주거지역', stage: '지주접촉', pricePerPyeongManwon: 5700, isContiguous: true, note: '1차 제안서 전달 완료' },
    ],
  },
  {
    id: 'deal-sample-gugal',
    region: '경기도 용인시 기흥구 구갈동',
    maskedRegionLabel: '용인 기흥구 GTX·수인분당선 환승권 (상세 지번 비공개)',
    maskedParcelSummary: '연접 6필지 · 총 3,310㎡ (약 1,001평)',
    exactAddress: '경기도 용인시 기흥구 구갈동 552-1 외 5필지',
    totalAreaSqm: 3310,
    parcelCount: 6,
    allContiguous: true,
    landInsightScore: 81,
    landInsightGrade: 'A등급 (우수)',
    consentRatePercent: 71,
    propertyCategory: 'apt',
    regionGroup: 'gyeonggi_south',
    themes: ['high_irr', 'station_core'],
    approxScaleLabel: '3,000㎡대 (약 1,000평대 · 6필지 안팎)',
    targetUse: '중소형 아파트 단지',
    targetFarPercent: 250,
    estimatedPresalePrice84Manwon: 92000,
    estimatedDevProfitEok: 84.0,
    estimatedIrrPercent: 15.6,
    role: 'agent_pm',
    authorAlias: '기흥역세권 개발파트너스',
    pmFeeRatePercent: 6,
    landownerSharePercent: 22,
    safeTrade: {
      stage: 'open_blind',
      exclusivityDays: 60,
      safeChannelCode: 'LD-GH552',
    },
    createdAt: '2026-12-12T11:00:00Z',
    isSample: true,
    parcels: [
      { id: 'g1', jibun: '구갈동 552-1', areaSqm: 720, landUse: '제2종일반주거지역', stage: '약정확보', pricePerPyeongManwon: 2450, isContiguous: true },
      { id: 'g2', jibun: '구갈동 552-2', areaSqm: 610, landUse: '제2종일반주거지역', stage: '약정확보', pricePerPyeongManwon: 2400, isContiguous: true },
      { id: 'g3', jibun: '구갈동 552-3', areaSqm: 580, landUse: '제2종일반주거지역', stage: '매도의향', pricePerPyeongManwon: 2350, isContiguous: true },
      { id: 'g4', jibun: '구갈동 552-4', areaSqm: 510, landUse: '제2종일반주거지역', stage: '매도의향', pricePerPyeongManwon: 2350, isContiguous: true },
      { id: 'g5', jibun: '구갈동 552-7', areaSqm: 470, landUse: '제2종일반주거지역', stage: '지주접촉', pricePerPyeongManwon: 2400, isContiguous: true },
      { id: 'g6', jibun: '구갈동 552-8', areaSqm: 420, landUse: '제2종일반주거지역', stage: '검토중', pricePerPyeongManwon: 2500, isContiguous: true },
    ],
  },
];

/**
 * 제안자가 선택한 개발 유형 + 필지 용도지역 + 브이월드 규제구역 경고를 종합해
 * [절대 불가(업로드 차단)] / [조건부·돌파 필요(경고 명기 + 감점)] / [적합]을 판정합니다.
 */
export function evaluatePartnerDealFeasibility(params: {
  propertyCategory: PartnerPropertyCategory;
  parcels: AssemblyParcelItem[];
  allContiguous: boolean;
  vworldZones?: string[];
  vworldAlerts?: string[];
  claimOverride?: boolean;
  overrideReason?: string;
}): DealRegulatoryCheckResult {
  const {
    propertyCategory,
    parcels,
    allContiguous,
    vworldZones = [],
    vworldAlerts = [],
    claimOverride = false,
    overrideReason = '',
  } = params;

  const zoneText = [
    ...parcels.map((p) => p.landUse),
    ...vworldZones,
    ...vworldAlerts,
  ].join(' ');

  const blockedReasons: string[] = [];
  const conditionalReasons: string[] = [];

  // 1. 비연접 필지 체크
  if (!allContiguous) {
    blockedReasons.push('서로 떨어진(비연접) 필지가 포함되어 있어 단일 단지·건축 인허가가 불가능합니다.');
  }

  // 1-1. 전체 합필 필지 기준 맹지 미해소 및 소송·압류·공유지분 특수권리 게이트
  if (parcels.length > 0 && parcels.every((p) => p.hasRoadFrontage === false)) {
    blockedReasons.push('합필된 전체 필지가 4m 이상 도로와 접하지 않은 맹지 상태여서 건축 인허가가 불가합니다.');
  }
  const hasLitigation = parcels.some((p) => p.rightsStatus === 'litigation');
  if (hasLitigation) {
    conditionalReasons.push('소송·압류·가처분 등 특수권리 필지가 포함되어 있어 말소·합의 조건 확인이 필수입니다.');
  }
  const hasPartialShare = parcels.some(
    (p) => typeof p.ownershipSharePercent === 'number' && p.ownershipSharePercent < 100
  );
  if (hasPartialShare) {
    conditionalReasons.push('공유지분(100% 미만) 필지가 포함되어 전 지분권자 매도 동의 확보가 필요합니다.');
  }

  // 2. 절대 개발 불가 법령 구역 체크 (동의어 중복 방지)
  const hardRules: Array<{ keywords: string[]; label: string }> = [
    { keywords: ['개발제한구역', '그린벨트'], label: '개발제한구역(그린벨트)' },
    { keywords: ['상수원보호'], label: '상수원보호구역' },
    { keywords: ['군사기지', '군사시설보호'], label: '군사시설보호구역' },
    { keywords: ['자연환경보전'], label: '자연환경보전지역' },
    { keywords: ['보전산지', '공익용산지'], label: '보전산지(공익용산지)' },
    { keywords: ['농업진흥지역', '절대농지'], label: '농업진흥지역(절대농지)' },
    { keywords: ['보전녹지'], label: '보전녹지지역' },
    { keywords: ['문화재보호'], label: '문화재보호구역' },
  ];
  for (const rule of hardRules) {
    if (rule.keywords.some((kw) => zoneText.includes(kw))) {
      blockedReasons.push(`법령상 절대 제한구역(${rule.label})이 검출되어 일반 개발 등록이 불가합니다.`);
    }
  }

  // 3. 용도지역과 개발 유형의 원천 불일치 체크
  if (propertyCategory === 'industrial') {
    if (
      zoneText.includes('전용주거') ||
      zoneText.includes('제1종일반주거') ||
      zoneText.includes('제2종일반주거') ||
      zoneText.includes('자연녹지')
    ) {
      blockedReasons.push(
        '주거지역/자연녹지에서는 국토계획법상 공장·대형 물류·데이터센터 입지가 원천 제한됩니다.'
      );
    } else if (zoneText.includes('준주거')) {
      conditionalReasons.push('준주거지역 내 지식산업·소형 데이터센터는 환경·전력·민원 인허가 협의가 필요합니다.');
    }
  }

  if (propertyCategory === 'apt') {
    if (zoneText.includes('공업지역') && !zoneText.includes('준공업')) {
      blockedReasons.push('전용/일반공업지역에는 아파트 공동주택 건축이 허용되지 않습니다.');
    } else if (zoneText.includes('제1종일반주거')) {
      conditionalReasons.push('제1종일반주거지역(4층 이하 제한)으로 지구단위계획·종상향 인허가 돌파가 필요합니다.');
    } else if (zoneText.includes('자연녹지') || zoneText.includes('계획관리') || zoneText.includes('생산관리')) {
      conditionalReasons.push('녹지/관리지역은 도시개발·지구단위계획 또는 농지·산지전용 인허가가 선행되어야 합니다.');
    }
  }

  if (propertyCategory === 'officetel') {
    if (zoneText.includes('제1종전용주거') || zoneText.includes('제2종전용주거')) {
      blockedReasons.push('전용주거지역에는 오피스텔 건축이 허용되지 않습니다.');
    } else if (zoneText.includes('제1종일반주거')) {
      conditionalReasons.push('제1종일반주거지역은 층수·규모 제한으로 종상향 또는 도시형생활주택 전환 검토가 필요합니다.');
    }
  }

  if (propertyCategory === 'commercial') {
    if (zoneText.includes('제1종전용주거')) {
      blockedReasons.push('제1종전용주거지역은 근린상가·메디컬빌딩 건축이 제한됩니다.');
    } else if (zoneText.includes('자연녹지') || zoneText.includes('생산관리')) {
      conditionalReasons.push('녹지/관리지역 상가는 건폐율(20%대)·진입도로·전용허가 조건을 충족해야 합니다.');
    }
  }

  if (blockedReasons.length > 0) {
    return {
      status: 'blocked',
      headline: '🚫 절대 건축 불가 구역 (올릴 수 없음)',
      details: blockedReasons,
      scorePenalty: 0,
    };
  }

  if (conditionalReasons.length > 0 || claimOverride) {
    const details =
      conditionalReasons.length > 0
        ? conditionalReasons
        : ['제안자가 프로그램 기본 기준 외 현장 인허가 돌파 가능 부지로 신청했습니다.'];
    return {
      status: 'conditional',
      headline: '⚠️ 규제·조건부 주의 부지 (인허가 돌파 필요 · 보수 감점 적용)',
      details,
      scorePenalty: -12,
      overrideReason: overrideReason.trim() || undefined,
    };
  }

  return {
    status: 'eligible',
    headline: '✅ 법규 · 용도지역 사전 검증 통과',
    details: ['선택하신 개발 유형과 용도지역이 부합하며 치명적 규제 제한이 검출되지 않았습니다.'],
    scorePenalty: 0,
  };
}
