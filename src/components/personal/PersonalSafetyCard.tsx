'use client';

import { AlertTriangle, CheckCircle2, ShieldAlert, ShieldCheck } from 'lucide-react';
import { RegionAnalysisResult } from '@/types/analysis';

interface PersonalSafetyCardProps {
  data: RegionAnalysisResult;
}

/**
 * 일반 개인용 모드 전용: 전세사기·깡통전세·경매 낙찰가·입주물량 안전 신호등 카드
 */
export default function PersonalSafetyCard({ data }: PersonalSafetyCardProps) {
  const courtRate = data.officialData?.courtAuction?.avgWinningRatePercent;
  const onbid = data.officialData?.onbidAuction;
  const jeonseRatio = data.officialData?.jeonseRatioPercent;
  const unsoldCount = data.officialData?.futureIndicators?.unsoldHousingCount;
  const supplyStatus = data.officialData?.futureIndicators?.supplyPressureStatus;
  const pType = data.propertyType || 'apt_large';
  const isVillaOrOffi = pType === 'villa' || pType === 'officetel';

  // 1. 경매·급락 방어 신호
  const auctionSignal: {
    tone: 'emerald' | 'amber' | 'rose';
    badge: string;
    desc: string;
  } =
    typeof courtRate === 'number' && courtRate > 0
      ? courtRate >= 85
        ? {
            tone: 'emerald',
            badge: `안심 · 낙찰가율 ${courtRate}%`,
            desc: '경매에서도 시세 대비 높은 가격에 낙찰돼 집값·보증금 하방 지지력이 강합니다.',
          }
        : courtRate >= 72
        ? {
            tone: 'amber',
            badge: `보통 · 낙찰가율 ${courtRate}%`,
            desc: '평균적인 수준입니다. 전세 계약 시 근저당·선순위 채권을 한 번 더 확인하세요.',
          }
        : {
            tone: 'rose',
            badge: `주의 · 낙찰가율 ${courtRate}%`,
            desc: '경매 낙찰가율이 낮아 깡통전세·보증금 미반환 위험에 유의해야 합니다.',
          }
      : onbid?.sampleCount && onbid.avgMinBidRatePercent < 72
      ? {
          tone: 'rose',
          badge: `주의 · 공매 최저가율 ${onbid.avgMinBidRatePercent}%`,
          desc: '주변 공매 유찰·할인이 관찰되므로 전세가율 70% 이하 매물을 권장합니다.',
        }
      : onbid?.sampleCount && onbid.avgMinBidRatePercent > 0
      ? {
          tone: 'emerald',
          badge: `안정 · 공매 최저가율 ${onbid.avgMinBidRatePercent}%`,
          desc: '주변 공매 물건의 최저가율이 급락 수준은 아니며 하방 지지력이 유지되고 있습니다.',
        }
      : {
          tone: 'amber',
          badge: '공적 경매 사례 미수집 · 확인 권장',
          desc: '이 동네 최근 경매·공매 낙찰 실측 사례가 적어 계약 전 등기부등본 선순위 채권을 꼭 확인하세요.',
        };

  // 2. 전세보증보험(HUG) 가입 여건 (실측 전세가율 우선 반영)
  const hugSignal: {
    tone: 'emerald' | 'amber' | 'rose';
    badge: string;
    desc: string;
  } =
    typeof jeonseRatio === 'number' && jeonseRatio > 0
      ? jeonseRatio >= 80
        ? {
            tone: 'rose',
            badge: `주의 · 실측 전세가율 ${jeonseRatio}%`,
            desc: '전세가율 80% 이상 고위험 구간입니다. HUG 공시가 126% 이내인지 반드시 검증하세요.',
          }
        : jeonseRatio >= 72
        ? {
            tone: 'amber',
            badge: `확인 필요 · 전세가율 ${jeonseRatio}%`,
            desc: isVillaOrOffi
              ? '빌라·오피스텔은 공시가 126% 이내 전세가인지 HUG 보증보험 가능 여부를 반드시 확인하세요.'
              : '보통 수준입니다. 계약 전 선순위 근저당 확인 및 전세보증보험 가입을 권장합니다.',
          }
        : {
            tone: 'emerald',
            badge: `양호 · 실측 전세가율 ${jeonseRatio}%`,
            desc: '전세가율이 안정 구간으로 HUG 전세보증금 반환보증 가입 여건이 양호합니다.',
          }
      : isVillaOrOffi
      ? {
          tone: 'amber',
          badge: '가입 필수 확인',
          desc: '빌라·오피스텔은 공시가 126% 이내 전세가인지 계약 전 HUG 보증보험 가능 여부를 반드시 확인하세요.',
        }
      : {
          tone: 'amber',
          badge: '보증보험 가입 권장',
          desc: '전세가율 실측 표본이 부족하므로 계약 전 전세보증금 반환보증 가입 가능 여부를 확인하세요.',
        };

  // 3. 향후 입주물량·역전세 & 급매 신호
  const supplySignal: {
    tone: 'emerald' | 'amber' | 'rose';
    badge: string;
    desc: string;
  } =
    (typeof unsoldCount === 'number' && unsoldCount >= 1500) ||
    supplyStatus === '공급과잉경고'
      ? {
          tone: 'amber',
          badge: '입주·미분양 많음',
          desc: '세입자에겐 전세 가격이 안정되는 장점, 매수자에겐 가격 흥정(네고)하기 좋은 구간입니다.',
        }
      : supplyStatus === '공급공백수혜'
      ? {
          tone: 'emerald',
          badge: '공급 부족 · 가격 방어',
          desc: '향후 3년간 새 집 입주가 적어 집값 방어에 유리하지만, 전셋값은 소폭 오를 수 있습니다.',
        }
      : supplyStatus === '적정공급'
      ? {
          tone: 'emerald',
          badge: '수급 적정',
          desc: '단기 입주 폭탄이나 극심한 미분양 적체 없이 실거주 수급이 안정적입니다.',
        }
      : {
          tone: 'amber',
          badge: '입주·미분양 지표 집계 중',
          desc: '해당 시군구의 건축HUB·미분양 선행지표가 충분히 확인되지 않아 입주물량을 별도 확인하세요.',
        };

  const items = [
    { title: '경매·집값 방어력', ...auctionSignal },
    { title: '전세보증보험(HUG)', ...hugSignal },
    { title: '입주물량·역전세 여부', ...supplySignal },
  ];

  const styleByTone = {
    emerald: {
      box: 'border-emerald-200 bg-emerald-50/70',
      badge: 'bg-emerald-100 text-emerald-800',
      Icon: CheckCircle2,
      iconColor: 'text-emerald-600',
    },
    amber: {
      box: 'border-amber-200 bg-amber-50/70',
      badge: 'bg-amber-100 text-amber-800',
      Icon: AlertTriangle,
      iconColor: 'text-amber-600',
    },
    rose: {
      box: 'border-rose-200 bg-rose-50/70',
      badge: 'bg-rose-100 text-rose-800',
      Icon: ShieldAlert,
      iconColor: 'text-rose-600',
    },
  } as const;

  return (
    <section className="rounded-3xl border border-sky-200/80 bg-white p-4 sm:p-5 shadow-[0_6px_24px_rgba(2,132,199,0.06)] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-sky-600 shrink-0" />
          <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
            전세 · 집값 안전 신호등
          </h3>
        </div>
        <span className="rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[10px] font-bold text-sky-700">
          경매·미분양 실측 기반
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {items.map((item) => {
          const st = styleByTone[item.tone];
          const Icon = st.Icon;
          return (
            <div
              key={item.title}
              className={`rounded-2xl border p-3 space-y-1.5 ${st.box}`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-900">
                  <Icon className={`h-3.5 w-3.5 ${st.iconColor}`} />
                  {item.title}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${st.badge}`}
                >
                  {item.badge}
                </span>
              </div>
              <p className="text-[11px] text-slate-700 leading-relaxed">
                {item.desc}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
