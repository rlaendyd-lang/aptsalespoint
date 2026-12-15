'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Loader2,
  MapPin,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { getPersonalAssetMeta } from '@/lib/propertyTypes';
import { PersonalAssetType, TransactionType } from '@/types/analysis';
import type {
  PersonalAiRecommendation,
  PersonalAiSearchHistoryItem,
  PersonalAiSearchResponse,
} from '@/app/api/personal-ai-search/route';

// 브라우저 Web Speech API 타입 정의 (SSR 안전)
interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionErrorEventLike {
  error: string;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface PersonalAiSearchBarProps {
  assetType: PersonalAssetType;
  transactionType: TransactionType;
  annualIncomeManwon: number;
  cashManwon: number;
  compactWhenAnalyzed?: boolean;
  onSelectRegion: (
    region: string,
    recommendedAsset?: PersonalAssetType,
    recommendedTx?: TransactionType
  ) => void;
}

// 거래 방식 한글 라벨 변환
function getTxLabel(tx: TransactionType): string {
  if (tx === 'presale') return '분양·청약';
  if (tx === 'rent') return '전월세';
  return '매매·매입';
}

const EXAMPLE_QUERIES = [
  '가족 5명, 예산 8억 정도로 서울 역세권·초중고 도보권 동네',
  '신혼부부 4억대 전세로 출퇴근 편하고 전세사기 안전한 동네',
  '월세 수요 꾸준한 역세권 소형 상가나 오피스텔 유망 상권',
];

export default function PersonalAiSearchBar({
  assetType,
  transactionType,
  annualIncomeManwon,
  cashManwon,
  compactWhenAnalyzed = false,
  onSelectRegion,
}: PersonalAiSearchBarProps) {
  const [query, setQuery] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [history, setHistory] = useState<PersonalAiSearchHistoryItem[]>([]);
  const [result, setResult] = useState<PersonalAiSearchResponse | null>(null);
  const [isExpanded, setIsExpanded] = useState(true);
  const [isBarOpen, setIsBarOpen] = useState(true);

  useEffect(() => {
    setIsBarOpen(!compactWhenAnalyzed);
  }, [compactWhenAnalyzed]);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const latestTranscriptRef = useRef('');

  // 컴포넌트 언마운트 시 음성 인식 정리
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // 무시
        }
      }
    };
  }, []);

  // AI 자연어 조건 검색 실행 (이전 대화 히스토리 포함해 연속 검색 지원)
  const runAiSearch = async (rawText: string, customHistory?: PersonalAiSearchHistoryItem[]) => {
    const trimmed = rawText.trim();
    if (!trimmed || isLoading) return;

    const activeHistory = customHistory ?? history;
    setIsLoading(true);
    setApiError(null);
    setVoiceError(null);
    setIsExpanded(true);

    try {
      const res = await fetch('/api/personal-ai-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: trimmed,
          history: activeHistory,
          currentAssetType: assetType,
          currentTransactionType: transactionType,
          annualIncomeManwon,
          cashManwon,
        }),
      });

      const data = (await res.json()) as PersonalAiSearchResponse & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'AI 조건 검색에 실패했습니다.');
      }

      setResult(data);
      setHistory([
        ...activeHistory,
        {
          query: trimmed,
          summary: data.parsedCriteria?.slice(0, 4).join(', '),
        },
      ]);
      setQuery('');
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'AI 검색 중 오류가 발생했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  // 마이크 음성 인식 시작/중지 토글
  const toggleVoiceInput = () => {
    setVoiceError(null);

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // 무시
      }
      setIsListening(false);
      return;
    }

    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceError('이 브라우저에서는 음성 인식을 지원하지 않습니다. Chrome/Safari 또는 텍스트 입력을 이용해 주세요.');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'ko-KR';
      rec.interimResults = true;
      rec.continuous = false;
      latestTranscriptRef.current = '';

      rec.onresult = (event) => {
        let fullText = '';
        for (let i = 0; i < event.results.length; i += 1) {
          fullText += event.results[i][0].transcript;
        }
        latestTranscriptRef.current = fullText.trim();
        setQuery(fullText);
      };

      rec.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceError('마이크 권한이 차단되어 있습니다. 브라우저 주소창 옆 권한 설정에서 마이크를 허용해 주세요.');
        } else if (event.error === 'no-speech') {
          setVoiceError('음성이 감지되지 않았습니다. 다시 눌러 말씀해 주세요.');
        } else {
          setVoiceError('음성 인식 중 오류가 발생했습니다. 직접 입력하거나 다시 시도해 주세요.');
        }
      };

      rec.onend = () => {
        setIsListening(false);
        const spoken = latestTranscriptRef.current.trim();
        if (spoken) {
          void runAiSearch(spoken);
        }
      };

      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      setVoiceError('마이크를 시작할 수 없습니다. 권한을 확인해 주세요.');
    }
  };

  // 대화 및 검색 조건 초기화
  const handleResetConversation = () => {
    setHistory([]);
    setResult(null);
    setApiError(null);
    setVoiceError(null);
    setQuery('');
  };

  if (!isBarOpen) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-2xl border border-sky-200/90 bg-gradient-to-r from-sky-50 to-white px-3.5 py-2 shadow-sm">
        <button
          type="button"
          onClick={() => setIsBarOpen(true)}
          className="flex flex-1 items-center gap-2 text-left text-xs font-extrabold text-sky-800 hover:text-sky-600 transition"
        >
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-600 text-white">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <span>
            AI 맞춤 검색 열기{' '}
            <span className="font-semibold text-slate-500">
              · 말하거나 적어서 다른 동네·조건 더 찾기
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => setIsBarOpen(true)}
          className="shrink-0 rounded-full border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-bold text-sky-700 hover:bg-sky-50"
        >
          열기
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label="AI 맞춤 검색"
      className="rounded-3xl border border-sky-200/90 bg-gradient-to-br from-sky-50/85 via-white to-blue-50/70 p-4 sm:p-5 shadow-[0_6px_22px_rgba(14,165,233,0.08)] space-y-3"
    >
      {/* 헤더 + 대화 초기화 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-sky-600 text-white shadow-sm">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight">
              AI 맞춤 검색
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-600">
              호가·광고 매물 대신, 국토부 실거래·학군·전세안전·공매/경매 데이터를 검증해 안전하고 수익 나는 동네·상권을 찾아드립니다.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {history.length > 0 && (
            <button
              type="button"
              onClick={handleResetConversation}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 transition"
            >
              <RotateCcw className="h-3 w-3" />
              조건 초기화
            </button>
          )}
          {result && (
            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-bold text-sky-700 hover:bg-sky-50 transition"
            >
              {isExpanded ? (
                <>
                  결과 접기 <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  추천 {result.recommendations.length}곳 보기 <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* 누적 검색 히스토리 및 AI 해석 조건 뱃지 */}
      {history.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-sky-100 bg-white/90 px-3 py-2">
          <span className="text-[11px] font-bold text-sky-700">적용 조건:</span>
          {(result?.parsedCriteria && result.parsedCriteria.length > 0
            ? result.parsedCriteria
            : history.map((h) => h.query)
          ).map((tag, idx) => (
            <span
              key={`${tag}-${idx}`}
              className="inline-flex items-center rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800"
            >
              {tag.replace(/\s*\((apt|officetel|villa|commercial|house|land|presale|purchase|rent)\)/gi, '')}
            </span>
          ))}
        </div>
      )}

      {/* 음성 + 텍스트 입력창 */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runAiSearch(query);
        }}
        className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
      >
        <div className="relative flex-1 flex items-center rounded-2xl border border-sky-200 bg-white px-3 py-2 shadow-inner focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-200 transition">
          <button
            type="button"
            onClick={toggleVoiceInput}
            title={isListening ? '음성 입력 중지' : '마이크로 말해서 검색'}
            aria-label={isListening ? '음성 입력 중지' : '마이크로 말해서 검색'}
            className={`mr-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition ${
              isListening
                ? 'bg-rose-500 text-white animate-pulse shadow-sm'
                : 'bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200'
            }`}
          >
            {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>

          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isListening
                ? '듣고 있어요... 원하는 조건을 편하게 말씀해 주세요'
                : history.length > 0
                  ? '이어서 추가 조건을 말하거나 적어주세요 (예: 거기서 학원가 더 좋은 곳으로 / 예산 1억 낮춰서)'
                  : '예: 가족 5명, 예산 8억 서울 역세권·초중고 도보권 동네 추천해줘'
            }
            className="w-full bg-transparent text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={isLoading || !query.trim()}
          className="inline-flex h-11 sm:h-[52px] shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-sky-600 px-4 sm:px-5 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-sky-700 disabled:bg-sky-300 disabled:cursor-not-allowed transition"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              AI 찾는 중...
            </>
          ) : (
            <>
              <Send className="h-4 w-4" />
              {history.length > 0 ? '조건 추가 검색' : 'AI 추천받기'}
            </>
          )}
        </button>
      </form>

      {/* 처음 사용 시 빠른 예시 질문 칩 */}
      {history.length === 0 && !isLoading && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-500 mr-0.5">눌러서 바로 검색:</span>
          {EXAMPLE_QUERIES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => {
                setQuery(example);
                void runAiSearch(example, []);
              }}
              className="rounded-2xl border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800 transition text-left"
            >
              “{example}”
            </button>
          ))}
        </div>
      )}

      {/* 음성/API 오류 알림 */}
      {(voiceError || apiError) && (
        <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{voiceError || apiError}</span>
        </div>
      )}

      {/* AI 추천 결과 카드 목록 + 연속 추가 검색 제안 */}
      {result && isExpanded && (
        <div className="space-y-3 pt-1">
          <div className="rounded-2xl border border-sky-200 bg-white px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 leading-relaxed">
            <span className="font-bold text-sky-700 mr-1.5">AI 분석 요약:</span>
            {result.answerSummary}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {result.recommendations.map((item: PersonalAiRecommendation, idx: number) => {
              const assetMeta = getPersonalAssetMeta(item.assetType);
              return (
                <div
                  key={`${item.region}-${idx}`}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm hover:border-sky-300 transition space-y-2.5"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span className="inline-flex items-center rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                            {assetMeta.emoji} {assetMeta.label}
                          </span>
                          <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                            {getTxLabel(item.transactionType)}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                            <ShieldCheck className="h-3 w-3" />
                            실측 {item.verifiedCount}/4종
                          </span>
                        </div>
                        <h3 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-1">
                          <MapPin className="h-4 w-4 text-sky-600 shrink-0" />
                          {item.region}
                        </h3>
                      </div>

                      <div className="shrink-0 rounded-xl bg-sky-600 px-2.5 py-1 text-center text-white">
                        <div className="text-[10px] font-medium opacity-90">현재 → 5년뒤</div>
                        <div className="text-xs sm:text-sm font-extrabold tabular-nums">
                          {Math.round(item.estimatedScore)} → {Math.round(item.futureScore5Y || item.estimatedScore)}점
                        </div>
                      </div>
                    </div>

                    <div className="text-xs font-bold text-sky-800 bg-sky-50/70 rounded-xl px-2.5 py-1.5">
                      예상 가격대: {item.priceRange}
                    </div>

                    {item.dataEvidence && item.dataEvidence.length > 0 && (
                      <div className="rounded-xl border border-sky-200/80 bg-sky-50/50 px-2.5 py-1.5 space-y-1">
                        <div className="text-[10px] font-extrabold text-sky-800">
                          공적 데이터(과거·실거래·미래지표) 실측 근거
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {item.dataEvidence.map((ev, evIdx) => (
                            <span
                              key={`${ev}-${evIdx}`}
                              className="rounded-md bg-white border border-sky-200 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800"
                            >
                              {ev}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-1">
                      {item.matchBadges.map((badge, bIdx) => (
                        <span
                          key={`${badge}-${bIdx}`}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
                        >
                          ✓ {badge}
                        </span>
                      ))}
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed">{item.reason}</p>
                    <p className="text-[11px] text-amber-700 bg-amber-50/80 rounded-lg px-2.5 py-1.5">
                      ⚠️ 체크포인트: {item.caution}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectRegion(item.region, item.assetType, item.transactionType)}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-sky-700 transition"
                  >
                    이 동네·상권 실데이터 검증
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* 후속 연속 추가 검색 원클릭 칩 */}
          {result.followUpSuggestions && result.followUpSuggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-bold text-sky-700">이어서 더 좁혀보기:</span>
              {result.followUpSuggestions.map((followUp) => (
                <button
                  key={followUp}
                  type="button"
                  disabled={isLoading}
                  onClick={() => void runAiSearch(followUp)}
                  className="rounded-full border border-sky-200 bg-white px-3 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-50 disabled:opacity-50 transition"
                >
                  + {followUp}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
