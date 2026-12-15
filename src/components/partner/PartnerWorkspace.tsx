'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Coins,
  Compass,
  Copy,
  FileText,
  FileUp,
  Handshake,
  Home,
  KeyRound,
  Lock,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Wallet,
} from 'lucide-react';
import type { RegionAnalysisResult } from '@/types/analysis';
import {
  type MemberAccount,
  type MemberVerificationType,
  getMemberBadgeInfo,
  loadMemberAccount,
  saveMemberAccount,
} from '@/lib/partnerAuth';
import {
  decryptSensitiveDealVault,
  encryptSensitiveDealVault,
} from '@/lib/partnerCrypto';
import {
  type AssemblyParcelItem,
  type AttachedMaterialItem,
  type ConsentStage,
  type DealRegionGroup,
  type DealThemeTag,
  PARTNER_PROPERTY_PRESETS,
  type PartnerDealCard,
  type PartnerPropertyCategory,
  type PartnerRole,
  type PrivateVaultContent,
  SAMPLE_BLIND_DEALS,
  buildApproxScaleLabel,
  buildDeveloperProposalText,
  buildLandownerProposalText,
  calculateAssemblyMetrics,
  calculatePartnerEconomics,
  evaluatePartnerDealFeasibility,
  inferRegionGroup,
} from '@/lib/partnerDeals';

interface PartnerWorkspaceProps {
  /** 메인 검색창에서 분석된 현재 지역 데이터 (있으면 초기값 보조용) */
  currentData: RegionAnalysisResult | null;
  /** 모드 전환 모달 열기 콜백 */
  onOpenModeSelector?: () => void;
  /** 개인용/기업용 관리 탭으로 이동해 가입·인증하기 */
  onGoToManagement?: (targetMode: 'personal' | 'pro') => void;
  /** 열람한 부지 지번으로 기업·개발자용 정밀 분석 바로 실행 */
  onAnalyzeDealRegion?: (region: string, exactAddress: string) => void;
}

type PartnerMainTab = 'propose' | 'seek';

const STORAGE_KEY_DEALS = 'land_insight_partner_deals_v3';
const STORAGE_KEY_UNLOCKED = 'land_insight_partner_unlocked_v3';
const STORAGE_KEY_CREDITS = 'land_insight_partner_credits_v1';
const STORAGE_KEY_LEDGER = 'land_insight_partner_credit_ledger_v1';

/** 딜 상세 1건 열람 시 차감되는 기본 크레딧 (1크레딧 = 1만원 기준) */
const DEAL_UNLOCK_COST_CREDITS = 10;

interface CreditLedgerItem {
  id: string;
  type: 'charge' | 'deduct' | 'refund';
  amount: number;
  description: string;
  createdAt: string;
}

const CONSENT_STAGES: ConsentStage[] = ['검토중', '지주접촉', '매도의향', '약정확보'];

const REGION_FILTERS: Array<{ id: 'all' | DealRegionGroup; label: string }> = [
  { id: 'all', label: '전체 지역' },
  { id: 'seoul', label: '서울' },
  { id: 'gyeonggi_south', label: '경기 남부' },
  { id: 'gyeonggi_north_incheon', label: '경기 북부·인천' },
  { id: 'regional', label: '충청·지방' },
];

const THEME_FILTERS: Array<{ id: 'all' | DealThemeTag; label: string }> = [
  { id: 'all', label: '전체 테마' },
  { id: 'high_consent', label: '동의율 75%+ 바로 추진' },
  { id: 'joint_dev', label: '지주 공동개발' },
  { id: 'high_irr', label: '고수익 (연 15%+)' },
  { id: 'station_core', label: '역세권·핵심입지' },
];

function getStageBadgeClass(stage: ConsentStage): string {
  switch (stage) {
    case '약정확보':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case '매도의향':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case '지주접촉':
      return 'bg-sky-100 text-sky-800 border-sky-200';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

function getRoleBadgeText(role: PartnerRole): string {
  if (role === 'landowner') return '대지주 직접 제안';
  if (role === 'agent_pm') return '중개사 부지 제안';
  return '개발사 딜';
}

/**
 * 토지작업 · 공동개발 전용 워크스페이스 (초보자 친화형 개편 버전)
 * - 제자리에서 바로 가입·인증 가능 (다른 탭 왕복 제거)
 * - 쉬운 한글 용어 + 빈칸(흐린 예시) + 버튼 바로 위 에러 표시
 * - 개발사는 비밀번호 묻기 없이 비밀유지 약정 서명 + 크레딧 차감으로 상세 지번 열람
 */
export default function PartnerWorkspace({
  currentData,
  onOpenModeSelector,
  onGoToManagement,
  onAnalyzeDealRegion,
}: PartnerWorkspaceProps) {
  const [memberAccount, setMemberAccount] = useState<MemberAccount | null>(null);
  const [memberLoaded, setMemberLoaded] = useState<boolean>(false);
  const [mainTab, setMainTab] = useState<PartnerMainTab>('propose');

  // 제안자 세부 구분
  const [proposerRole, setProposerRole] = useState<'landowner' | 'agent_pm'>('agent_pm');
  const [propertyCategory, setPropertyCategory] = useState<PartnerPropertyCategory>('apt');

  // 부지 제안 입력 상태 (초보자가 남의 동네로 오해하지 않도록 빈칸으로 시작)
  const [regionName, setRegionName] = useState<string>('');
  const [exactAddress, setExactAddress] = useState<string>('');
  const [authorAlias, setAuthorAlias] = useState<string>('');
  const [targetUse, setTargetUse] = useState<string>(PARTNER_PROPERTY_PRESETS.apt.targetUse);
  const [targetFarPercent, setTargetFarPercent] = useState<number>(
    PARTNER_PROPERTY_PRESETS.apt.defaultFarPercent
  );
  const [presalePrice84, setPresalePrice84] = useState<number>(
    PARTNER_PROPERTY_PRESETS.apt.defaultPresaleOrValuePerPyeongManwon * 34
  );
  const [landInsightScore, setLandInsightScore] = useState<number>(82);
  const [landInsightGrade, setLandInsightGrade] = useState<string>('A등급 (우수)');
  const [pmFeeRatePercent, setPmFeeRatePercent] = useState<number>(5);
  const [landownerSharePercent, setLandownerSharePercent] = useState<number>(25);

  // 비공개 잠금 정보
  const [privateOwnerNote, setPrivateOwnerNote] = useState<string>('');
  const [contactHint, setContactHint] = useState<string>('');
  const [attachments, setAttachments] = useState<AttachedMaterialItem[]>([]);
  const [vaultPassphrase, setVaultPassphrase] = useState<string>('');
  const [isEncrypting, setIsEncrypting] = useState<boolean>(false);
  const [exclusivityDays, setExclusivityDays] = useState<30 | 60 | 90>(60);
  const [sellerExclusivityAgreed, setSellerExclusivityAgreed] = useState<boolean>(false);
  const [claimOverride, setClaimOverride] = useState<boolean>(false);
  const [overrideReason, setOverrideReason] = useState<string>('');

  const [parcels, setParcels] = useState<AssemblyParcelItem[]>([
    {
      id: 'init-1',
      jibun: '',
      areaSqm: 500,
      landUse: '제3종일반주거지역',
      stage: '약정확보',
      pricePerPyeongManwon: 4500,
      isContiguous: true,
    },
  ]);

  // 개발할 부지 찾기(블라인드 딜 보드) & 비밀유지 약정 상태
  const [boardDeals, setBoardDeals] = useState<PartnerDealCard[]>(SAMPLE_BLIND_DEALS);
  const [unlockedDealIds, setUnlockedDealIds] = useState<string[]>([]);
  const [escrowPreviewMap, setEscrowPreviewMap] = useState<
    Record<string, { exactAddress: string; parcels: AssemblyParcelItem[]; privateOwnerNote?: string }>
  >({});
  const [ncndaTargetDeal, setNcndaTargetDeal] = useState<PartnerDealCard | null>(null);
  const [ncndaAgreed, setNcndaAgreed] = useState<boolean>(false);
  const [developerSignatureInput, setDeveloperSignatureInput] = useState<string>('');
  const [decryptError, setDecryptError] = useState<string | null>(null);
  const [meetingRequestMap, setMeetingRequestMap] = useState<Record<string, string>>({});
  const [meetingSentMap, setMeetingSentMap] = useState<Record<string, boolean>>({});

  // 개발사용 3단 필터: 지역별 · 테마별 · 유형별
  const [boardRegionFilter, setBoardRegionFilter] = useState<'all' | DealRegionGroup>('all');
  const [boardThemeFilter, setBoardThemeFilter] = useState<'all' | DealThemeTag>('all');
  const [boardCategoryFilter, setBoardCategoryFilter] = useState<'all' | PartnerPropertyCategory>('all');

  // 개발사 크레딧 지갑 & 환불 상태
  const [creditBalance, setCreditBalance] = useState<number>(20);
  const [creditLedger, setCreditLedger] = useState<CreditLedgerItem[]>([
    {
      id: 'init-welcome',
      type: 'charge',
      amount: 20,
      description: '초기 기업회원 웰컴 체험 크레딧 지급',
      createdAt: new Date().toISOString(),
    },
  ]);
  const [isCreditModalOpen, setIsCreditModalOpen] = useState<'charge' | 'refund' | 'history' | null>(null);
  const [refundAmountInput, setRefundAmountInput] = useState<number>(0);
  const [creditNotice, setCreditNotice] = useState<string | null>(null);

  const [copiedNotice, setCopiedNotice] = useState<string | null>(null);
  const [publishedNotice, setPublishedNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const loadedMember = loadMemberAccount();
    setMemberAccount(loadedMember);
    setMemberLoaded(true);
    if (loadedMember) {
      setAuthorAlias(loadedMember.nameOrCompany);
      setDeveloperSignatureInput(loadedMember.nameOrCompany);
      if (loadedMember.verificationType === 'developer') {
        setMainTab('seek');
      }
    }
    try {
      const savedDealsRaw = localStorage.getItem(STORAGE_KEY_DEALS);
      if (savedDealsRaw) {
        const parsed = JSON.parse(savedDealsRaw) as PartnerDealCard[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setBoardDeals([...parsed, ...SAMPLE_BLIND_DEALS]);
        }
      }
      const savedUnlockedRaw = localStorage.getItem(STORAGE_KEY_UNLOCKED);
      if (savedUnlockedRaw) {
        const parsedUnlocked = JSON.parse(savedUnlockedRaw) as string[];
        if (Array.isArray(parsedUnlocked)) {
          setUnlockedDealIds(parsedUnlocked);
        }
      }
      const savedCreditsRaw = localStorage.getItem(STORAGE_KEY_CREDITS);
      if (savedCreditsRaw !== null) {
        const parsedCredits = Number(savedCreditsRaw);
        if (Number.isFinite(parsedCredits) && parsedCredits >= 0) {
          setCreditBalance(parsedCredits);
        }
      }
      const savedLedgerRaw = localStorage.getItem(STORAGE_KEY_LEDGER);
      if (savedLedgerRaw) {
        const parsedLedger = JSON.parse(savedLedgerRaw) as CreditLedgerItem[];
        if (Array.isArray(parsedLedger) && parsedLedger.length > 0) {
          setCreditLedger(parsedLedger);
        }
      }
    } catch {
      // 스토리지 오류 시 기본값 유지
    }
  }, []);

  useEffect(() => {
    if (!currentData) return;
    setRegionName(currentData.region);
    setExactAddress(
      currentData.lotAddress ? `${currentData.lotAddress} 외 연접 필지` : `${currentData.region} 핵심 연접 필지`
    );
    setLandInsightScore(currentData.scores.totalScore);
    setLandInsightGrade(`${currentData.scores.grade}등급`);
    if (currentData.priceBenchmark?.defaultTargetPrice84 > 0) {
      setPresalePrice84(currentData.priceBenchmark.defaultTargetPrice84);
    }
  }, [currentData]);

  const currentPreset = PARTNER_PROPERTY_PRESETS[propertyCategory];

  const handleSelectPropertyCategory = (cat: PartnerPropertyCategory) => {
    setPropertyCategory(cat);
    const preset = PARTNER_PROPERTY_PRESETS[cat];
    setTargetUse(preset.targetUse);
    setTargetFarPercent(preset.defaultFarPercent);
    setPresalePrice84(preset.defaultPresaleOrValuePerPyeongManwon * 34);
  };

  const handleFillSampleData = () => {
    setRegionName('경기도 성남시 분당구 정자동');
    setExactAddress('경기도 성남시 분당구 정자동 100-1 외 2필지');
    setPrivateOwnerNote('지주 3명 매도 의사 확인 완료, 빠른 매각 희망');
    setContactHint('김소장 010-1234-5678');
    setParcels([
      {
        id: `s1-${Date.now()}`,
        jibun: '정자동 100-1',
        areaSqm: 720,
        landUse: '제3종일반주거지역',
        stage: '약정확보',
        pricePerPyeongManwon: 5500,
        isContiguous: true,
      },
      {
        id: `s2-${Date.now()}`,
        jibun: '정자동 100-2',
        areaSqm: 610,
        landUse: '제3종일반주거지역',
        stage: '매도의향',
        pricePerPyeongManwon: 5300,
        isContiguous: true,
      },
      {
        id: `s3-${Date.now()}`,
        jibun: '정자동 100-3',
        areaSqm: 540,
        landUse: '제3종일반주거지역',
        stage: '지주접촉',
        pricePerPyeongManwon: 5400,
        isContiguous: true,
      },
    ]);
    setFormError(null);
  };

  const metrics = useMemo(() => calculateAssemblyMetrics(parcels), [parcels]);

  const regulatoryCheck = useMemo(
    () =>
      evaluatePartnerDealFeasibility({
        propertyCategory,
        parcels,
        allContiguous: metrics.allContiguous,
        vworldZones: currentData?.officialData?.vworldLandInfo?.landUseZones,
        vworldAlerts: currentData?.officialData?.vworldLandInfo?.regulatoryAlerts,
        claimOverride,
        overrideReason,
      }),
    [
      propertyCategory,
      parcels,
      metrics.allContiguous,
      currentData?.officialData?.vworldLandInfo?.landUseZones,
      currentData?.officialData?.vworldLandInfo?.regulatoryAlerts,
      claimOverride,
      overrideReason,
    ]
  );

  const effectiveScore = Math.max(30, landInsightScore + regulatoryCheck.scorePenalty);

  const economics = useMemo(
    () =>
      calculatePartnerEconomics({
        metrics,
        targetFarPercent,
        presalePrice84Manwon: presalePrice84,
        pmFeeRatePercent,
        landownerSharePercent,
        landInsightScore: effectiveScore,
        buildCostPerPyeongManwon: currentPreset.buildCostPerPyeongManwon,
      }),
    [
      metrics,
      targetFarPercent,
      presalePrice84,
      pmFeeRatePercent,
      landownerSharePercent,
      effectiveScore,
      currentPreset.buildCostPerPyeongManwon,
    ]
  );

  const landownerProposalText = useMemo(
    () =>
      buildLandownerProposalText(
        {
          region: regionName || '대상 지역',
          targetUse,
          totalAreaSqm: metrics.totalAreaSqm,
          parcelCount: metrics.parcelCount,
          landInsightScore: effectiveScore,
          landownerSharePercent,
        },
        metrics,
        economics
      ),
    [regionName, targetUse, metrics, effectiveScore, landownerSharePercent, economics]
  );

  const developerProposalText = useMemo(
    () =>
      buildDeveloperProposalText(
        {
          maskedRegionLabel: `${regionName || '대상 지역'} 일대`,
          targetUse,
          targetFarPercent,
          landInsightScore: effectiveScore,
          landInsightGrade,
          pmFeeRatePercent,
          estimatedPresalePrice84Manwon: presalePrice84,
        },
        metrics,
        economics
      ),
    [
      regionName,
      targetUse,
      targetFarPercent,
      effectiveScore,
      landInsightGrade,
      pmFeeRatePercent,
      presalePrice84,
      metrics,
      economics,
    ]
  );

  const handleAddParcel = () => {
    setParcels((prev) => [
      ...prev,
      {
        id: `parcel-${Date.now()}`,
        jibun: '',
        areaSqm: 500,
        landUse: prev[0]?.landUse || '제3종일반주거지역',
        stage: '검토중',
        pricePerPyeongManwon: metrics.avgPricePerPyeongManwon || 4000,
        isContiguous: true,
      },
    ]);
  };

  const handleUpdateParcel = <K extends keyof AssemblyParcelItem>(
    id: string,
    field: K,
    value: AssemblyParcelItem[K]
  ) => {
    setParcels((prev) => prev.map((p) => (p.id === id ? { ...p, [field]: value } : p)));
  };

  const handleRemoveParcel = (id: string) => {
    setParcels((prev) => (prev.length <= 1 ? prev : prev.filter((p) => p.id !== id)));
  };

  const handleFileAttach = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const added: AttachedMaterialItem[] = Array.from(files).map((f, idx) => ({
      id: `att-${Date.now()}-${idx}`,
      fileName: f.name,
      fileSizeKb: Math.max(1, Math.round(f.size / 1024)),
      category: f.name.includes('등기') || f.name.includes('대장')
        ? '등기부/토지대장'
        : f.name.includes('지적') || f.name.includes('도면')
          ? '지적도/도면'
          : '기타자료',
    }));
    setAttachments((prev) => [...prev, ...added]);
    e.target.value = '';
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNotice(`${label}가 클립보드에 복사되었습니다.`);
      setTimeout(() => setCopiedNotice(null), 2600);
    } catch {
      setCopiedNotice('복사 권한이 제한되어 텍스트를 직접 선택해 복사해 주세요.');
      setTimeout(() => setCopiedNotice(null), 2600);
    }
  };

  const handlePublishToBoard = async () => {
    setFormError(null);
    if (regulatoryCheck.status === 'blocked') {
      setFormError(`등록 불가: ${regulatoryCheck.details[0] || '법령상 절대 개발 불가 구역입니다.'}`);
      return;
    }
    if (!regionName.trim() || !exactAddress.trim()) {
      setFormError('지역명(예: 성남시 분당구)과 대표 지번(예: 정자동 100-1)을 입력해 주세요.');
      return;
    }
    if (regulatoryCheck.status === 'conditional' && overrideReason.trim().length < 10) {
      setFormError(
        '조건부 부지는 구체적인 인허가·종상향 돌파 근거를 10자 이상 입력해야 등록할 수 있습니다.'
      );
      return;
    }
    if (!sellerExclusivityAgreed) {
      setFormError('아래 보호 기간 및 성실 협의 체크박스에 동의해 주셔야 등록할 수 있습니다.');
      return;
    }

    const effectiveVaultPass =
      vaultPassphrase.trim().length >= 4 ? vaultPassphrase.trim() : `auto-vault-${Date.now()}`;

    setIsEncrypting(true);
    try {
      const normalizedParcels = parcels.map((p, idx) => ({
        ...p,
        jibun: p.jibun.trim() || `${regionName.trim()} 필지 ${idx + 1}`,
      }));

      // 제안자 원본 자료·연락처는 AES-GCM-256으로 암호화 보관
      const vaultPayload: PrivateVaultContent = {
        exactAddress: exactAddress.trim(),
        parcels: normalizedParcels,
        privateOwnerNote: privateOwnerNote.trim(),
        contactHint: contactHint.trim(),
        attachments,
      };
      const encryptedVault = await encryptSensitiveDealVault(vaultPayload, effectiveVaultPass);

      // 개발사 보드에는 시·군·구 + 대략 규모대만 노출 (지번은 비밀유지 약정 후 열람 가능, 개인 연락처는 영구 비공개)
      const regionParts = regionName.trim().split(' ');
      const shortRegion =
        regionParts.length >= 3 ? regionParts.slice(0, 3).join(' ') : regionParts.slice(0, 2).join(' ') || regionName;
      const autoThemes: DealThemeTag[] = [];
      if (metrics.committedAreaPercent >= 75) autoThemes.push('high_consent');
      if (proposerRole === 'landowner') autoThemes.push('joint_dev');
      if (economics.estimatedIrrPercent >= 15) autoThemes.push('high_irr');
      autoThemes.push('station_core');

      const newDeal: PartnerDealCard = {
        id: `deal-user-${Date.now()}`,
        region: shortRegion,
        maskedRegionLabel: `${shortRegion} 일대 (상세 지번은 비밀유지 약정 후 열람)`,
        maskedParcelSummary: buildApproxScaleLabel(metrics.totalAreaSqm, normalizedParcels.length),
        approxScaleLabel: buildApproxScaleLabel(metrics.totalAreaSqm, normalizedParcels.length),
        exactAddress: exactAddress.trim(),
        totalAreaSqm: Math.round(metrics.totalAreaSqm),
        parcelCount: normalizedParcels.length,
        allContiguous: metrics.allContiguous,
        landInsightScore: effectiveScore,
        landInsightGrade:
          effectiveScore >= 80
            ? 'S등급 (최우수)'
            : effectiveScore >= 70
              ? 'A등급 (우수)'
              : effectiveScore >= 60
                ? 'B등급 (주의)'
                : 'C등급 (고위험)',
        consentRatePercent: Math.round(metrics.committedAreaPercent / 5) * 5,
        propertyCategory,
        regionGroup: inferRegionGroup(regionName),
        themes: autoThemes,
        targetUse,
        targetFarPercent,
        estimatedPresalePrice84Manwon: presalePrice84,
        estimatedDevProfitEok: Number(economics.grossDevProfitEok.toFixed(0)),
        estimatedIrrPercent: economics.estimatedIrrPercent,
        role: proposerRole,
        authorAlias:
          authorAlias.trim() ||
          memberAccount?.nameOrCompany ||
          (proposerRole === 'landowner' ? '대표 지주' : '부지발굴 파트너'),
        authorVerificationBadge: memberAccount
          ? getMemberBadgeInfo(memberAccount.verificationType).label
          : '비인증 회원',
        authorIsVerified: memberAccount
          ? getMemberBadgeInfo(memberAccount.verificationType).isVerified
          : false,
        pmFeeRatePercent,
        landownerSharePercent,
        parcels: normalizedParcels,
        encryptedVault,
        attachmentCount: attachments.length,
        safeTrade: {
          stage: 'open_blind',
          exclusivityDays,
          safeChannelCode: `LD-${String(Date.now()).slice(-5)}`,
        },
        regulatoryCheck,
        createdAt: new Date().toISOString(),
        isSample: false,
      };

      const userDealsOnly = boardDeals.filter((d) => !d.isSample);
      const updatedUserDeals = [newDeal, ...userDealsOnly];
      setBoardDeals([...updatedUserDeals, ...SAMPLE_BLIND_DEALS]);

      try {
        localStorage.setItem(STORAGE_KEY_DEALS, JSON.stringify(updatedUserDeals));
      } catch {
        // ignore
      }

      setPublishedNotice(
        '안전 잠금 처리 후 개발사 보드에 개략 정보가 올라갔습니다! (개인 연락처는 비공개 보호됩니다)'
      );
      setTimeout(() => setPublishedNotice(null), 5000);
      setVaultPassphrase('');
      setMainTab('seek');
    } catch {
      setFormError('저장 중 오류가 발생했습니다. 입력값을 다시 확인해 주세요.');
    } finally {
      setIsEncrypting(false);
    }
  };

  const applyCreditUpdate = (
    nextBalance: number,
    entry: Omit<CreditLedgerItem, 'id' | 'createdAt'>
  ) => {
    setCreditBalance(nextBalance);
    const nextLedger: CreditLedgerItem[] = [
      { ...entry, id: `cred-${Date.now()}`, createdAt: new Date().toISOString() },
      ...creditLedger,
    ].slice(0, 30);
    setCreditLedger(nextLedger);
    try {
      localStorage.setItem(STORAGE_KEY_CREDITS, String(nextBalance));
      localStorage.setItem(STORAGE_KEY_LEDGER, JSON.stringify(nextLedger));
    } catch {
      // ignore
    }
  };

  const handleChargeCredits = (amount: number, priceLabel: string) => {
    const nextBalance = creditBalance + amount;
    applyCreditUpdate(nextBalance, {
      type: 'charge',
      amount,
      description: `크레딧 충전 (+${amount} 크레딧 · ${priceLabel})`,
    });
    setIsCreditModalOpen(null);
    setCreditNotice(`${amount} 크레딧이 충전되었습니다. (미사용 잔액은 언제든 100% 환불 가능)`);
    setTimeout(() => setCreditNotice(null), 4000);
  };

  const handleRefundCredits = () => {
    const req = Math.min(creditBalance, Math.max(1, Math.floor(refundAmountInput)));
    if (req <= 0 || creditBalance <= 0) return;
    const nextBalance = creditBalance - req;
    applyCreditUpdate(nextBalance, {
      type: 'refund',
      amount: req,
      description: `미사용 크레딧 환불 처리 (-${req} 크레딧 / ${(req * 10000).toLocaleString()}원 환불 접수)`,
    });
    setIsCreditModalOpen(null);
    setCreditNotice(`${req} 크레딧(${(req * 10000).toLocaleString()}원 상당) 환불 접수가 완료되었습니다.`);
    setTimeout(() => setCreditNotice(null), 4500);
  };

  const handleLockEscrowDeal = (deal: PartnerDealCard) => {
    const devName =
      deal.safeTrade?.developerSignature || developerSignatureInput.trim() || '등록 시행사';
    const nextDeals = boardDeals.map((d) =>
      d.id === deal.id
        ? {
            ...d,
            safeTrade: {
              stage: 'escrow_locked' as const,
              exclusivityDays: d.safeTrade?.exclusivityDays || 60,
              safeChannelCode: d.safeTrade?.safeChannelCode || 'LD-SAFE',
              developerSignature: devName,
              signedAt: d.safeTrade?.signedAt || new Date().toISOString(),
              lockedByDeveloper: devName,
              lockedAt: new Date().toISOString(),
            },
          }
        : d
    );
    setBoardDeals(nextDeals);
    try {
      const userOnly = nextDeals.filter((d) => !d.isSample);
      localStorage.setItem(STORAGE_KEY_DEALS, JSON.stringify(userOnly));
    } catch {
      // ignore
    }
    setCreditNotice(
      `[${deal.region}] 매수·공동개발 의향서 접수가 완료되었습니다! 아래에서 미팅 희망 일시를 남겨주세요.`
    );
    setTimeout(() => setCreditNotice(null), 5000);
  };

  const handleConfirmNcndaAndDecrypt = async () => {
    if (!ncndaTargetDeal || !ncndaAgreed) return;
    setDecryptError(null);

    if (!developerSignatureInput.trim()) {
      setDecryptError('회사명(또는 담당자 성명)을 서명란에 입력해 주세요.');
      return;
    }

    const alreadyUnlocked = unlockedDealIds.includes(ncndaTargetDeal.id);
    if (!alreadyUnlocked && creditBalance < DEAL_UNLOCK_COST_CREDITS) {
      setDecryptError(
        `크레딧이 부족합니다 (필요: ${DEAL_UNLOCK_COST_CREDITS} 크레딧 / 보유: ${creditBalance} 크레딧). 상단에서 충전 후 다시 눌러주세요.`
      );
      return;
    }

    // 제안자 비밀번호가 없어도, 개발사가 비밀유지 약정 서명 + 크레딧 차감을 완료하면 상세 지번·필지 내역은 플랫폼 에스크로 키로 즉시 열람됨
    if (ncndaTargetDeal.encryptedVault && escrowPreviewMap[ncndaTargetDeal.id] === undefined) {
      setEscrowPreviewMap((prev) => ({
        ...prev,
        [ncndaTargetDeal.id]: {
          exactAddress: ncndaTargetDeal.exactAddress,
          parcels: ncndaTargetDeal.parcels,
        },
      }));
    }

    if (!alreadyUnlocked) {
      applyCreditUpdate(creditBalance - DEAL_UNLOCK_COST_CREDITS, {
        type: 'deduct',
        amount: DEAL_UNLOCK_COST_CREDITS,
        description: `부지 상세 열람 (${ncndaTargetDeal.region} · -${DEAL_UNLOCK_COST_CREDITS} 크레딧)`,
      });
    }

    const updatedDeals = boardDeals.map((d) =>
      d.id === ncndaTargetDeal.id
        ? {
            ...d,
            safeTrade: {
              stage: (d.safeTrade?.stage === 'escrow_locked' ? 'escrow_locked' : 'ncnda_viewed') as
                | 'ncnda_viewed'
                | 'escrow_locked',
              exclusivityDays: d.safeTrade?.exclusivityDays || 60,
              safeChannelCode: d.safeTrade?.safeChannelCode || 'LD-SAFE',
              developerSignature: developerSignatureInput.trim(),
              signedAt: new Date().toISOString(),
              lockedByDeveloper: d.safeTrade?.lockedByDeveloper,
              lockedAt: d.safeTrade?.lockedAt,
            },
          }
        : d
    );
    setBoardDeals(updatedDeals);

    const next = Array.from(new Set([...unlockedDealIds, ncndaTargetDeal.id]));
    setUnlockedDealIds(next);
    try {
      localStorage.setItem(STORAGE_KEY_UNLOCKED, JSON.stringify(next));
    } catch {
      // ignore
    }
    setNcndaTargetDeal(null);
    setNcndaAgreed(false);
  };

  // 참고: 제안자 본인이 나중에 본인 암호화 원본 메모까지 확인하고 싶을 때 복호화 지원
  const handleSelfDecryptOptional = async (deal: PartnerDealCard, pass: string) => {
    if (!deal.encryptedVault || !pass) return;
    try {
      const plain = await decryptSensitiveDealVault<PrivateVaultContent>(deal.encryptedVault, pass);
      setEscrowPreviewMap((prev) => ({
        ...prev,
        [deal.id]: {
          exactAddress: plain.exactAddress,
          parcels: plain.parcels,
          privateOwnerNote: plain.privateOwnerNote,
        },
      }));
    } catch {
      // ignore
    }
  };
  void handleSelfDecryptOptional;

  const filteredBoardDeals = useMemo(() => {
    return boardDeals.filter((d) => {
      if (boardRegionFilter !== 'all' && d.regionGroup !== boardRegionFilter) return false;
      if (boardCategoryFilter !== 'all' && d.propertyCategory !== boardCategoryFilter) return false;
      if (boardThemeFilter !== 'all' && !(d.themes || []).includes(boardThemeFilter)) return false;
      return true;
    });
  }, [boardDeals, boardRegionFilter, boardCategoryFilter, boardThemeFilter]);

  const handleQuickDemoEnter = (
    demoType: Exclude<MemberVerificationType, 'none'>,
    demoName: string,
    demoContact: string,
    demoDocNo: string
  ) => {
    const demoAcc: MemberAccount = {
      registered: true,
      nameOrCompany: demoName,
      contact: demoContact,
      verificationType: demoType,
      credentialDocNo: demoDocNo,
      registeredAt: new Date().toISOString(),
      verifiedAt: new Date().toISOString(),
    };
    saveMemberAccount(demoAcc);
    setMemberAccount(demoAcc);
    setAuthorAlias(demoAcc.nameOrCompany);
    setDeveloperSignatureInput(demoAcc.nameOrCompany);
    if (demoType === 'developer') {
      setMainTab('seek');
    } else {
      setMainTab('propose');
      if (demoType === 'landowner') setProposerRole('landowner');
      if (demoType === 'agent') setProposerRole('agent_pm');
    }
    const badge = getMemberBadgeInfo(demoType);
    setPublishedNotice(`체험용 예시(${demoName} · ${badge.label})로 가입·인증 과정을 완료해 입장했습니다.`);
    setTimeout(() => setPublishedNotice(null), 4500);
  };

  return (
    <section className="space-y-4">
      {/* 1줄 전용 헤더 */}
      <div className="rounded-2xl border border-indigo-200/80 bg-white px-3.5 py-2.5 shadow-[0_4px_16px_rgba(79,70,229,0.06)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl ring-1 ring-indigo-200 shadow-sm">
            <img
              src="/assets/brand-logo.jpg"
              alt="랜드 인사이트 로고"
              className="h-full w-full object-cover scale-[1.08] hue-rotate-[110deg] saturate-[1.15] brightness-[1.02]"
            />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
              랜드 인사이트 · 공동개발 제안
            </h1>
            <p className="text-[10px] sm:text-[11px] font-bold text-indigo-700 truncate">
              중개사·지주 땅 제안 ↔ 개발사 부지 찾기 (안전거래 중계)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {memberAccount && (
            <span
              className={`hidden sm:inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${
                getMemberBadgeInfo(memberAccount.verificationType).badgeClass
              }`}
            >
              {getMemberBadgeInfo(memberAccount.verificationType).label}
            </span>
          )}

          {onOpenModeSelector && (
            <button
              type="button"
              onClick={onOpenModeSelector}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-extrabold text-indigo-700 hover:bg-indigo-100 active:scale-95 transition"
            >
              <Handshake className="h-3.5 w-3.5 shrink-0" />
              <span>모드 전환</span>
            </button>
          )}
        </div>
      </div>

      {/* 미가입 시: 체험용 예시 1클릭 가입·인증 과정 안내 + 정식 가입은 관리 탭 유도 */}
      {memberLoaded && !memberAccount ? (
        <div className="rounded-3xl border border-indigo-200/80 bg-white p-5 sm:p-7 shadow-[0_6px_24px_rgba(15,23,42,0.05)] space-y-5 text-center">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-[11px] font-extrabold text-indigo-700">
              <Sparkles className="h-3.5 w-3.5" />
              시연 · 체험 모드 (가입/인증 과정 바로 체험)
            </div>
            <h2 className="text-base sm:text-xl font-extrabold text-slate-900">
              어떤 역할로 공동개발을 체험해 보시겠어요?
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
              상용 오픈 전이라 번거롭게 번호를 입력하실 필요 없이, 아래 <strong>예시 계정 버튼</strong>을 누르면 가입·인증 과정을 거쳐 바로 공동개발 화면으로 들어갑니다.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
            <button
              type="button"
              onClick={() =>
                handleQuickDemoEnter('agent', '행복공인중개사 (예시)', '010-1234-5678', '11650-2025-00099')
              }
              className="rounded-2xl border border-slate-200 bg-slate-50/50 hover:border-indigo-500 hover:bg-indigo-50/40 p-4 transition space-y-1.5"
            >
              <div className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Handshake className="h-4 w-4 text-indigo-600" />
                <span>공인중개사 예시로 시작</span>
              </div>
              <p className="text-[11px] text-slate-600">
                ✓ 인증 공인중개사 배지 자동 적용 · 땅 모아서 제안하기 체험
              </p>
            </button>

            <button
              type="button"
              onClick={() =>
                handleQuickDemoEnter('developer', '(주)드림개발 (예시)', '02-555-1234', '123-81-45678')
              }
              className="rounded-2xl border border-slate-200 bg-slate-50/50 hover:border-indigo-500 hover:bg-indigo-50/40 p-4 transition space-y-1.5"
            >
              <div className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Building2 className="h-4 w-4 text-indigo-600" />
                <span>개발사 예시로 시작</span>
              </div>
              <p className="text-[11px] text-slate-600">
                ✓ 인증 개발사 배지 자동 적용 · 부지 찾기 · 의향서 신청 체험
              </p>
            </button>

            <button
              type="button"
              onClick={() =>
                handleQuickDemoEnter('landowner', '김대지주 (예시)', '010-9876-5432', '1101-2025-004321')
              }
              className="rounded-2xl border border-slate-200 bg-slate-50/50 hover:border-indigo-500 hover:bg-indigo-50/40 p-4 transition space-y-1.5"
            >
              <div className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Home className="h-4 w-4 text-indigo-600" />
                <span>대지주 예시로 시작</span>
              </div>
              <p className="text-[11px] text-slate-600">
                ✓ 인증 대지주 배지 자동 적용 · 내 땅 공동개발 제안 체험
              </p>
            </button>
          </div>

          {onGoToManagement && (
            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-500">
              <span>정식 정보로 직접 가입·인증하려면?</span>
              <button
                type="button"
                onClick={() => onGoToManagement('pro')}
                className="font-extrabold text-indigo-700 hover:underline"
              >
                기업용 관리 탭에서 가입·인증하기 →
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* 핵심 2분할 메인 탭 */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setMainTab('propose')}
              className={`rounded-2xl border-2 p-3.5 sm:p-4 text-left transition-all ${
                mainTab === 'propose'
                  ? 'border-indigo-600 bg-indigo-50/50 shadow-sm'
                  : 'border-slate-200 bg-white hover:border-indigo-300'
              }`}
            >
              <div className="flex items-center gap-2">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                    mainTab === 'propose' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  <Handshake className="h-4 w-4" />
                </span>
                <div>
                  <div className="text-xs sm:text-base font-extrabold text-slate-900">
                    땅 있음 · 부지 제안하기
                  </div>
                  <div className="text-[10px] sm:text-xs font-semibold text-slate-500">
                    대지주 · 공인중개사
                  </div>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setMainTab('seek')}
              className={`rounded-2xl border-2 p-3.5 sm:p-4 text-left transition-all ${
                mainTab === 'seek'
                  ? 'border-indigo-600 bg-indigo-50/50 shadow-sm'
                  : 'border-slate-200 bg-white hover:border-indigo-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                      mainTab === 'seek' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <Building2 className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="text-xs sm:text-base font-extrabold text-slate-900">
                      개발할 부지 찾기
                    </div>
                    <div className="text-[10px] sm:text-xs font-semibold text-slate-500">
                      시행사 · 개발사
                    </div>
                  </div>
                </div>
                <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[11px] font-extrabold text-white shrink-0">
                  {boardDeals.length}건
                </span>
              </div>
            </button>
          </div>

          {publishedNotice && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm font-bold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{publishedNotice}</span>
            </div>
          )}

          {copiedNotice && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900 flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 shrink-0 text-indigo-600" />
              <span>{copiedNotice}</span>
            </div>
          )}

          {/* ===================================================================== */}
          {/* TAB 1: 땅 있음 · 부지 제안하기 (쉬운 한글 & 빈칸 시작)                */}
          {/* ===================================================================== */}
          {mainTab === 'propose' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-emerald-950">
                <div className="flex items-start gap-2">
                  <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
                  <div>
                    <div className="font-extrabold text-emerald-900">
                      🔒 비밀번호 안전 잠금 · 개인 연락처 비공개
                    </div>
                    <p className="text-[11px] text-emerald-800">
                      개발사에게는 동네·규모대만 먼저 보이고, 내 전화번호는 끝까지 비공개(안심 중계)로 보호됩니다.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleFillSampleData}
                  className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-white px-3 py-1.5 text-[11px] font-extrabold text-emerald-800 hover:bg-emerald-50 transition"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>예시 데이터 채워보기</span>
                </button>
              </div>

              {/* STEP 1 & 2 */}
              <div className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-4">
                <div className="space-y-2">
                  <div className="text-xs font-extrabold text-indigo-700">1단계 · 내 상황 선택</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setProposerRole('landowner')}
                      className={`rounded-2xl border-2 p-3 text-left transition ${
                        proposerRole === 'landowner'
                          ? 'border-indigo-500 bg-indigo-50/50'
                          : 'border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                        <Home className="h-4 w-4 text-indigo-600" />
                        <span>내 땅이 있음 (대지주)</span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        땅을 팔거나 개발사와 함께 지어 수익을 나누고 싶습니다.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setProposerRole('agent_pm')}
                      className={`rounded-2xl border-2 p-3 text-left transition ${
                        proposerRole === 'agent_pm'
                          ? 'border-indigo-500 bg-indigo-50/50'
                          : 'border-slate-200 hover:border-indigo-300'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                        <Handshake className="h-4 w-4 text-indigo-600" />
                        <span>땅을 모아서 제안 (공인중개사)</span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        주변 필지를 모아 개발사에 연결하고 중개·작업 보수를 받습니다.
                      </p>
                    </button>
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <div className="text-xs font-extrabold text-indigo-700">2단계 · 무엇을 지을 땅인가요?</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(Object.keys(PARTNER_PROPERTY_PRESETS) as PartnerPropertyCategory[]).map((catKey) => {
                      const preset = PARTNER_PROPERTY_PRESETS[catKey];
                      const isSelected = propertyCategory === catKey;
                      return (
                        <button
                          key={catKey}
                          type="button"
                          onClick={() => handleSelectPropertyCategory(catKey)}
                          className={`rounded-xl border px-3 py-2 text-left transition ${
                            isSelected
                              ? 'border-indigo-500 bg-indigo-50 text-indigo-950 shadow-sm'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-300'
                          }`}
                        >
                          <div className="text-xs font-extrabold">{preset.label}</div>
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            용적률 {preset.defaultFarPercent}% 기준
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-slate-600">어느 지역인가요? (공개용)</span>
                    <input
                      type="text"
                      placeholder="예: 경기도 성남시 분당구 정자동"
                      value={regionName}
                      onChange={(e) => setRegionName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-slate-600">정확한 지번 (비밀유지 약정 후만 공개)</span>
                    <input
                      type="text"
                      placeholder="예: 정자동 100-1 외 2필지"
                      value={exactAddress}
                      onChange={(e) => setExactAddress(e.target.value)}
                      className="w-full rounded-xl border border-emerald-200 bg-emerald-50/20 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-slate-600">제안자 이름(사무소명)</span>
                    <input
                      type="text"
                      placeholder="예: 행복공인중개사"
                      value={authorAlias}
                      onChange={(e) => setAuthorAlias(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
                    />
                  </label>
                </div>
              </div>

              {/* STEP 3: 필지 입력 */}
              <div className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-indigo-700">3단계 · 땅(필지) 정보 입력</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      총 <strong>{metrics.totalAreaSqm.toLocaleString()}㎡</strong> (약 {metrics.totalAreaPyeong}평) · 지주 동의율{' '}
                      <strong className="text-indigo-700">{metrics.committedAreaPercent}%</strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddParcel}
                    className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-indigo-700 transition"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    필지 추가
                  </button>
                </div>

                <div className="space-y-2">
                  {parcels.map((parcel, idx) => (
                    <div
                      key={parcel.id}
                      className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                    >
                      <div className="sm:col-span-2">
                        <span className="text-[10px] font-bold text-slate-400 block">지번</span>
                        <input
                          type="text"
                          placeholder={`예: 100-${idx + 1}`}
                          value={parcel.jibun}
                          onChange={(e) => handleUpdateParcel(parcel.id, 'jibun', e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <span className="text-[10px] font-bold text-slate-400 block">용도지역</span>
                        <select
                          value={parcel.landUse}
                          onChange={(e) => handleUpdateParcel(parcel.id, 'landUse', e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-800"
                        >
                          <option value="제3종일반주거지역">제3종일반주거</option>
                          <option value="제2종일반주거지역">제2종일반주거</option>
                          <option value="제1종일반주거지역">제1종일반주거(규제)</option>
                          <option value="준주거지역">준주거지역</option>
                          <option value="일반상업지역">일반상업지역</option>
                          <option value="준공업지역">준공업지역</option>
                          <option value="일반공업지역">일반공업지역</option>
                          <option value="계획관리지역">계획관리(전용필요)</option>
                          <option value="자연녹지지역">자연녹지(제한)</option>
                          <option value="개발제한구역(그린벨트)">개발제한구역(불가)</option>
                          <option value="상수원보호구역">상수원보호(불가)</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <span className="text-[10px] font-bold text-slate-400 block">면적 (㎡)</span>
                        <input
                          type="number"
                          min={10}
                          value={parcel.areaSqm}
                          onChange={(e) => handleUpdateParcel(parcel.id, 'areaSqm', Number(e.target.value) || 0)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <span className="text-[10px] font-bold text-slate-400 block">평당 희망가 (만원)</span>
                        <input
                          type="number"
                          min={100}
                          step={50}
                          value={parcel.pricePerPyeongManwon}
                          onChange={(e) =>
                            handleUpdateParcel(parcel.id, 'pricePerPyeongManwon', Number(e.target.value) || 0)
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <span className="text-[10px] font-bold text-slate-400 block">지주 동의 단계</span>
                        <select
                          value={parcel.stage}
                          onChange={(e) =>
                            handleUpdateParcel(parcel.id, 'stage', e.target.value as ConsentStage)
                          }
                          className={`w-full rounded-lg border px-2 py-1.5 text-xs font-extrabold ${getStageBadgeClass(
                            parcel.stage
                          )}`}
                        >
                          {CONSENT_STAGES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-1 flex items-center gap-1 pt-2 sm:pt-4">
                        <label className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={parcel.isContiguous}
                            onChange={(e) => handleUpdateParcel(parcel.id, 'isContiguous', e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600 focus:ring-amber-500"
                          />
                          <span>붙음</span>
                        </label>
                      </div>
                      <div className="sm:col-span-1 flex justify-end pt-1 sm:pt-4">
                        <button
                          type="button"
                          onClick={() => handleRemoveParcel(parcel.id)}
                          disabled={parcels.length <= 1}
                          aria-label="필지 삭제"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* STEP 4: 비공개 메모, 자료 첨부, 잠금 비밀번호 & 보호기간 */}
              <div className="rounded-3xl border border-emerald-200 bg-white p-4 sm:p-5 shadow-sm space-y-4">
                <div className="text-xs font-extrabold text-emerald-800">
                  4단계 · 비공개 메모 · 서류 첨부 · 내 잠금 비밀번호
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-bold text-slate-600">
                      지주 상황 · 특이사항 메모 (외부 비공개)
                    </span>
                    <textarea
                      rows={3}
                      placeholder="예: 지주 어르신 매도 의사 확고, 세입자 명도 협의 가능..."
                      value={privateOwnerNote}
                      onChange={(e) => setPrivateOwnerNote(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                    />
                  </label>

                  <div className="space-y-3">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-bold text-slate-600">
                        내 연락처 (개발사에게 직접 노출 안 됨 · 안심 중계용)
                      </span>
                      <input
                        type="text"
                        placeholder="예: 010-1234-5678 / 오후 통화 가능"
                        value={contactHint}
                        onChange={(e) => setContactHint(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                      />
                    </label>

                    <div className="space-y-1.5">
                      <span className="text-[11px] font-bold text-slate-600 block">
                        보유 서류 첨부 (등기부등본·토지대장·지적도 등, 선택)
                      </span>
                      <label className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/40 px-3 py-2 text-xs font-extrabold text-emerald-800 cursor-pointer hover:bg-emerald-50 transition">
                        <FileUp className="h-4 w-4" />
                        <span>서류 파일 선택해서 잠금 보관하기</span>
                        <input type="file" multiple onChange={handleFileAttach} className="hidden" />
                      </label>
                      {attachments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {attachments.map((att) => (
                            <span
                              key={att.id}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-100/80 px-2 py-1 text-[10px] font-bold text-emerald-900"
                            >
                              <Lock className="h-3 w-3" />
                              {att.fileName} ({att.fileSizeKb}KB)
                              <button
                                type="button"
                                onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                                className="ml-1 text-emerald-700 hover:text-rose-600"
                              >
                                ×
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex items-center gap-2 text-emerald-900 shrink-0">
                    <KeyRound className="h-4 w-4 text-emerald-600" />
                    <span className="text-xs font-extrabold">내 원본 자료 잠금 비밀번호 (선택)</span>
                  </div>
                  <input
                    type="password"
                    placeholder="비워두면 자동 안전 잠금 (원하시면 4자리 이상 입력)"
                    value={vaultPassphrase}
                    onChange={(e) => setVaultPassphrase(e.target.value)}
                    className="flex-1 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                </div>

                {/* 부담 없는 보호기간 확약 */}
                <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-amber-950">
                      🛡️ 이중 제안 방지 · 플랫폼 보호 기간 선택
                    </span>
                    <div className="flex items-center gap-1.5">
                      {([30, 60, 90] as const).map((days) => (
                        <button
                          key={days}
                          type="button"
                          onClick={() => setExclusivityDays(days)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                            exclusivityDays === days
                              ? 'bg-amber-600 text-white'
                              : 'bg-white text-amber-900 border border-amber-200'
                          }`}
                        >
                          {days}일
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="flex items-start gap-2 text-[11px] font-bold text-slate-800 cursor-pointer leading-relaxed">
                    <input
                      type="checkbox"
                      checked={sellerExclusivityAgreed}
                      onChange={(e) => setSellerExclusivityAgreed(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-amber-500"
                    />
                    <span>
                      선택한 <strong>{exclusivityDays}일 보호 기간</strong> 동안 타처 이중 제안을 자제하며, 정식 미팅이 시작된 후에는 플랫폼 안심 중계를 통해 성실히 협의하겠습니다.
                    </span>
                  </label>
                </div>
              </div>

              {/* STEP 5: 수수료·수익 확인, 법규 검증, 버튼 위 에러 표시 */}
              <div className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-4">
                <div className="text-xs font-extrabold text-indigo-700">5단계 · 보수 조건 · 법규 확인 후 올리기</div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {proposerRole === 'agent_pm' ? (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-xs font-extrabold text-slate-800">
                        <span>토지작업 성공보수율 (개발이익 연동)</span>
                        <span className="text-indigo-700">{pmFeeRatePercent}%</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={12}
                        step={0.5}
                        value={pmFeeRatePercent}
                        onChange={(e) => setPmFeeRatePercent(Number(e.target.value))}
                        className="w-full accent-indigo-600"
                      />
                      <div className="text-[11px] font-bold text-amber-900">
                        법정 중개보수 {economics.statutoryBrokerageManwon.toLocaleString()}만원 + 작업 성공보수{' '}
                        {economics.pmConsultingFeeManwon.toLocaleString()}만원 기대
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-sky-200 bg-sky-50/40 p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-xs font-extrabold text-slate-800">
                        <span>지주 공동개발 수익 배분 비율</span>
                        <span className="text-sky-700">{landownerSharePercent}%</span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={45}
                        step={1}
                        value={landownerSharePercent}
                        onChange={(e) => setLandownerSharePercent(Number(e.target.value))}
                        className="w-full accent-sky-600"
                      />
                      <div className="text-[11px] font-bold text-sky-900">
                        단독 매각({economics.soloSaleValueEok}억) 대비 공동개발 시{' '}
                        {economics.jointDevExpectedReturnEok}억 (+{economics.jointDevUpsideEok}억 기대)
                      </div>
                    </div>
                  )}

                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-3.5 flex flex-col justify-center space-y-1">
                    <div className="text-xs font-extrabold text-emerald-900">개발사 공개용 예상 수익 요약</div>
                    <div className="text-xs text-slate-700">
                      추정 개발이익 <strong>{economics.grossDevProfitEok}억대</strong> · 연평균 수익률{' '}
                      <strong className="text-emerald-700">{economics.estimatedIrrPercent}%</strong>
                    </div>
                  </div>
                </div>

                {/* 제안서 미리보기 접이식 */}
                <details className="rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5">
                  <summary className="cursor-pointer text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                    <FileText className="h-4 w-4 text-indigo-600" />
                    <span>자동 생성된 지주용 · 시행사용 제안서 미리보기 / 복사</span>
                  </summary>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
                    <div className="rounded-xl bg-white p-3 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold">지주 설득용 요약서</span>
                        <button
                          type="button"
                          onClick={() => handleCopyText(landownerProposalText, '지주 설득용 요약서')}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-bold"
                        >
                          <Copy className="h-3 w-3" /> 복사
                        </button>
                      </div>
                      <pre className="whitespace-pre-wrap text-[11px] text-slate-700 font-sans">
                        {landownerProposalText}
                      </pre>
                    </div>
                    <div className="rounded-xl bg-white p-3 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold">개발사 제안용 카드</span>
                        <button
                          type="button"
                          onClick={() => handleCopyText(developerProposalText, '개발사 제안용 카드')}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-bold"
                        >
                          <Copy className="h-3 w-3" /> 복사
                        </button>
                      </div>
                      <pre className="whitespace-pre-wrap text-[11px] text-slate-700 font-sans">
                        {developerProposalText}
                      </pre>
                    </div>
                  </div>
                </details>

                {/* 법규 · 용도지역 사전 검증 결과 */}
                <div
                  className={`rounded-2xl border-2 p-4 space-y-2.5 ${
                    regulatoryCheck.status === 'blocked'
                      ? 'border-rose-300 bg-rose-50/70'
                      : regulatoryCheck.status === 'conditional'
                        ? 'border-amber-300 bg-amber-50/70'
                        : 'border-emerald-300 bg-emerald-50/60'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`text-xs sm:text-sm font-extrabold ${
                        regulatoryCheck.status === 'blocked'
                          ? 'text-rose-800'
                          : regulatoryCheck.status === 'conditional'
                            ? 'text-amber-900'
                            : 'text-emerald-900'
                      }`}
                    >
                      {regulatoryCheck.headline}
                    </span>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-extrabold border border-slate-200 text-slate-800">
                      {regulatoryCheck.status === 'blocked'
                        ? '등록 불가'
                        : `반영 점수: ${effectiveScore}점${
                            regulatoryCheck.scorePenalty < 0 ? ` (규제 감점 ${regulatoryCheck.scorePenalty}점)` : ''
                          }`}
                    </span>
                  </div>

                  <ul className="space-y-1 text-[11px] text-slate-700 list-disc pl-4">
                    {regulatoryCheck.details.map((detail, idx) => (
                      <li key={idx}>{detail}</li>
                    ))}
                  </ul>

                  {regulatoryCheck.status !== 'blocked' && (
                    <div className="pt-1 space-y-2 border-t border-slate-200/70">
                      <label className="flex items-center gap-2 text-[11px] font-bold text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={claimOverride}
                          onChange={(e) => setClaimOverride(e.target.checked)}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-amber-500"
                        />
                        <span>
                          지구단위계획·종상향 등 인허가 추진 중인 조건부 부지입니다 (개발사 카드에 사유 명기 + 감점 반영)
                        </span>
                      </label>

                      {(regulatoryCheck.status === 'conditional' || claimOverride) && (
                        <input
                          type="text"
                          placeholder="지구단위계획·종상향 추진 사유를 적어주세요 (10자 이상)"
                          value={overrideReason}
                          onChange={(e) => setOverrideReason(e.target.value)}
                          className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-amber-600 focus:outline-none"
                        />
                      )}
                    </div>
                  )}
                </div>

                {/* 에러 메시지는 반드시 제출 버튼 바로 위에 표시 */}
                {formError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-extrabold text-rose-700 flex items-center gap-2"
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={isEncrypting || regulatoryCheck.status === 'blocked'}
                    onClick={handlePublishToBoard}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 hover:bg-indigo-700 px-6 py-3.5 text-sm font-extrabold text-white shadow-sm disabled:opacity-40 disabled:cursor-not-allowed transition"
                  >
                    <Lock className="h-4 w-4" />
                    <span>
                      {regulatoryCheck.status === 'blocked'
                        ? '절대 건축 불가 구역 · 올릴 수 없음'
                        : isEncrypting
                          ? '안전 잠금 저장 중...'
                          : '안전 잠금 후 개발사 보드에 올리기'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ===================================================================== */}
          {/* TAB 2: 개발할 부지 찾기 (쉬운 용어 + 비밀번호 모순 해결 + 다음 행동)  */}
          {/* ===================================================================== */}
          {mainTab === 'seek' && (
            <div className="space-y-4">
              {/* 개발사 전용 크레딧 지갑 바 */}
              <div className="rounded-3xl border border-slate-800 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 p-4 text-white shadow-md space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 border border-amber-400/40 px-2.5 py-0.5 text-[10px] font-extrabold text-indigo-300">
                      <Coins className="h-3 w-3" />
                      부지 1건 상세 열람 {DEAL_UNLOCK_COST_CREDITS} 크레딧 (구독제 부담 없는 초기 종량제)
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-xs font-bold text-slate-300">내 보유 크레딧</span>
                      <span className="text-2xl font-extrabold text-indigo-400 tabular-nums">
                        {creditBalance.toLocaleString()}
                      </span>
                      <span className="text-xs font-bold text-slate-400">
                        크레딧 ({(creditBalance * 10000).toLocaleString()}원 상당 · 환불 가능)
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsCreditModalOpen('charge')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-indigo-500 transition"
                    >
                      <Wallet className="h-3.5 w-3.5" />
                      <span>크레딧 충전</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRefundAmountInput(creditBalance);
                        setIsCreditModalOpen('refund');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-extrabold text-slate-200 hover:bg-slate-700 transition"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-emerald-400" />
                      <span>미사용 환불</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsCreditModalOpen('history')}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-700 px-2.5 py-2 text-[11px] font-bold text-slate-300 hover:bg-slate-800 transition"
                    >
                      내역 ({creditLedger.length})
                    </button>
                  </div>
                </div>

                <div className="text-[11px] text-slate-300 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-700/80 pt-2">
                  <span>✓ 미사용 크레딧 언제든 100% 환불 가능</span>
                  <span>✓ 한 번 열람한 부지는 재열람 무료</span>
                  <span>✓ 허위·중복 부지 확인 시 전액 환급</span>
                </div>
              </div>

              {creditNotice && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{creditNotice}</span>
                </div>
              )}

              {/* 개발사용 3단 필터 패널 */}
              <div className="rounded-3xl border border-indigo-200 bg-white p-4 shadow-sm space-y-3">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold text-slate-500">지역별 보기</div>
                  <div className="flex flex-wrap gap-1.5">
                    {REGION_FILTERS.map((rf) => (
                      <button
                        key={rf.id}
                        type="button"
                        onClick={() => setBoardRegionFilter(rf.id)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                          boardRegionFilter === rf.id
                            ? 'bg-slate-900 text-white shadow-sm'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {rf.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold text-slate-500">테마별 보기</div>
                  <div className="flex flex-wrap gap-1.5">
                    {THEME_FILTERS.map((tf) => (
                      <button
                        key={tf.id}
                        type="button"
                        onClick={() => setBoardThemeFilter(tf.id)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                          boardThemeFilter === tf.id
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'bg-indigo-50 text-indigo-900 border border-indigo-200 hover:bg-indigo-100'
                        }`}
                      >
                        {tf.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-extrabold text-slate-500">개발 유형별 보기</div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setBoardCategoryFilter('all')}
                      className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                        boardCategoryFilter === 'all'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      전체 유형
                    </button>
                    {(Object.keys(PARTNER_PROPERTY_PRESETS) as PartnerPropertyCategory[]).map((catKey) => (
                      <button
                        key={catKey}
                        type="button"
                        onClick={() => setBoardCategoryFilter(catKey)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                          boardCategoryFilter === catKey
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {PARTNER_PROPERTY_PRESETS[catKey].label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {filteredBoardDeals.length === 0 ? (
                <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-xs sm:text-sm text-slate-500">
                  선택한 조건에 맞는 부지가 없습니다. 필터를 바꿔보세요.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {filteredBoardDeals.map((deal) => {
                    const isUnlocked = unlockedDealIds.includes(deal.id);
                    const escrowData = escrowPreviewMap[deal.id];
                    const displayAddress = isUnlocked
                      ? escrowData?.exactAddress || deal.exactAddress
                      : deal.maskedRegionLabel;
                    const displayParcels = isUnlocked
                      ? escrowData?.parcels || deal.parcels
                      : [];
                    const scaleText = isUnlocked
                      ? `연접 ${deal.parcelCount}필지 · 총 ${deal.totalAreaSqm.toLocaleString()}㎡`
                      : deal.approxScaleLabel || deal.maskedParcelSummary;

                    return (
                      <div
                        key={deal.id}
                        className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3 flex flex-col justify-between"
                      >
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-800 whitespace-nowrap">
                                {getRoleBadgeText(deal.role)}
                              </span>
                              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-800 whitespace-nowrap">
                                {deal.landInsightScore}점 · {deal.landInsightGrade}
                              </span>
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap ${
                                  deal.authorIsVerified || deal.isSample
                                    ? 'bg-sky-50 text-sky-800 border-sky-200'
                                    : 'bg-slate-100 text-slate-600 border-slate-200'
                                }`}
                              >
                                {deal.authorVerificationBadge ||
                                  (deal.role === 'landowner' ? '✓ 인증 대지주' : '✓ 인증 공인중개사')}
                              </span>
                            </div>
                            <span className="text-[11px] font-bold text-slate-400 truncate max-w-[160px]">
                              {deal.authorAlias}
                            </span>
                          </div>

                          <div>
                            <h4 className="text-sm sm:text-base font-extrabold text-slate-900">
                              {displayAddress}
                            </h4>
                            <p className="mt-0.5 text-xs font-semibold text-slate-600">
                              {scaleText} · 추천: {deal.targetUse}
                            </p>
                          </div>

                          <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 p-2.5 text-center">
                            <div>
                              <div className="text-[10px] font-bold text-slate-400">지주 동의율</div>
                              <div className="text-sm font-extrabold text-indigo-700">{deal.consentRatePercent}%대</div>
                            </div>
                            <div>
                              <div className="text-[10px] font-bold text-slate-400">예상 개발이익</div>
                              <div className="text-sm font-extrabold text-slate-900">{deal.estimatedDevProfitEok}억대</div>
                            </div>
                            <div>
                              <div className="text-[10px] font-bold text-slate-400">연평균 수익률</div>
                              <div className="text-sm font-extrabold text-emerald-700">{deal.estimatedIrrPercent}%</div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500 font-semibold">
                            <span>
                              성공보수 {deal.pmFeeRatePercent}% · 지주 배분 {deal.landownerSharePercent}%
                            </span>
                            <span className="text-amber-800 font-extrabold">
                              {deal.safeTrade?.stage === 'escrow_locked'
                                ? '🔒 의향서 접수 · 협의 진행중'
                                : `🛡️ ${deal.safeTrade?.exclusivityDays || 60}일 보호`}
                            </span>
                          </div>

                          {deal.regulatoryCheck?.status === 'conditional' && (
                            <div className="rounded-2xl border border-amber-300 bg-amber-50/80 px-3 py-2 text-[11px] text-amber-950 space-y-0.5">
                              <div className="font-extrabold text-amber-900">
                                ⚠️ 조건부 규제 주의 ({deal.regulatoryCheck.scorePenalty}점 감점 반영)
                              </div>
                              <div>{deal.regulatoryCheck.details[0]}</div>
                              {deal.regulatoryCheck.overrideReason && (
                                <div className="font-bold text-slate-800">
                                  제안자 돌파 사유: &ldquo;{deal.regulatoryCheck.overrideReason}&rdquo;
                                </div>
                              )}
                            </div>
                          )}

                          {isUnlocked && (
                            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-extrabold text-emerald-800">
                                <span className="inline-flex items-center gap-1.5">
                                  <Unlock className="h-3.5 w-3.5" />
                                  비밀유지 약정 완료 · 상세 지번 공개됨
                                </span>
                                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] border border-emerald-200 text-emerald-700">
                                  안심 중계 #{deal.safeTrade?.safeChannelCode || 'LD-SAFE'}
                                </span>
                              </div>

                              <div className="space-y-1">
                                {displayParcels.map((p) => (
                                  <div
                                    key={p.id}
                                    className="flex items-center justify-between text-[11px] bg-white rounded-lg px-2.5 py-1.5 border border-emerald-100"
                                  >
                                    <span className="font-bold text-slate-800">
                                      {p.jibun} ({p.areaSqm}㎡)
                                    </span>
                                    <span
                                      className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${getStageBadgeClass(
                                        p.stage
                                      )}`}
                                    >
                                      {p.stage}
                                    </span>
                                  </div>
                                ))}
                              </div>

                              {/* 직거래 방지 & 다음 행동 안내 */}
                              <div className="rounded-xl bg-white px-3 py-2.5 border border-amber-200 text-[11px] text-slate-700 space-y-2">
                                <div className="font-extrabold text-amber-900">
                                  🛡️ 개인 연락처는 안심 중계 채널(#{deal.safeTrade?.safeChannelCode || 'LD-SAFE'})로 보호됩니다
                                </div>

                                {deal.safeTrade?.stage === 'escrow_locked' ? (
                                  <div className="space-y-2">
                                    <div className="text-emerald-800 font-bold">
                                      ✓ 매수·공동개발 의향서 접수 완료 ({deal.safeTrade.lockedByDeveloper})
                                    </div>
                                    {meetingSentMap[deal.id] ? (
                                      <div className="rounded-lg bg-emerald-50 px-2.5 py-2 text-emerald-800 font-bold">
                                        ✓ 미팅 요청 전달 완료: &ldquo;{meetingRequestMap[deal.id]}&rdquo; — 24시간 내 안심 중계 매니저가 연락드립니다.
                                      </div>
                                    ) : (
                                      <div className="flex gap-1.5">
                                        <input
                                          type="text"
                                          placeholder="미팅 희망 일시 입력 (예: 이번 주 목 오후 2시)"
                                          value={meetingRequestMap[deal.id] || ''}
                                          onChange={(e) =>
                                            setMeetingRequestMap((prev) => ({
                                              ...prev,
                                              [deal.id]: e.target.value,
                                            }))
                                          }
                                          className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold"
                                        />
                                        <button
                                          type="button"
                                          disabled={!meetingRequestMap[deal.id]?.trim()}
                                          onClick={() => {
                                            if (!meetingRequestMap[deal.id]?.trim()) return;
                                            setMeetingSentMap((prev) => ({ ...prev, [deal.id]: true }));
                                          }}
                                          className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[10px] font-extrabold text-white hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed transition"
                                        >
                                          <CalendarClock className="h-3 w-3" />
                                          미팅 요청
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <div className="space-y-1.5">
                                    <p className="text-[10px] text-slate-500">
                                      마음에 드신다면 아래 버튼을 눌러 미팅을 신청하세요. (별도 예치금이 즉시 결제되지 않습니다)
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => handleLockEscrowDeal(deal)}
                                      className="w-full rounded-lg bg-slate-900 px-3 py-2 text-[11px] font-extrabold text-white hover:bg-slate-800 transition"
                                    >
                                      매수·공동개발 의향서 보내기 (미팅 신청)
                                    </button>
                                  </div>
                                )}

                                {onAnalyzeDealRegion && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onAnalyzeDealRegion(
                                        deal.region,
                                        escrowData?.exactAddress || deal.exactAddress
                                      )
                                    }
                                    className="w-full inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-[11px] font-extrabold text-emerald-800 hover:bg-emerald-100 transition"
                                  >
                                    <Compass className="h-3.5 w-3.5" />
                                    <span>이 지번으로 3D·사업성 바로 분석하기 →</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {!isUnlocked && (
                          <button
                            type="button"
                            onClick={() => {
                              setNcndaTargetDeal(deal);
                              setNcndaAgreed(false);
                              setDecryptError(null);
                            }}
                            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 py-2.5 text-xs font-extrabold text-indigo-900 hover:bg-indigo-100 transition"
                          >
                            <Lock className="h-3.5 w-3.5" />
                            <span>
                              비밀유지 약정 후 상세 지번 보기 ({DEAL_UNLOCK_COST_CREDITS} 크레딧)
                            </span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* 비밀유지 약정 (개발사 서명 + 크레딧 차감으로 즉시 열람) 모달 */}
      {ncndaTargetDeal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[1500] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-amber-200 bg-white p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-amber-800">
              <ShieldCheck className="h-5 w-5 text-indigo-600" />
              <h3 className="text-base font-extrabold">비밀유지 약정 · 상세 지번 열람</h3>
            </div>

            <div className="rounded-2xl bg-amber-50/70 p-3.5 text-xs text-slate-700 space-y-2 leading-relaxed">
              <p>
                <strong>대상 부지:</strong> {ncndaTargetDeal.maskedRegionLabel} (
                {ncndaTargetDeal.approxScaleLabel || ncndaTargetDeal.maskedParcelSummary})
              </p>
              <p>1. 열람한 상세 지번 정보를 외부에 무단 유출하지 않습니다.</p>
              <p>
                2. 제안자({ncndaTargetDeal.authorAlias})를 빼고 지주와 뒤로 직접 계약하지 않으며, 성사 시 약정된 보수 조건을 존중합니다.
              </p>
              <p>
                3. 실제 미팅 및 연락은 플랫폼 안심 중계 채널(#{ncndaTargetDeal.safeTrade?.safeChannelCode || 'LD-SAFE'})을 통해 안전하게 진행합니다.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-extrabold text-slate-800">
                ✍️ 회사명 또는 담당자 성명 (필수)
              </label>
              <input
                type="text"
                placeholder="예: (주)드림개발 / 홍길동 팀장"
                value={developerSignatureInput}
                onChange={(e) => setDeveloperSignatureInput(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {decryptError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                {decryptError}
              </div>
            )}

            <label className="flex items-start gap-2 text-xs font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={ncndaAgreed}
                onChange={(e) => setNcndaAgreed(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-amber-500"
              />
              <span>위 비밀유지 및 안심 중계 원칙에 동의합니다.</span>
            </label>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setNcndaTargetDeal(null)}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-xs font-extrabold text-slate-600 hover:bg-slate-50"
              >
                취소
              </button>
              <button
                type="button"
                disabled={!ncndaAgreed}
                onClick={handleConfirmNcndaAndDecrypt}
                className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-xs font-extrabold text-white hover:bg-indigo-700 disabled:opacity-40 transition"
              >
                {DEAL_UNLOCK_COST_CREDITS}크레딧 차감 · 지번 보기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 크레딧 충전 / 미사용 환불 / 이용내역 모달 */}
      {isCreditModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[1550] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xl space-y-4">
            {isCreditModalOpen === 'charge' && (
              <>
                <div className="flex items-center gap-2 text-slate-900">
                  <Wallet className="h-5 w-5 text-amber-500" />
                  <h3 className="text-base font-extrabold">기업회원 크레딧 충전 (환불 가능)</h3>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  월 고정 구독료 없이 부지 상세 지번을 열어볼 때만{' '}
                  <strong>{DEAL_UNLOCK_COST_CREDITS}크레딧</strong>씩 차감됩니다. 남은 크레딧은 언제든 100% 환불해 드립니다.
                </p>
                <div className="space-y-2">
                  {[
                    { amount: 10, price: '10만원', desc: '부지 1건 열람 체험용' },
                    { amount: 50, price: '45만원 (10% 할인)', desc: '부지 5건 열람 실무형' },
                    { amount: 100, price: '85만원 (15% 할인)', desc: '시행사 다건 검토용' },
                  ].map((pkg) => (
                    <button
                      key={pkg.amount}
                      type="button"
                      onClick={() => handleChargeCredits(pkg.amount, pkg.price)}
                      className="w-full rounded-2xl border-2 border-slate-200 hover:border-amber-500 p-3.5 text-left flex items-center justify-between transition"
                    >
                      <div>
                        <div className="text-sm font-extrabold text-slate-900">
                          +{pkg.amount} 크레딧
                        </div>
                        <div className="text-[11px] text-slate-500">{pkg.desc}</div>
                      </div>
                      <span className="rounded-xl bg-amber-100 px-3 py-1.5 text-xs font-extrabold text-amber-900">
                        {pkg.price}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}

            {isCreditModalOpen === 'refund' && (
              <>
                <div className="flex items-center gap-2 text-slate-900">
                  <RotateCcw className="h-5 w-5 text-emerald-600" />
                  <h3 className="text-base font-extrabold">미사용 크레딧 100% 환불 신청</h3>
                </div>
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-950 space-y-1">
                  <div>
                    환불 가능한 잔여 크레딧: <strong>{creditBalance} 크레딧</strong> (
                    {(creditBalance * 10000).toLocaleString()}원 상당)
                  </div>
                  <p className="text-[11px] text-emerald-800">
                    쓰지 않은 크레딧은 위약금 없이 전액 환불됩니다.
                  </p>
                </div>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700">환불 요청 크레딧 수량</span>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, creditBalance)}
                    value={refundAmountInput}
                    onChange={(e) => setRefundAmountInput(Number(e.target.value) || 0)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-extrabold text-slate-900"
                  />
                </label>
                <button
                  type="button"
                  disabled={creditBalance <= 0 || refundAmountInput <= 0}
                  onClick={handleRefundCredits}
                  className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-40 transition"
                >
                  환불 접수하기
                </button>
              </>
            )}

            {isCreditModalOpen === 'history' && (
              <>
                <div className="flex items-center gap-2 text-slate-900">
                  <Coins className="h-5 w-5 text-amber-500" />
                  <h3 className="text-base font-extrabold">크레딧 충전 · 차감 · 환불 내역</h3>
                </div>
                <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                  {creditLedger.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 truncate">{item.description}</div>
                        <div className="text-[10px] text-slate-400">
                          {new Date(item.createdAt).toLocaleString('ko-KR')}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 font-extrabold ${
                          item.type === 'charge'
                            ? 'text-emerald-700'
                            : item.type === 'refund'
                              ? 'text-sky-700'
                              : 'text-rose-600'
                        }`}
                      >
                        {item.type === 'charge' ? `+${item.amount}` : `-${item.amount}`}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}

            <button
              type="button"
              onClick={() => setIsCreditModalOpen(null)}
              className="w-full rounded-xl border border-slate-200 py-2.5 text-xs font-extrabold text-slate-600 hover:bg-slate-50"
            >
              닫기
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
