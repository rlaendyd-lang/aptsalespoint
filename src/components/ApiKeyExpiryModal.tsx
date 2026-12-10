'use client';

import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Save,
  ShieldAlert,
  X,
  CalendarClock,
} from 'lucide-react';
import type {
  ApiKeyId,
  ApiKeyMonitorSummary,
  ApiKeyStatusItem,
} from '@/lib/apiKeyMonitor';

interface ApiKeyExpiryModalProps {
  isOpen: boolean;
  onClose: () => void;
  summary: ApiKeyMonitorSummary | null;
  onUpdated: (nextSummary: ApiKeyMonitorSummary) => void;
}

function getStatusBadge(item: ApiKeyStatusItem) {
  if (item.status === 'missing') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/50 bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-bold text-rose-300">
        <ShieldAlert className="h-3 w-3" />
        미등록
      </span>
    );
  }
  if (item.status === 'expired') {
    const overdue = item.daysRemaining !== null ? Math.abs(item.daysRemaining) : 0;
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/60 bg-rose-500/20 px-2.5 py-0.5 text-[11px] font-bold text-rose-200 animate-pulse">
        <AlertTriangle className="h-3 w-3" />
        {overdue === 0 ? '오늘 만료' : `만료됨 (D+${overdue})`}
      </span>
    );
  }
  if (item.status === 'expiring_soon') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/60 bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-200 animate-pulse">
        <AlertTriangle className="h-3 w-3" />
        1달 이내 만료 (D-{item.daysRemaining})
      </span>
    );
  }
  if (item.status === 'caution') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-yellow-500/40 bg-yellow-500/15 px-2.5 py-0.5 text-[11px] font-bold text-yellow-200">
        <CalendarClock className="h-3 w-3" />
        만료 주의 (D-{item.daysRemaining})
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
      <CheckCircle2 className="h-3 w-3" />
      {item.daysRemaining === null ? '영구 (만료없음)' : `정상 (D-${item.daysRemaining})`}
    </span>
  );
}

/** 오늘(로컬) 기준 N년 뒤 YYYY-MM-DD 문자열을 계산합니다. */
function addYearsFromToday(years: number): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + years);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export default function ApiKeyExpiryModal({
  isOpen,
  onClose,
  summary,
  onUpdated,
}: ApiKeyExpiryModalProps) {
  const [dateInputs, setDateInputs] = useState<Partial<Record<ApiKeyId, string>>>({});
  const [savingId, setSavingId] = useState<ApiKeyId | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!summary) return;
    const initial: Partial<Record<ApiKeyId, string>> = {};
    for (const item of summary.items) {
      initial[item.id] = item.expiresAt || '';
    }
    setDateInputs(initial);
  }, [summary, isOpen]);

  if (!isOpen) return null;

  const handleSaveExpiry = async (keyId: ApiKeyId, nextDate: string | null) => {
    setSavingId(keyId);
    setFeedbackMsg(null);
    try {
      const res = await fetch('/api/api-keys-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyId, expiresAt: nextDate }),
      });
      const data = (await res.json()) as ApiKeyMonitorSummary & { error?: string };
      if (!res.ok) {
        setFeedbackMsg(data.error || '만료일 저장에 실패했습니다.');
        return;
      }
      onUpdated(data);
      setFeedbackMsg('만료일이 안전하게 저장·갱신되었습니다.');
    } catch {
      setFeedbackMsg('네트워크 오류로 저장하지 못했습니다.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="API 키 유효기간 및 재발급 관리"
    >
      <div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-700 bg-[#0F172A] p-5 sm:p-6 shadow-2xl space-y-5">
        {/* 헤더 */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-white">
                API 키 유효기간 · 1개월 전 사전 알림 관리
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                만료 30일 전부터 상단 경고 배너로 미리 알려드려 서비스 중단을 예방합니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-700 bg-slate-800/70 p-2 text-slate-300 hover:text-white hover:border-slate-500"
            aria-label="창 닫기"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {feedbackMsg && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-200">
            {feedbackMsg}
          </div>
        )}

        {/* API 키 목록 */}
        <div className="space-y-3">
          {(summary?.items || []).map((item) => {
            const currentInput = dateInputs[item.id] ?? '';
            const isSaving = savingId === item.id;
            const highlightBorder =
              item.status === 'expired' || item.status === 'missing'
                ? 'border-rose-500/60 bg-rose-950/20'
                : item.status === 'expiring_soon'
                ? 'border-amber-500/60 bg-amber-950/20'
                : 'border-slate-700/80 bg-slate-900/70';

            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-4 space-y-3 ${highlightBorder}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm sm:text-base font-bold text-white">
                        {item.name}
                      </h3>
                      {getStatusBadge(item)}
                    </div>
                    <p className="text-xs text-slate-400 mt-1">
                      발급처: {item.provider} · 기준: {item.defaultValidityLabel}
                    </p>
                    <p className="text-xs text-slate-300 mt-0.5">
                      활용 영역: {item.usageScope}
                    </p>
                  </div>

                  <a
                    href={item.reissueUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/25 shrink-0"
                  >
                    <span>재발급·연장 바로가기</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>

                <div className="rounded-xl bg-slate-950/70 border border-slate-800 px-3 py-2 text-[11px] text-slate-300 space-y-1">
                  <p>
                    <span className="text-slate-400">환경변수명:</span>{' '}
                    <code className="font-mono text-emerald-300">{item.envVarName}</code>{' '}
                    ({item.configured ? '현재 서버에 등록됨' : '미등록'})
                  </p>
                  <p className="text-slate-400">방법: {item.reissueGuide}</p>
                </div>

                {/* 만료일 설정 및 빠른 갱신 */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      htmlFor={`expiry-${item.id}`}
                      className="text-xs font-semibold text-slate-300"
                    >
                      만료 예정일:
                    </label>
                    <input
                      id={`expiry-${item.id}`}
                      type="date"
                      value={currentInput}
                      onChange={(e) =>
                        setDateInputs((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white focus:border-emerald-400 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() =>
                        handleSaveExpiry(item.id, currentInput ? currentInput : null)
                      }
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-bold text-slate-950 disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {isSaving ? '저장 중' : '저장'}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleSaveExpiry(item.id, addYearsFromToday(1))}
                      className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-emerald-400"
                    >
                      +1년 갱신
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleSaveExpiry(item.id, addYearsFromToday(2))}
                      className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-emerald-400"
                    >
                      +2년 갱신
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleSaveExpiry(item.id, null)}
                      className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:border-slate-500"
                    >
                      영구
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* 재발급 후 적용 방법 안내 */}
        <div className="rounded-2xl border border-slate-700/80 bg-slate-900/90 p-4 text-xs text-slate-300 space-y-1.5">
          <p className="font-bold text-white">재발급받은 새 API 키 반영 방법</p>
          <p>
            1) 기존 키의 <strong>활용기간만 연장</strong>하신 경우: 위에서 <strong>+1년/+2년 갱신</strong> 또는 새 만료일만 저장하시면 즉시 알림이 해제됩니다.
          </p>
          <p>
            2) <strong>새로운 키 문자열</strong>을 재발급받으신 경우: Vercel 대시보드 →{' '}
            <code className="text-emerald-300">Settings → Environment Variables</code>에서 해당 변수명을 새 키로 수정 후 <strong>Redeploy</strong>하시고, 여기서 새 만료일을 저장해 주세요.
          </p>
        </div>
      </div>
    </div>
  );
}
