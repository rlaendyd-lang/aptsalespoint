'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Coins,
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
  Trash2,
  Unlock,
  Wallet,
} from 'lucide-react';
import type { RegionAnalysisResult } from '@/types/analysis';
import {
  type MemberAccount,
  getMemberBadgeInfo,
  loadMemberAccount,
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
}

type PartnerMainTab = 'propose' | 'seek';

const STORAGE_KEY_DEALS = 'land_insight_partner_deals_v2';
const STORAGE_KEY_UNLOCKED = 'land_insight_partner_unlocked_v2';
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
  { id: 'high_consent', label: '동의율 75%+ 즉시착수' },
  { id: 'joint_dev', label: '지주공동사업' },
  { id: 'high_irr', label: '고수익 (IRR 15%+)' },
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
  if (role === 'agent_pm') return '중개·PM 부지발굴';
  return '시행사 딜';
}

/**
 * 토지작업 · 공동개발 전용 워크스페이스
 * - [땅 있음 · 부지 제안하기]: AES-256-GCM 클라이언트 암호화 금고 + 자료 첨부 + 개략 블라인드 등록
 * - [개발할 부지 찾기]: 지역별 · 테마별 · 유형별 꼼꼼한 탐색 및 NCNDA + 복호화 열람
 */
export default function PartnerWorkspace({
  currentData,
  onOpenModeSelector,
  onGoToManagement,
}: PartnerWorkspaceProps) {
  const [memberAccount, setMemberAccount] = useState<MemberAccount | null>(null);
  const [memberLoaded, setMemberLoaded] = useState<boolean>(false);
  const [mainTab, setMainTab] = useState<PartnerMainTab>('propose');

  // 제안자 세부 구분
  const [proposerRole, setProposerRole] = useState<'landowner' | 'agent_pm'>('agent_pm');
  const [propertyCategory, setPropertyCategory] = useState<PartnerPropertyCategory>('apt');

  // 부지 제안 입력 상태
  const [regionName, setRegionName] = useState<string>('서울특별시 서초구 양재동');
  const [exactAddress, setExactAddress] = useState<string>('서울특별시 서초구 양재동 241-3 외 2필지');
  const [authorAlias, setAuthorAlias] = useState<string>('현장 부지발굴 파트너');
  const [targetUse, setTargetUse] = useState<string>(PARTNER_PROPERTY_PRESETS.apt.targetUse);
  const [targetFarPercent, setTargetFarPercent] = useState<number>(
    PARTNER_PROPERTY_PRESETS.apt.defaultFarPercent
  );
  const [presalePrice84, setPresalePrice84] = useState<number>(
    PARTNER_PROPERTY_PRESETS.apt.defaultPresaleOrValuePerPyeongManwon * 34
  );
  const [landInsightScore, setLandInsightScore] = useState<number>(84);
  const [landInsightGrade, setLandInsightGrade] = useState<string>('A등급 (우수)');
  const [pmFeeRatePercent, setPmFeeRatePercent] = useState<number>(5);
  const [landownerSharePercent, setLandownerSharePercent] = useState<number>(25);

  // 비공개 암호화 금고 전용 입력 (본인 외 비공개)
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
      jibun: '대표 필지 1',
      areaSqm: 720,
      landUse: '제3종일반주거지역',
      stage: '약정확보',
      pricePerPyeongManwon: 5200,
      isContiguous: true,
    },
    {
      id: 'init-2',
      jibun: '연접 필지 2',
      areaSqm: 610,
      landUse: '제3종일반주거지역',
      stage: '매도의향',
      pricePerPyeongManwon: 4900,
      isContiguous: true,
    },
    {
      id: 'init-3',
      jibun: '연접 필지 3',
      areaSqm: 540,
      landUse: '제3종일반주거지역',
      stage: '지주접촉',
      pricePerPyeongManwon: 5000,
      isContiguous: true,
    },
  ]);

  // 개발할 부지 찾기(블라인드 딜 보드) 필터 & NCNDA/복호화 상태
  const [boardDeals, setBoardDeals] = useState<PartnerDealCard[]>(SAMPLE_BLIND_DEALS);
  const [unlockedDealIds, setUnlockedDealIds] = useState<string[]>([]);
  const [decryptedVaultMap, setDecryptedVaultMap] = useState<Record<string, PrivateVaultContent>>({});
  const [ncndaTargetDeal, setNcndaTargetDeal] = useState<PartnerDealCard | null>(null);
  const [ncndaAgreed, setNcndaAgreed] = useState<boolean>(false);
  const [decryptInputKey, setDecryptInputKey] = useState<string>('');
  const [developerSignatureInput, setDeveloperSignatureInput] = useState<string>('');
  const [decryptError, setDecryptError] = useState<string | null>(null);

  // 개발사용 3단 필터: 지역별 · 테마별 · 유형별
  const [boardRegionFilter, setBoardRegionFilter] = useState<'all' | DealRegionGroup>('all');
  const [boardThemeFilter, setBoardThemeFilter] = useState<'all' | DealThemeTag>('all');
  const [boardCategoryFilter, setBoardCategoryFilter] = useState<'all' | PartnerPropertyCategory>('all');

  // 개발사 크레딧 지갑 & 환불 상태 (초기 웰컴 체험 20크레딧)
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

  // 로컬 스토리지 복원
  useEffect(() => {
    const loadedMember = loadMemberAccount();
    setMemberAccount(loadedMember);
    setMemberLoaded(true);
    if (loadedMember) {
      setAuthorAlias(loadedMember.nameOrCompany);
      setDeveloperSignatureInput(loadedMember.nameOrCompany);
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
        landInsightScore,
        buildCostPerPyeongManwon: currentPreset.buildCostPerPyeongManwon,
      }),
    [
      metrics,
      targetFarPercent,
      presalePrice84,
      pmFeeRatePercent,
      landownerSharePercent,
      landInsightScore,
      currentPreset.buildCostPerPyeongManwon,
    ]
  );

  const landownerProposalText = useMemo(
    () =>
      buildLandownerProposalText(
        {
          region: regionName,
          targetUse,
          totalAreaSqm: metrics.totalAreaSqm,
          parcelCount: metrics.parcelCount,
          landInsightScore,
          landownerSharePercent,
        },
        metrics,
        economics
      ),
    [regionName, targetUse, metrics, landInsightScore, landownerSharePercent, economics]
  );

  const developerProposalText = useMemo(
    () =>
      buildDeveloperProposalText(
        {
          maskedRegionLabel: `${regionName} 일대`,
          targetUse,
          targetFarPercent,
          landInsightScore,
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
      landInsightScore,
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
        jibun: `연접 필지 ${prev.length + 1}`,
        areaSqm: 500,
        landUse: prev[0]?.landUse || '제2종일반주거지역',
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
      setFormError(`등록 차단: ${regulatoryCheck.details[0] || '법령상 절대 개발 불가 구역입니다.'}`);
      return;
    }
    if (regulatoryCheck.status === 'conditional' && overrideReason.trim().length < 10) {
      setFormError(
        '조건부 규제 구역 또는 인허가 돌파 주장 부지는 구체적인 돌파 근거(지구단위계획·종상향·전용허가 등)를 10자 이상 입력해야 등록할 수 있습니다.'
      );
      return;
    }
    if (!sellerExclusivityAgreed) {
      setFormError('파는 쪽 독점 보호 및 일방 철회 금지 확약에 동의해 주셔야 안전거래 보드에 등록할 수 있습니다.');
      return;
    }
    if (vaultPassphrase.trim().length < 4) {
      setFormError('보안 금고 비밀번호(4자리 이상)를 입력해 주세요. 본인 외에는 아무도 열람할 수 없도록 암호화됩니다.');
      return;
    }

    setIsEncrypting(true);
    try {
      // 민감 정보는 AES-GCM-256으로 클라이언트 내에서 즉시 암호화
      const vaultPayload: PrivateVaultContent = {
        exactAddress,
        parcels,
        privateOwnerNote: privateOwnerNote.trim(),
        contactHint: contactHint.trim(),
        attachments,
      };
      const encryptedVault = await encryptSensitiveDealVault(vaultPayload, vaultPassphrase.trim());

      // 개발사 보드에는 대략적인 정보만 마스킹하여 노출 (상세 지번·메모·첨부는 암호화 금고에만 보관)
      const shortRegion = regionName.split(' ').slice(0, 2).join(' ') || regionName;
      const autoThemes: DealThemeTag[] = [];
      if (metrics.committedAreaPercent >= 75) autoThemes.push('high_consent');
      if (proposerRole === 'landowner') autoThemes.push('joint_dev');
      if (economics.estimatedIrrPercent >= 15) autoThemes.push('high_irr');
      autoThemes.push('station_core');

      const newDeal: PartnerDealCard = {
        id: `deal-user-${Date.now()}`,
        region: shortRegion,
        maskedRegionLabel: `${shortRegion} 일대 (개략 위치만 공개 · 상세 지번 암호화 잠금)`,
        maskedParcelSummary: buildApproxScaleLabel(metrics.totalAreaSqm, metrics.parcelCount),
        approxScaleLabel: buildApproxScaleLabel(metrics.totalAreaSqm, metrics.parcelCount),
        exactAddress: '[AES-256-GCM 암호화 보호됨]',
        totalAreaSqm: Math.round(metrics.totalAreaSqm / 100) * 100,
        parcelCount: metrics.parcelCount,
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
        parcels: [],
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
        '암호화 금고에 안전하게 저장되었고, 개발사 보드에는 대략적인 개요만 공개되었습니다!'
      );
      setTimeout(() => setPublishedNotice(null), 5000);
      setVaultPassphrase('');
      setMainTab('seek');
    } catch {
      setFormError('암호화 처리 중 오류가 발생했습니다. 브라우저 보안 컨텍스트를 확인해 주세요.');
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
      `[${deal.region}] LOI 의향서 · 안전거래 에스크로 잠금이 체결되었습니다! 이제 파는 쪽도 독점 기간 동안 일방 철회가 불가능합니다.`
    );
    setTimeout(() => setCreditNotice(null), 5000);
  };

  const handleConfirmNcndaAndDecrypt = async () => {
    if (!ncndaTargetDeal || !ncndaAgreed) return;
    setDecryptError(null);

    if (!developerSignatureInput.trim()) {
      setDecryptError('우회 직거래 방지 및 법적 효력을 위해 시행사(법인명) 또는 담당자 성명을 서명란에 입력해 주세요.');
      return;
    }

    const alreadyUnlocked = unlockedDealIds.includes(ncndaTargetDeal.id);
    if (!alreadyUnlocked && creditBalance < DEAL_UNLOCK_COST_CREDITS) {
      setDecryptError(
        `열람 크레딧이 부족합니다 (필요: ${DEAL_UNLOCK_COST_CREDITS} 크레딧 / 보유: ${creditBalance} 크레딧). 상단 지갑에서 충전해 주세요.`
      );
      return;
    }

    if (ncndaTargetDeal.encryptedVault) {
      if (!decryptInputKey.trim()) {
        setDecryptError('이 딜은 AES-256-GCM으로 암호화되어 있습니다. 제안자가 공유한 열람 비밀번호를 입력해 주세요.');
        return;
      }
      try {
        const plain = await decryptSensitiveDealVault<PrivateVaultContent>(
          ncndaTargetDeal.encryptedVault,
          decryptInputKey.trim()
        );
        setDecryptedVaultMap((prev) => ({ ...prev, [ncndaTargetDeal.id]: plain }));
      } catch {
        setDecryptError('열람 비밀번호가 일치하지 않습니다. 본인 또는 승인된 파트너의 비밀번호를 확인해 주세요.');
        return;
      }
    }

    if (!alreadyUnlocked) {
      applyCreditUpdate(creditBalance - DEAL_UNLOCK_COST_CREDITS, {
        type: 'deduct',
        amount: DEAL_UNLOCK_COST_CREDITS,
        description: `부지 상세 열람 (${ncndaTargetDeal.region} · -${DEAL_UNLOCK_COST_CREDITS} 크레딧)`,
      });
    }

    // 시행사 전자서명 기록 + 안전거래 단계 업데이트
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
    setDecryptInputKey('');
    setDeveloperSignatureInput('');
  };

  const filteredBoardDeals = useMemo(() => {
    return boardDeals.filter((d) => {
      if (boardRegionFilter !== 'all' && d.regionGroup !== boardRegionFilter) return false;
      if (boardCategoryFilter !== 'all' && d.propertyCategory !== boardCategoryFilter) return false;
      if (boardThemeFilter !== 'all' && !(d.themes || []).includes(boardThemeFilter)) return false;
      return true;
    });
  }, [boardDeals, boardRegionFilter, boardCategoryFilter, boardThemeFilter]);

  return (
    <section className="space-y-4">
      {/* 1줄 전용 헤더 */}
      <div className="rounded-2xl border border-amber-200/90 bg-white px-3.5 py-2.5 shadow-sm flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl ring-1 ring-amber-300 shadow-sm">
            <img
              src="/assets/brand-logo.jpg"
              alt="랜드 인사이트 로고"
              className="h-full w-full object-cover scale-[1.08] hue-rotate-[-78deg] saturate-[1.35] brightness-[1.04]"
            />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
              랜드 인사이트 · 공동개발 제안
            </h1>
            <p className="text-[10px] sm:text-[11px] font-bold text-amber-700 truncate">
              암호화 부지 등록(본인 외 열람 불가) ↔ 개발사 지역·테마별 탐색
            </p>
          </div>
        </div>

        {memberAccount && (
          <span
            className={`hidden sm:inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-extrabold shrink-0 ${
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
            className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-extrabold text-amber-800 hover:bg-amber-100 active:scale-95 transition"
          >
            <Handshake className="h-3.5 w-3.5 shrink-0" />
            <span>모드 전환</span>
          </button>
        )}
      </div>

      {memberLoaded && !memberAccount ? (
        <div className="rounded-3xl border-2 border-amber-200 bg-white p-6 sm:p-8 shadow-sm text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <Lock className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
              회원 가입 후 이용 가능한 안전거래 공간입니다
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
              「토지작업 · 공동개발」은 <strong>개인용</strong> 또는 <strong>기업용</strong>의{' '}
              <strong>관리 탭(찜한동네·관심지역)</strong>에서 회원 가입을 완료한 분만 이용하실 수 있습니다.
              <br />
              가입만 해도 <strong>비인증 회원</strong>으로 이용 가능하며, 공인중개사·개발사·대지주 인증을 마치면 공식 인증 배지가 부여됩니다.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            {onGoToManagement && (
              <>
                <button
                  type="button"
                  onClick={() => onGoToManagement('personal')}
                  className="w-full sm:w-auto rounded-xl bg-sky-600 px-5 py-2.5 text-xs sm:text-sm font-extrabold text-white hover:bg-sky-700 transition"
                >
                  개인용 · 관리 탭에서 가입하기 →
                </button>
                <button
                  type="button"
                  onClick={() => onGoToManagement('pro')}
                  className="w-full sm:w-auto rounded-xl bg-emerald-600 px-5 py-2.5 text-xs sm:text-sm font-extrabold text-white hover:bg-emerald-700 transition"
                >
                  기업용 · 관리 탭에서 가입하기 →
                </button>
              </>
            )}
          </div>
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
              ? 'border-amber-500 bg-gradient-to-br from-amber-50 to-white shadow-md ring-2 ring-amber-200/50'
              : 'border-slate-200 bg-white hover:border-amber-300'
          }`}
        >
          <div className="flex items-center gap-2">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                mainTab === 'propose' ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-500'
              }`}
            >
              <Handshake className="h-4 w-4" />
            </span>
            <div>
              <div className="text-xs sm:text-base font-extrabold text-slate-900">
                땅 있음 · 부지 제안하기
              </div>
              <div className="text-[10px] sm:text-xs font-semibold text-slate-500">
                대지주 · 공인중개사 · 토지작업자
              </div>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setMainTab('seek')}
          className={`rounded-2xl border-2 p-3.5 sm:p-4 text-left transition-all ${
            mainTab === 'seek'
              ? 'border-amber-500 bg-gradient-to-br from-amber-50 to-white shadow-md ring-2 ring-amber-200/50'
              : 'border-slate-200 bg-white hover:border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                  mainTab === 'seek' ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                <Building2 className="h-4 w-4" />
              </span>
              <div>
                <div className="text-xs sm:text-base font-extrabold text-slate-900">
                  개발할 부지 찾기
                </div>
                <div className="text-[10px] sm:text-xs font-semibold text-slate-500">
                  시행사 · 시공사 · 투자사
                </div>
              </div>
            </div>
            <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-extrabold text-white shrink-0">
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
          <ClipboardCheck className="h-4 w-4 shrink-0 text-amber-600" />
          <span>{copiedNotice}</span>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: 땅 있음 · 부지 제안하기 (암호화 보안 등록 포함)                 */}
      {/* ===================================================================== */}
      {mainTab === 'propose' && (
        <div className="space-y-4">
          {/* 암호화 안심 배너 */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 flex items-start gap-2.5 text-xs text-emerald-950">
            <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600 mt-0.5" />
            <div className="space-y-0.5 leading-relaxed">
              <div className="font-extrabold text-emerald-900">
                🔒 종단간 암호화(AES-256-GCM) · 본인 외 열람 불가 안심 보호
              </div>
              <p className="text-[11px] text-emerald-800">
                올리시는 상세 지번, 지주 메모, 연락처 및 첨부 자료는 기기 내에서 즉시 암호화되어{' '}
                <strong>본인이 설정한 비밀번호 없이는 서버·운영자·다른 사용자 누구도 볼 수 없습니다.</strong>{' '}
                개발사 보드에는 권역·규모대 같은 대략적 개요만 공개됩니다.
              </p>
            </div>
          </div>

          {/* STEP 1 & 2: 내 입장 & 개발 유형 */}
          <div className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-extrabold text-amber-700">1단계 · 내 상황 선택</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setProposerRole('landowner')}
                  className={`rounded-2xl border-2 p-3 text-left transition ${
                    proposerRole === 'landowner'
                      ? 'border-amber-500 bg-amber-50/50'
                      : 'border-slate-200 hover:border-amber-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                    <Home className="h-4 w-4 text-amber-600" />
                    <span>내 땅이 있음 (대지주 · 지주공동)</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    단독 매각 vs 합필 공동개발 수익을 비교하고 신뢰할 시행사를 찾습니다.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setProposerRole('agent_pm')}
                  className={`rounded-2xl border-2 p-3 text-left transition ${
                    proposerRole === 'agent_pm'
                      ? 'border-amber-500 bg-amber-50/50'
                      : 'border-slate-200 hover:border-amber-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                    <Handshake className="h-4 w-4 text-amber-600" />
                    <span>땅을 모아서 제안 (공인중개사 · PM)</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    필지 동의율·자료를 보안 등록하고, 중개보수 + PM 성과보수 조건으로 제안합니다.
                  </p>
                </button>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <div className="text-xs font-extrabold text-amber-700">2단계 · 어떤 개발로 제안할까요?</div>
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
                          ? 'border-amber-500 bg-amber-50 text-amber-950 shadow-sm'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-amber-300'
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
              <div className="rounded-xl bg-amber-50/70 border border-amber-100 px-3 py-2 text-[11px] text-amber-950">
                <strong className="text-amber-800">{currentPreset.label} 핵심 포인트:</strong>{' '}
                {currentPreset.keyPitchForLandowner}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-600">개략 권역 (개발사에 시군구까지만 노출)</span>
                <input
                  type="text"
                  value={regionName}
                  onChange={(e) => setRegionName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:border-amber-500 focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-600">상세 대표 지번 (🔒 암호화 금고 보관)</span>
                <input
                  type="text"
                  value={exactAddress}
                  onChange={(e) => setExactAddress(e.target.value)}
                  className="w-full rounded-xl border border-emerald-200 bg-emerald-50/20 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-600">제안자 표기명</span>
                <input
                  type="text"
                  value={authorAlias}
                  onChange={(e) => setAuthorAlias(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-900 focus:border-amber-500 focus:outline-none"
                />
              </label>
            </div>
          </div>

          {/* STEP 3: 합필 필지 & 지주 작업 현황 */}
          <div className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-extrabold text-amber-700">3단계 · 보유·작업 필지 입력 (🔒 암호화 저장)</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  총 <strong>{metrics.totalAreaSqm.toLocaleString()}㎡</strong> (약 {metrics.totalAreaPyeong}평) · 매도의향/약정{' '}
                  <strong className="text-amber-700">{metrics.committedAreaPercent}%</strong> ·{' '}
                  <strong
                    className={
                      metrics.readinessLabel === '시행 제안 가능'
                        ? 'text-emerald-700'
                        : metrics.readinessLabel === '동의율 보완 필요'
                          ? 'text-amber-700'
                          : 'text-rose-600'
                    }
                  >
                    {metrics.readinessLabel}
                  </strong>
                </div>
              </div>
              <button
                type="button"
                onClick={handleAddParcel}
                className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-amber-600 transition"
              >
                <Plus className="h-3.5 w-3.5" />
                필지 추가
              </button>
            </div>

            {!metrics.allContiguous && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>비연접(떨어진) 필지가 포함되어 있습니다. 실제 공동개발은 모든 필지가 연접해야 합니다.</span>
              </div>
            )}

            <div className="space-y-2">
              {parcels.map((parcel) => (
                <div
                  key={parcel.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                >
                  <div className="sm:col-span-2">
                    <span className="text-[10px] font-bold text-slate-400 block">지번</span>
                    <input
                      type="text"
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
                    <span className="text-[10px] font-bold text-slate-400 block">평당가 (만원)</span>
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
                    <span className="text-[10px] font-bold text-slate-400 block">지주 진행단계</span>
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
                    <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={parcel.isContiguous}
                        onChange={(e) => handleUpdateParcel(parcel.id, 'isContiguous', e.target.checked)}
                        className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                      />
                      <span>연접</span>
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

          {/* STEP 4: 비공개 자료 첨부 + 암호화 금고 설정 */}
          <div className="rounded-3xl border border-emerald-200 bg-white p-4 sm:p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-xs font-extrabold text-emerald-800">
                4단계 · 비공개 땅 정보·자료 올리기 (본인 외 열람 불가 암호화)
              </div>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
                AES-256-GCM 암호화
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-bold text-slate-600">
                  지주 · 권리관계 비공개 메모 (외부 미공개)
                </span>
                <textarea
                  rows={3}
                  placeholder="예: 241-3 지주 매도 의사 확고(희망 평당 6,800만원), 근저당 말소 조건, 임차인 명도 가능..."
                  value={privateOwnerNote}
                  onChange={(e) => setPrivateOwnerNote(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                />
              </label>

              <div className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-bold text-slate-600">
                    제안자 연락 수단 / 미팅 메모 (NCNDA+암호 해제 후만 공개)
                  </span>
                  <input
                    type="text"
                    placeholder="예: 김OO 소장 010-XXXX-XXXX / 오후 연락 가능"
                    value={contactHint}
                    onChange={(e) => setContactHint(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:outline-none"
                  />
                </label>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-600 block">
                    보유 자료 첨부 (등기부·토지대장·지적도·감정자료)
                  </span>
                  <label className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/40 px-3 py-2.5 text-xs font-extrabold text-emerald-800 cursor-pointer hover:bg-emerald-50 transition">
                    <FileUp className="h-4 w-4" />
                    <span>파일 선택해서 암호화 금고에 담기</span>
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

            {/* 암호화 비밀번호 입력 */}
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex items-center gap-2 text-emerald-900 shrink-0">
                <KeyRound className="h-4 w-4 text-emerald-600" />
                <span className="text-xs font-extrabold">내 보안 열람 비밀번호 (필수)</span>
              </div>
              <input
                type="password"
                placeholder="4자리 이상 입력 (본인 외 복호화 불가)"
                value={vaultPassphrase}
                onChange={(e) => setVaultPassphrase(e.target.value)}
                className="flex-1 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
              />
            </div>

            {/* 파는 쪽 변심·발빼기 방지 독점 매칭 확약 */}
            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-amber-950">
                  🔒 파는 쪽 임의 철회 · 이중매각 방지 (플랫폼 독점 보호 기간)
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
                      {days}일 독점
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex items-start gap-2 text-[11px] font-bold text-slate-800 cursor-pointer leading-relaxed">
                <input
                  type="checkbox"
                  checked={sellerExclusivityAgreed}
                  onChange={(e) => setSellerExclusivityAgreed(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                />
                <span>
                  [필수 확약] 선택한 <strong>{exclusivityDays}일 독점 보호 기간</strong> 동안 타 플랫폼·타 시행사에 이중 제안하지 않으며, 시행사가 LOI(에스크로)를 걸어 협의가 시작된 후 정당한 사유 없이 일방 발빼기(철회) 시 실사 비용 배상 및 플랫폼 영구 제명에 동의합니다.
                </span>
              </label>
            </div>

            {formError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                {formError}
              </div>
            )}
          </div>

          {/* STEP 5: 기대 수익 / 성과보수 & 등록 */}
          <div className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-4">
            <div className="text-xs font-extrabold text-amber-700">5단계 · 보수 조건 확인 & 제안 등록</div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {proposerRole === 'agent_pm' ? (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs font-extrabold text-slate-800">
                    <span>PM 부지발굴 성과보수율 (개발이익 연동)</span>
                    <span className="text-amber-700">{pmFeeRatePercent}%</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={12}
                    step={0.5}
                    value={pmFeeRatePercent}
                    onChange={(e) => setPmFeeRatePercent(Number(e.target.value))}
                    className="w-full accent-amber-500"
                  />
                  <div className="text-[11px] font-bold text-amber-900">
                    법정 중개보수 {economics.statutoryBrokerageManwon.toLocaleString()}만원 + PM 성과보수{' '}
                    {economics.pmConsultingFeeManwon.toLocaleString()}만원 = 총{' '}
                    {(economics.totalPartnerCompensationManwon / 10000).toFixed(2)}억원 기대
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-sky-200 bg-sky-50/40 p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs font-extrabold text-slate-800">
                    <span>지주공동사업 수익 셰어 비율</span>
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
                <div className="text-xs font-extrabold text-emerald-900">개발사 공개용 개략 수지</div>
                <div className="text-xs text-slate-700">
                  추정 개발이익 <strong>{economics.grossDevProfitEok}억대</strong> · 예상 IRR{' '}
                  <strong className="text-emerald-700">{economics.estimatedIrrPercent}%</strong>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                    <FileText className="h-4 w-4 text-sky-600" />
                    지주 설득용 요약서
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyText(landownerProposalText, '지주 설득용 요약서')}
                    className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-[11px] font-extrabold text-slate-700 hover:bg-slate-100"
                  >
                    <Copy className="h-3 w-3" />
                    복사
                  </button>
                </div>
                <pre className="whitespace-pre-wrap text-[11px] leading-relaxed text-slate-700 font-sans">
                  {landownerProposalText}
                </pre>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                    <FileText className="h-4 w-4 text-amber-600" />
                    시행사 제안용 블라인드 딜 카드
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyText(developerProposalText, '시행사 제안용 딜 카드')}
                    className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-[11px] font-extrabold text-slate-700 hover:bg-slate-100"
                  >
                    <Copy className="h-3 w-3" />
                    복사
                  </button>
                </div>
                <pre className="whitespace-pre-wrap text-[11px] leading-relaxed text-slate-700 font-sans">
                  {developerProposalText}
                </pre>
              </div>
            </div>

            {/* 법규 · 용도지역 사전 검증 결과 (절대불가 차단 / 조건부 감점 및 경고 명기) */}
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
                  반영 점수: {effectiveScore}점
                  {regulatoryCheck.scorePenalty < 0 ? ` (규제 감점 ${regulatoryCheck.scorePenalty}점)` : ''}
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
                      className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                    />
                    <span>
                      프로그램 기본 기준 외 &ldquo;현장에서 인허가·종상향을 뚫을 수 있는&rdquo; 조건부 부지입니다 (개발사 보드에 사유 명기 + 보수 감점 반영)
                    </span>
                  </label>

                  {(regulatoryCheck.status === 'conditional' || claimOverride) && (
                    <input
                      type="text"
                      placeholder="인허가·종상향 돌파 근거를 구체적으로 입력해 주세요 (10자 이상, 개발사 카드에 그대로 명기됨)"
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 focus:border-amber-600 focus:outline-none"
                    />
                  )}
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={isEncrypting || regulatoryCheck.status === 'blocked'}
                onClick={handlePublishToBoard}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-6 py-3 text-sm font-extrabold text-white shadow-md hover:from-amber-600 hover:to-orange-600 disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                <Lock className="h-4 w-4" />
                <span>
                  {regulatoryCheck.status === 'blocked'
                    ? '절대 건축 불가 구역 · 등록 차단됨'
                    : isEncrypting
                      ? 'AES-256 암호화 중...'
                      : '암호화 저장 후 개략 딜만 보드에 올리기'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: 개발할 부지 찾기 (지역별 · 테마별 · 유형별 꼼꼼한 탐색)        */}
      {/* ===================================================================== */}
      {mainTab === 'seek' && (
        <div className="space-y-4">
          {/* 개발사 전용 크레딧 지갑 바 (초기 종량제 + 미사용 100% 환불 가능) */}
          <div className="rounded-3xl border border-slate-800 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 p-4 text-white shadow-md space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 border border-amber-400/40 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-300">
                  <Coins className="h-3 w-3" />
                  기업회원 초기 종량제 · 1건 열람 {DEAL_UNLOCK_COST_CREDITS} 크레딧 (구독 전환 전 부담 제로)
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-xs font-bold text-slate-300">내 보유 크레딧</span>
                  <span className="text-2xl font-extrabold text-amber-400 tabular-nums">
                    {creditBalance.toLocaleString()}
                  </span>
                  <span className="text-xs font-bold text-slate-400">
                    크레딧 (환불 가능 가치 {(creditBalance * 10000).toLocaleString()}원)
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsCreditModalOpen('charge')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-400 transition"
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
              <span>✓ 한 번 열람한 부지는 재열람 시 무료</span>
              <span>✓ 허위·중복 딜 확인 시 열람 크레딧 전액 환급</span>
            </div>
          </div>

          {creditNotice && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{creditNotice}</span>
            </div>
          )}

          {/* 개발사용 3단 필터 패널 (지역별 / 테마별 / 유형별) */}
          <div className="rounded-3xl border border-amber-200 bg-white p-4 shadow-sm space-y-3">
            <div className="flex items-start gap-2 text-xs text-amber-950 bg-amber-50/70 rounded-2xl px-3.5 py-2.5 border border-amber-100">
              <Lock className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
              <span>
                보드에는 <strong>권역·규모대·동의율·예상 수익성</strong> 등 개략 정보만 표시됩니다. 상세 지번과 암호화된 자료는{' '}
                <strong>NCNDA 비밀유지 확약 + 열람 승인</strong> 후 확인할 수 있습니다.
              </span>
            </div>

            {/* 1. 지역별 */}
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

            {/* 2. 테마별 */}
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
                        ? 'bg-amber-600 text-white shadow-sm'
                        : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
                    }`}
                  >
                    {tf.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 3. 유형별 */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-extrabold text-slate-500">개발 유형별 보기</div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setBoardCategoryFilter('all')}
                  className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                    boardCategoryFilter === 'all'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100'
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
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100'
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
              선택한 지역·테마·유형 조건에 맞는 부지 딜이 없습니다. 필터를 완화해 보세요.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredBoardDeals.map((deal) => {
                const isUnlocked = unlockedDealIds.includes(deal.id);
                const vaultData = decryptedVaultMap[deal.id];
                const displayAddress = vaultData
                  ? vaultData.exactAddress
                  : isUnlocked && !deal.encryptedVault
                    ? deal.exactAddress
                    : deal.maskedRegionLabel;
                const displayParcels = vaultData ? vaultData.parcels : deal.parcels;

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
                          {deal.encryptedVault && (
                            <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-extrabold text-white whitespace-nowrap">
                              🔒 AES-256 암호화
                            </span>
                          )}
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
                          {deal.approxScaleLabel || deal.maskedParcelSummary} · 추천: {deal.targetUse}
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 p-2.5 text-center">
                        <div>
                          <div className="text-[10px] font-bold text-slate-400">지주 동의율</div>
                          <div className="text-sm font-extrabold text-amber-700">{deal.consentRatePercent}%대</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold text-slate-400">추정 개발이익</div>
                          <div className="text-sm font-extrabold text-slate-900">{deal.estimatedDevProfitEok}억대</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold text-slate-400">예상 IRR</div>
                          <div className="text-sm font-extrabold text-emerald-700">{deal.estimatedIrrPercent}%</div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500 font-semibold">
                        <span>
                          조건: PM 보수 {deal.pmFeeRatePercent}% · 지주 셰어 {deal.landownerSharePercent}%
                        </span>
                        <span className="text-amber-800 font-extrabold">
                          {deal.safeTrade?.stage === 'escrow_locked'
                            ? '🔒 쌍방 에스크로 협의 잠금 중'
                            : `🛡️ 독점 ${deal.safeTrade?.exclusivityDays || 60}일 보호`}
                        </span>
                      </div>

                      {deal.regulatoryCheck?.status === 'conditional' && (
                        <div className="rounded-2xl border border-amber-300 bg-amber-50/80 px-3 py-2 text-[11px] text-amber-950 space-y-0.5">
                          <div className="font-extrabold text-amber-900">
                            ⚠️ 조건부 규제 주의 ({deal.regulatoryCheck.scorePenalty}점 보수 감점 반영)
                          </div>
                          <div>{deal.regulatoryCheck.details[0]}</div>
                          {deal.regulatoryCheck.overrideReason && (
                            <div className="font-bold text-slate-800">
                              제안자 돌파 근거: &ldquo;{deal.regulatoryCheck.overrideReason}&rdquo;
                            </div>
                          )}
                        </div>
                      )}

                      {isUnlocked && (
                        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-extrabold text-emerald-800">
                            <span className="inline-flex items-center gap-1.5">
                              <Unlock className="h-3.5 w-3.5" />
                              {deal.encryptedVault
                                ? '복호화 완료 · 상세 지번 공개'
                                : 'NCNDA 전자서명 완료 · 상세 지번 공개'}
                            </span>
                            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] border border-emerald-200 text-emerald-700">
                              안심채널 #{deal.safeTrade?.safeChannelCode || 'LD-SAFE'}
                            </span>
                          </div>

                          {/* 직거래 방지: 개인 연락처 대신 플랫폼 안심 중계 채널 보호 */}
                          <div className="rounded-xl bg-white px-2.5 py-2 border border-amber-200 text-[11px] text-slate-700 space-y-1">
                            <div className="font-extrabold text-amber-900">
                              🛡️ 직거래·먹튀 차단: 직접 연락처 비공개 (안심 중계 전용)
                            </div>
                            {deal.safeTrade?.stage === 'escrow_locked' ? (
                              <div className="text-emerald-800 font-bold">
                                ✓ LOI 에스크로 잠금 완료 ({deal.safeTrade.lockedByDeveloper}) — 파는 쪽 일방 철회 불가 · 정식 미팅 배정됨
                                {vaultData?.contactHint ? ` · 메모: ${vaultData.contactHint}` : ''}
                              </div>
                            ) : (
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
                                <span className="text-[10px] text-slate-500">
                                  LOI 의향서·에스크로 잠금을 걸면 파는 쪽도 발을 뺄 수 없으며 정식 미팅이 연결됩니다.
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleLockEscrowDeal(deal)}
                                  className="shrink-0 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[10px] font-extrabold text-white hover:bg-slate-800 transition"
                                >
                                  LOI · 에스크로 잠금 신청
                                </button>
                              </div>
                            )}
                          </div>

                          {vaultData?.privateOwnerNote && (
                            <p className="text-[11px] text-slate-700 bg-white rounded-lg p-2 border border-emerald-100">
                              <strong>비공개 메모:</strong> {vaultData.privateOwnerNote}
                            </p>
                          )}
                          {vaultData && vaultData.attachments.length > 0 && (
                            <div className="text-[11px] text-emerald-900 font-bold">
                              첨부: {vaultData.attachments.map((a) => `${a.fileName}(${a.fileSizeKb}KB)`).join(', ')}
                            </div>
                          )}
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
                        </div>
                      )}
                    </div>

                    {!isUnlocked && (
                      <button
                        type="button"
                        onClick={() => {
                          setNcndaTargetDeal(deal);
                          setNcndaAgreed(false);
                          setDecryptInputKey('');
                          setDecryptError(null);
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 py-2.5 text-xs font-extrabold text-amber-900 hover:bg-amber-100 transition"
                      >
                        <Lock className="h-3.5 w-3.5" />
                        <span>
                          {deal.encryptedVault
                            ? `NCNDA · 복호화 열람 (${DEAL_UNLOCK_COST_CREDITS} 크레딧 차감)`
                            : `비밀유지 확약 후 상세 열람 (${DEAL_UNLOCK_COST_CREDITS} 크레딧 차감)`}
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

      {/* NCNDA + 암호화 금고 복호화 모달 */}
      {ncndaTargetDeal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[1500] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-amber-200 bg-white p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-amber-800">
              <ShieldCheck className="h-5 w-5 text-amber-600" />
              <h3 className="text-base font-extrabold">비밀유지 · 성과보수 보호 확약 (NCNDA)</h3>
            </div>

            <div className="rounded-2xl bg-amber-50/70 p-3.5 text-xs text-slate-700 space-y-2 leading-relaxed">
              <p>
                <strong>대상 딜:</strong> {ncndaTargetDeal.maskedRegionLabel} (
                {ncndaTargetDeal.approxScaleLabel || ncndaTargetDeal.maskedParcelSummary})
              </p>
              <p>1. 열람한 상세 지번·필지 정보를 제3자에게 무단 유출하지 않습니다.</p>
              <p>
                2. 플랫폼·제안자({ncndaTargetDeal.authorAlias})를 배제하고 지주와 직접 또는 제3자 명의로 우회 계약할 경우{' '}
                <strong className="text-rose-700">약정 보수·지분의 2배 위약벌</strong> 및 영구 제명에 동의합니다.
              </p>
              <p>
                3. 상세 연락은 플랫폼 안심 중계 채널(#{ncndaTargetDeal.safeTrade?.safeChannelCode || 'LD-SAFE'})과 LOI 에스크로 절차를 통해서만 진행합니다.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-extrabold text-slate-800">
                ✍️ 시행사(법인명) · 담당자 전자서명 (필수)
              </label>
              <input
                type="text"
                placeholder="예: (주)랜드디벨로프 / 홍길동 팀장"
                value={developerSignatureInput}
                onChange={(e) => setDeveloperSignatureInput(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-900 focus:border-amber-500 focus:outline-none"
              />
            </div>

            {ncndaTargetDeal.encryptedVault && (
              <div className="space-y-1.5">
                <label className="block text-xs font-extrabold text-emerald-900">
                  🔒 암호화 금고 열람 비밀번호 (제안자 본인 또는 승인된 파트너 전용)
                </label>
                <input
                  type="password"
                  placeholder="등록 시 설정한 비밀번호 입력"
                  value={decryptInputKey}
                  onChange={(e) => setDecryptInputKey(e.target.value)}
                  className="w-full rounded-xl border border-emerald-300 px-3 py-2 text-xs font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
                />
              </div>
            )}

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
                className="mt-0.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
              />
              <span>위 비밀유지 및 우회계약 금지 확약에 동의합니다.</span>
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
                className="flex-1 rounded-xl bg-amber-500 py-2.5 text-xs font-extrabold text-white hover:bg-amber-600 disabled:opacity-40 transition"
              >
                {ncndaTargetDeal.encryptedVault
                  ? `${DEAL_UNLOCK_COST_CREDITS}크레딧 차감 · 복호화 열람`
                  : `${DEAL_UNLOCK_COST_CREDITS}크레딧 차감 · 상세 열람`}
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
                  월 고정 구독료 부담 없이 필요한 부지 상세 자료를 열람할 때만{' '}
                  <strong>{DEAL_UNLOCK_COST_CREDITS}크레딧</strong>씩 차감됩니다. 사용하지 않은 크레딧은 언제든 100% 환불해 드립니다.
                </p>
                <div className="space-y-2">
                  {[
                    { amount: 10, price: '10만원', desc: '부지 1건 열람 체험용' },
                    { amount: 50, price: '45만원 (10% 할인)', desc: '부지 5건 열람 실무형' },
                    { amount: 100, price: '85만원 (15% 할인)', desc: '시행사·PM팀 다건 검토용' },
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
                    현재 환불 가능한 잔여 크레딧: <strong>{creditBalance} 크레딧</strong> (
                    {(creditBalance * 10000).toLocaleString()}원 상당)
                  </div>
                  <p className="text-[11px] text-emerald-800">
                    초기 기업회원 안심 정책에 따라 미사용 잔여 크레딧은 위약금 없이 전액 환불됩니다.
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
      </>
      )}
    </section>
  );
}
