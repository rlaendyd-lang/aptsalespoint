'use client';

import { useMemo } from 'react';
import {
  Award,
  Baby,
  Building2,
  CheckCircle2,
  Compass,
  Landmark,
  MapPin,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  evaluateUserSubscription,
  UserSubscriptionProfile,
} from '@/lib/subscriptionEligibility';
import { RegionAnalysisResult } from '@/types/analysis';

interface PersonalSubscriptionCardProps {
  data?: RegionAnalysisResult | null;
  profile: UserSubscriptionProfile;
  onChangeProfile: (next: UserSubscriptionProfile) => void;
  onOpenRecommendWithSubscription: (summaryText: string) => void;
}

/**
 * 일반 개인용 모드 전용: 청약 가점(84점)·다자녀(100점)·신혼·생애최초·신생아·노부모 특공 자가진단 & 가능 지역 가이드
 */
export default function PersonalSubscriptionCard({
  data,
  profile,
  onChangeProfile,
  onOpenRecommendWithSubscription,
}: PersonalSubscriptionCardProps) {
  const result = useMemo(() => evaluateUserSubscription(profile), [profile]);

  const updateField = <K extends keyof UserSubscriptionProfile>(
    key: K,
    val: UserSubscriptionProfile[K]
  ) => {
    onChangeProfile({ ...profile, [key]: val });
  };

  // 현재 동네 최근 분양 청약 경쟁률 요약 참고
  const competitionSummary = data?.tab2Market?.recentCompetitionSummary;

  return (
    <section className="rounded-3xl border border-sky-200/90 bg-white p-4 sm:p-6 shadow-[0_6px_24px_rgba(2,132,199,0.08)] space-y-5">
      {/* 상단 헤더 + 내 가점·다자녀 점수 요약 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[10px] font-extrabold text-sky-700">
            <Award className="h-3 w-3" />
            청약가점 · 다자녀 · 5대 특공 자가진단
          </span>
          <h3 className="text-base sm:text-lg font-black text-slate-900">
            내 청약·특공 점수 계산 & 지원 가능 지역 보기
          </h3>
          <p className="text-xs text-slate-500">
            내 가구 정보를 선택하면 일반가점(84점)·다자녀 배점(100점)·특공 자격과 당첨 가능 권역을 바로 계산합니다.
          </p>
        </div>

        <div className="flex gap-2">
          {result.housingTrack === 'public' ? (
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-center min-w-[104px]">
              <span className="block text-[10px] font-bold text-indigo-700">저축 납입총액</span>
              <span className="text-base sm:text-lg font-black text-indigo-800 tabular-nums">
                {(result.savingsTotalManwon / 10000 >= 1
                  ? `${(result.savingsTotalManwon / 10000).toFixed(1)}천만`
                  : `${result.savingsTotalManwon.toLocaleString('ko-KR')}만`)}
              </span>
            </div>
          ) : (
            <div className="rounded-2xl border border-sky-200 bg-sky-50 px-3 py-2 text-center min-w-[92px]">
              <span className="block text-[10px] font-bold text-sky-700">민영 일반가점</span>
              <span className="text-lg font-black text-sky-800 tabular-nums">
                {result.generalScore}
                <span className="text-xs font-bold">/84</span>
              </span>
            </div>
          )}
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-center min-w-[96px]">
            <span className="block text-[10px] font-bold text-indigo-700">
              {result.housingTrack === 'public' ? '공공 다자녀' : '민영 다자녀'}
            </span>
            <span className="text-lg font-black text-indigo-800 tabular-nums">
              {profile.minorChildrenCount >= 2 ? `${result.multiChildScore}` : '-'}
              {profile.minorChildrenCount >= 2 && (
                <span className="text-xs font-bold">/100</span>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* 0. 일반분양(민영주택) vs 공공분양(국민주택·뉴:홈) 공급 트랙 분리 선택 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-2xl border border-sky-200 bg-sky-50/60 p-2">
        <button
          type="button"
          onClick={() => updateField('housingTrack', 'private')}
          className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left transition ${
            result.housingTrack === 'private'
              ? 'bg-sky-600 text-white shadow-sm'
              : 'bg-white text-slate-700 hover:bg-sky-50 border border-slate-200/80'
          }`}
        >
          <Building2 className="h-4 w-4 shrink-0" />
          <div>
            <div className="text-xs sm:text-sm font-extrabold">일반분양 (민영주택)</div>
            <div
              className={`text-[10px] ${
                result.housingTrack === 'private' ? 'text-sky-100' : 'text-slate-500'
              }`}
            >
              84점 가점제 · 다자녀/특공 소득제한 완화·추첨제
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => updateField('housingTrack', 'public')}
          className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-left transition ${
            result.housingTrack === 'public'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'bg-white text-slate-700 hover:bg-indigo-50 border border-slate-200/80'
          }`}
        >
          <Landmark className="h-4 w-4 shrink-0" />
          <div>
            <div className="text-xs sm:text-sm font-extrabold">공공분양 (국민주택 · 뉴:홈)</div>
            <div
              className={`text-[10px] ${
                result.housingTrack === 'public' ? 'text-indigo-100' : 'text-slate-500'
              }`}
            >
              저축 납입총액 순위 · 소득(120%)·자산 기준 엄격 적용
            </div>
          </div>
        </button>
      </div>

      {/* 1. 내 정보 입력 컨트롤 */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4 space-y-3.5">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label className="space-y-1 text-xs font-bold text-slate-700">
            <span className="block">무주택 기간</span>
            <select
              value={profile.homelessYears}
              onChange={(e) => updateField('homelessYears', Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
            >
              <option value={0}>유주택 / 1년 미만</option>
              {[1, 2, 3, 4, 5, 7, 10, 12, 15].map((y) => (
                <option key={y} value={y}>
                  {y >= 15 ? '15년 이상 (만점 32점)' : `${y}년 이상`}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs font-bold text-slate-700">
            <span className="block">부양가족 수 (본인 제외)</span>
            <select
              value={profile.dependentsCount}
              onChange={(e) => updateField('dependentsCount', Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
            >
              {[0, 1, 2, 3, 4, 5, 6].map((cnt) => (
                <option key={cnt} value={cnt}>
                  {cnt}명 ({(cnt + 1) * 5}점)
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs font-bold text-slate-700">
            <span className="block">청약통장 가입기간</span>
            <select
              value={profile.accountYears}
              onChange={(e) => updateField('accountYears', Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
            >
              <option value={0}>1년 미만</option>
              {[1, 3, 5, 6, 8, 10, 12, 15].map((y) => (
                <option key={y} value={y}>
                  {y >= 15 ? '15년 이상 (만점 17점)' : `${y}년 이상`}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs font-bold text-slate-700">
            <span className="block">미성년 자녀 수 (다자녀)</span>
            <select
              value={profile.minorChildrenCount}
              onChange={(e) => {
                const nextMinor = Number(e.target.value);
                onChangeProfile({
                  ...profile,
                  minorChildrenCount: nextMinor,
                  infantChildrenCount: Math.min(profile.infantChildrenCount, nextMinor),
                });
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
            >
              <option value={0}>자녀 없음 (0명)</option>
              <option value={1}>1명</option>
              <option value={2}>2명 (다자녀 특공 가능)</option>
              <option value={3}>3명 (35점)</option>
              <option value={4}>4명 이상 (40점 만점)</option>
            </select>
          </label>

          <label className="space-y-1 text-xs font-bold text-slate-700">
            <span className="block">만 6세 이하 영유아 수</span>
            <select
              value={profile.infantChildrenCount}
              onChange={(e) => updateField('infantChildrenCount', Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
            >
              {[0, 1, 2, 3].map((cnt) => (
                <option key={cnt} value={cnt}>
                  {cnt}명 (+{cnt * 5}점)
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs font-bold text-slate-700">
            <span className="block">혼인 기간 (신혼특공)</span>
            <select
              value={profile.marriageYears}
              onChange={(e) => updateField('marriageYears', Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
            >
              <option value={99}>미혼 / 7년 초과</option>
              {[1, 2, 3, 4, 5, 6, 7].map((y) => (
                <option key={y} value={y}>
                  혼인 {y}년 이내
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs font-bold text-slate-700">
            <span className="block">해당 시·도 거주기간</span>
            <select
              value={profile.residenceYears}
              onChange={(e) => updateField('residenceYears', Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
            >
              <option value={0}>1년 미만</option>
              <option value={1}>1년 이상</option>
              <option value={5}>5년 이상</option>
              <option value={10}>10년 이상</option>
            </select>
          </label>

          <label className="space-y-1 text-xs font-bold text-slate-700 sm:col-span-2">
            <span className="block">가구 소득 수준 (전년도 도시근로자 월평균 대비)</span>
            <select
              value={profile.incomePercentTier}
              onChange={(e) =>
                updateField(
                  'incomePercentTier',
                  Number(e.target.value) as UserSubscriptionProfile['incomePercentTier']
                )
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
            >
              <option value={100}>100% 이하 (우선공급·공공 모두 유리)</option>
              <option value={120}>120% 이하 (다자녀·신혼·생애최초 대부분 충족)</option>
              <option value={130}>130% 이하 (공공 신혼·생애최초 마지노선)</option>
              <option value={140}>140% 이하 (민영 신혼·생애최초 일반 가능)</option>
              <option value={150}>150% 이하 (민영 특공 추첨/일반 경계)</option>
              <option value={160}>160% 이하 (생애최초 민영 일반·추첨 가능)</option>
              <option value={200}>160% 초과 (민영 특공 추첨제 30% 중심)</option>
            </select>
          </label>

          {result.housingTrack === 'public' && (
            <div className="space-y-1.5 text-xs font-bold text-indigo-800 sm:col-span-2 rounded-xl border border-indigo-200 bg-indigo-50/40 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span>청약저축 납입인정총액 (월 25만 원 상향 기준)</span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    max={6000}
                    step={50}
                    value={profile.savingsTotalManwon ?? 1200}
                    onChange={(e) =>
                      updateField(
                        'savingsTotalManwon',
                        Math.max(0, Math.min(6000, Number(e.target.value) || 0))
                      )
                    }
                    className="w-20 rounded-lg border border-indigo-200 bg-white px-2 py-1 text-right text-xs font-extrabold text-indigo-900 tabular-nums"
                  />
                  <span className="text-[11px]">만 원</span>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={4000}
                step={100}
                value={Math.min(4000, profile.savingsTotalManwon ?? 1200)}
                onChange={(e) => updateField('savingsTotalManwon', Number(e.target.value))}
                className="w-full accent-indigo-600"
              />
              <div className="flex justify-between text-[10px] text-indigo-700/80">
                <span>0만</span>
                <span>1,500만(월25만×5년)</span>
                <span>2,400만(서울권)</span>
                <span>4,000만+</span>
              </div>
            </div>
          )}
        </div>

        {/* 주요 가점/특공 토글 칩 */}
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={() => updateField('hasNewbornOrFetus', !profile.hasNewbornOrFetus)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
              profile.hasNewbornOrFetus
                ? 'border-sky-600 bg-sky-600 text-white shadow-sm'
                : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300'
            }`}
          >
            <Baby className="h-3.5 w-3.5" />
            만 2세 이하 신생아·태아 있음
          </button>

          <button
            type="button"
            onClick={() => updateField('isFirstTimeBuyer', !profile.isFirstTimeBuyer)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
              profile.isFirstTimeBuyer
                ? 'border-sky-600 bg-sky-600 text-white shadow-sm'
                : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            생애최초 주택구입
          </button>

          <button
            type="button"
            onClick={() =>
              updateField('supportsElderlyParent3Y', !profile.supportsElderlyParent3Y)
            }
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
              profile.supportsElderlyParent3Y
                ? 'border-sky-600 bg-sky-600 text-white shadow-sm'
                : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            만 65세+ 노부모 3년 이상 부양
          </button>

          {result.housingTrack === 'public' && (
            <button
              type="button"
              onClick={() =>
                updateField('meetsPublicAssetLimit', !(profile.meetsPublicAssetLimit ?? true))
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                profile.meetsPublicAssetLimit ?? true
                  ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                  : 'border-rose-300 bg-rose-50 text-rose-700'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {(profile.meetsPublicAssetLimit ?? true)
                ? '공공 자산기준 충족 (부동산 2.15억·차량 3,708만↓)'
                : '공공 자산기준 초과 (지원 제한)'}
            </button>
          )}
        </div>
      </div>

      {/* 2. 최적 전략 한눈에 보기 + 현재 보고 있는 동네 당첨권 비교 */}
      <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5 space-y-1.5">
        <p className="text-xs font-extrabold text-sky-900 flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4 text-sky-600 shrink-0" />
          내 조건 최적 청약·특공 전략
        </p>
        <p className="text-xs text-slate-700 leading-relaxed">
          {result.bestStrategySummary}
        </p>
        {data && competitionSummary && (
          <p className="text-[11px] font-bold text-sky-800 pt-0.5">
            📍 현재 보시는 <strong>{data.region}</strong> 최근 청약 동향: {competitionSummary}
          </p>
        )}
      </div>

      {/* 3. 6대 공급 유형별 자격 판정 카드 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {result.eligibilities.map((item) => {
          const style =
            item.status === 'eligible'
              ? 'border-emerald-200 bg-emerald-50/60'
              : item.status === 'conditional'
              ? 'border-amber-200 bg-amber-50/60'
              : 'border-slate-200 bg-slate-50/60 opacity-75';
          const badgeStyle =
            item.status === 'eligible'
              ? 'bg-emerald-100 text-emerald-800'
              : item.status === 'conditional'
              ? 'bg-amber-100 text-amber-800'
              : 'bg-slate-200 text-slate-600';

          return (
            <div key={item.id} className={`rounded-2xl border p-3 space-y-1.5 ${style}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-slate-900">{item.name}</span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${badgeStyle}`}>
                  {item.statusLabel} {item.scoreText !== '-' ? `· ${item.scoreText}` : ''}
                </span>
              </div>
              <p className="text-[11px] font-bold text-sky-800">{item.targetHint}</p>
              <p className="text-[11px] text-slate-600 leading-snug">{item.detail}</p>
            </div>
          );
        })}
      </div>

      {/* 4. 내 점수로 노릴 수 있는 추천 권역 & 추천 모달 연결 */}
      <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-3.5 space-y-2.5">
        <p className="text-xs font-extrabold text-indigo-950 flex items-center gap-1.5">
          <MapPin className="h-4 w-4 text-indigo-600 shrink-0" />
          내 점수(일반 {result.generalScore}점
          {profile.minorChildrenCount >= 2 ? ` · 다자녀 ${result.multiChildScore}점` : ''})로 노릴 수 있는 추천 지역
        </p>

        <div className="space-y-1.5">
          {result.recommendedTargetZones.map((z) => (
            <div
              key={z.zone}
              className="rounded-xl border border-indigo-100 bg-white px-3 py-2 text-xs space-y-0.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-1">
                <strong className="text-indigo-900">{z.zone}</strong>
                <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                  {z.minRecommendedScore}
                </span>
              </div>
              <p className="text-[11px] text-slate-600">{z.reason}</p>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            const eligibleNames = result.eligibilities
              .filter((e) => e.status !== 'ineligible')
              .map((e) => e.name)
              .slice(0, 3)
              .join(', ');
            onOpenRecommendWithSubscription(
              `일반가점 ${result.generalScore}점${
                profile.minorChildrenCount >= 2 ? `, 다자녀 ${result.multiChildScore}점` : ''
              } (${eligibleNames}) 맞춤 청약·실거주 유망지`
            );
          }}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-xs sm:text-sm font-extrabold text-white hover:bg-sky-500 transition shadow-sm"
        >
          <Compass className="h-4 w-4" />
          <span>내 청약·특공 점수에 맞는 동네 TOP 5 바로 찾기</span>
        </button>
      </div>
    </section>
  );
}
