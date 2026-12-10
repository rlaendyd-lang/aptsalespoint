'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Hand,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

interface VideoGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface GuideChapter {
  id: number;
  title: string;
  shortTitle: string;
  imageSrc: string;
  audioSrc: string;
  subtitle: string;
  keyTip: string;
  /** 화면 위 포인터가 순서대로 가리킬 좌표 (%) */
  hotspots: Array<{ x: number; y: number; label: string }>;
}

const GUIDE_CHAPTERS: GuideChapter[] = [
  {
    id: 1,
    title: '1장 · 부동산 유형 고르고 동네·지번 검색하기',
    shortTitle: '1. 유형·검색',
    imageSrc: '/guide/scene-1.png',
    audioSrc: '/guide/guide-1.m4a',
    subtitle:
      '먼저 위에서 대단지 아파트, 오피스텔, 상가, 공장 등 찾으시는 유형을 고르세요. 동네 이름과 오른쪽 작은 칸에 지번까지 함께 적으면 지적도 도면과 순이익까지 한 번에 열립니다.',
    keyTip: '꿀팁: 지번까지 입력해야 실제 내 땅 모양과 예상 순이익이 열립니다!',
    hotspots: [
      { x: 35, y: 15, label: '부동산 유형 선택' },
      { x: 55, y: 27, label: '동네·지번 입력' },
      { x: 82, y: 27, label: '4장 가설계·수지 확인' },
    ],
  },
  {
    id: 2,
    title: '2장 · 유망 개발 후보지 추천 & 이장님·부동산 연결',
    shortTitle: '2. 후보지·연락처',
    imageSrc: '/guide/scene-2.png',
    audioSrc: '/guide/guide-2.m4a',
    subtitle:
      '막막할 땐 초록색 유망 개발 후보지 추천을 눌러보세요. 남이 개발 중이거나 그린벨트 등 개발 불가 땅은 자동으로 빼고 5년 뒤 80점+ 알짜 땅만 골라줍니다. 전화번호를 누르면 바로 연결됩니다.',
    keyTip: '꿀팁: 초록색 전화 버튼을 누르면 인근 부동산·면사무소로 바로 연결됩니다!',
    hotspots: [
      { x: 30, y: 22, label: '5년·10년 유망 후보지' },
      { x: 65, y: 55, label: '개발불가·기개발 자동 제외' },
      { x: 50, y: 82, label: '인근 부동산·이장님 바로 전화' },
    ],
  },
  {
    id: 3,
    title: '3장 · 지적도 터치 필지 합치기 & 추천 1·2·3안',
    shortTitle: '3. 필지 합치기',
    imageSrc: '/guide/scene-3.png',
    audioSrc: '/guide/guide-3.m4a',
    subtitle:
      '추천 후보지에서 정밀 점수 보기를 누르고 4장으로 오시면 추천 1·2·3안이 나옵니다. 도면 위 회색 땅을 손가락으로 누르면 내 땅으로 합쳐지고, 붉은 점선(도로·하천)은 피해서 고르시면 됩니다.',
    keyTip: '꿀팁: 다 고른 뒤 오른쪽 위 [합필 지번 주소 전체 복사]를 눌러 챙기세요!',
    hotspots: [
      { x: 45, y: 28, label: '추천 1·2·3안 선택' },
      { x: 48, y: 58, label: '회색 필지 터치로 합치기' },
      { x: 84, y: 84, label: '합필 지번 주소 전체 복사' },
    ],
  },
  {
    id: 4,
    title: '4장 · 자동 심의 주차(1.18대) & 예상 순이익 계산',
    shortTitle: '4. 주차·순이익',
    imageSrc: '/guide/scene-4.jpg',
    audioSrc: '/guide/guide-4.m4a',
    subtitle:
      '도면 아래에서는 법정 기준과 지자체 조례, 평형 구성을 반영해 1.18대 같은 주차 대수가 자동 계산됩니다. 예상 분양가와 땅값을 직접 입력해 보시면 예상 순이익과 사업성 판정이 즉시 바뀝니다.',
    keyTip: '꿀팁: 평형 구성 버튼이나 숫자를 직접 고쳐 사업성을 시험해 보세요!',
    hotspots: [
      { x: 25, y: 38, label: '기부채납 비율 조절' },
      { x: 82, y: 56, label: '자동 심의 주차대수 확인' },
      { x: 50, y: 84, label: '땅값·분양가 입력 → 순이익' },
    ],
  },
  {
    id: 5,
    title: '5장 · 1~4장 순서대로 보기 · 내 보고서 저장 · 인쇄',
    shortTitle: '5. 저장·인쇄',
    imageSrc: '/guide/scene-5.png',
    audioSrc: '/guide/guide-5.m4a',
    subtitle:
      '위쪽 1장부터 4장까지 버튼을 누르면 종합 점수, 시세 근거, 20년 예측, 가설계 도면을 물 흐르듯 보실 수 있습니다. 내 보고서에 저장해 두면 점수 변동을 추적하고 종이 인쇄도 가능합니다.',
    keyTip: '꿀팁: 내 보고서와 카톡 즐겨찾기로 언제든 1초 만에 다시 열어보세요!',
    hotspots: [
      { x: 50, y: 24, label: '1장~4장 챕터별 이동' },
      { x: 25, y: 55, label: '내 보고서 저장·비교' },
      { x: 75, y: 55, label: '종이 보고서 인쇄하기' },
    ],
  },
];

export default function VideoGuideModal({ isOpen, onClose }: VideoGuideModalProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [chapterIdx, setChapterIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [hotspotIdx, setHotspotIdx] = useState(0);

  const chapter = GUIDE_CHAPTERS[chapterIdx];

  // 모달 닫힐 때 오디오 정지 및 초기화
  useEffect(() => {
    if (!isOpen) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      setIsPlaying(false);
      setProgress(0);
      setCurrentTime(0);
      setChapterIdx(0);
    }
  }, [isOpen]);

  // 재생 중 4초마다 포인터 위치 순환 (프로그램을 순서대로 짚어주는 연출)
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setHotspotIdx((prev) => (prev + 1) % chapter.hotspots.length);
    }, 3800);
    return () => window.clearInterval(timer);
  }, [isPlaying, chapter.hotspots.length]);

  const playChapter = useCallback(
    (idx: number) => {
      setChapterIdx(idx);
      setHotspotIdx(0);
      setProgress(0);
      setCurrentTime(0);
      setIsPlaying(true);
      window.setTimeout(() => {
        if (audioRef.current) {
          audioRef.current.currentTime = 0;
          audioRef.current.play().catch(() => {
            setIsPlaying(false);
          });
        }
      }, 60);
    },
    []
  );

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().catch(() => {});
      setIsPlaying(true);
    }
  };

  const handleEnded = () => {
    if (chapterIdx < GUIDE_CHAPTERS.length - 1) {
      playChapter(chapterIdx + 1);
    } else {
      setIsPlaying(false);
      setProgress(100);
    }
  };

  const handleSeek = (pct: number) => {
    if (!audioRef.current || !duration) return;
    const target = (pct / 100) * duration;
    audioRef.current.currentTime = target;
    setCurrentTime(target);
    setProgress(pct);
  };

  const formatSec = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  if (!isOpen) return null;

  const activeHotspot = chapter.hotspots[hotspotIdx % chapter.hotspots.length];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="랜드 인사이트 동영상 사용법"
    >
      <div className="w-full max-w-3xl rounded-2xl border border-[#475569] bg-[#0F172A] shadow-2xl overflow-hidden flex flex-col max-h-[94dvh]">
        {/* 헤더 */}
        <div className="flex items-center justify-between gap-3 border-b border-[#334155] bg-[#1E293B] px-4 py-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-white">
              랜드 인사이트 · 음성 동영상 사용법 (TTS Pro)
            </h2>
            <p className="text-xs text-slate-300">
              어르신이 놓치기 쉬운 핵심 기능을 아나운서 목소리로 직접 보여드립니다
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-xl border border-[#475569] bg-[#0F172A] p-2 text-slate-300 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 숨겨진 Pro TTS 오디오 엘리먼트 */}
        <audio
          ref={audioRef}
          src={chapter.audioSrc}
          muted={isMuted}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
          onTimeUpdate={(e) => {
            const cur = e.currentTarget.currentTime;
            const dur = e.currentTarget.duration || 1;
            setCurrentTime(cur);
            setDuration(dur);
            setProgress(Math.min(100, (cur / dur) * 100));
          }}
          onEnded={handleEnded}
        />

        {/* 본문 스크롤 */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
          {/* 동영상 스크린 영역 */}
          <div className="relative w-full h-[280px] sm:h-[380px] rounded-2xl border border-[#334155] bg-[#020617] overflow-hidden select-none">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={chapter.id}
              src={chapter.imageSrc}
              alt={chapter.title}
              className={`w-full h-full object-contain transition-transform duration-[4000ms] ease-in-out ${
                isPlaying ? 'scale-[1.03]' : 'scale-100'
              }`}
            />

            {/* 상단 챕터 배지 */}
            <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
              <span className="rounded-lg bg-slate-950/85 border border-emerald-400/50 px-3 py-1 text-xs sm:text-sm font-extrabold text-emerald-300 shadow">
                {chapter.title}
              </span>
              <span className="rounded-lg bg-slate-950/85 border border-slate-600 px-2.5 py-1 text-xs font-bold text-slate-200 tabular-nums">
                {chapterIdx + 1} / {GUIDE_CHAPTERS.length}
              </span>
            </div>

            {/* 움직이는 손가락 포인터 + 하이라이트 링 */}
            {isPlaying && activeHotspot && (
              <div
                className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-700 ease-out pointer-events-none flex flex-col items-center gap-1"
                style={{ left: `${activeHotspot.x}%`, top: `${activeHotspot.y}%` }}
              >
                <div className="relative flex items-center justify-center">
                  <span className="absolute h-12 w-12 rounded-full bg-amber-400/40 animate-ping" />
                  <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-amber-500 text-slate-950 shadow-lg border-2 border-white">
                    <Hand className="h-4 w-4" />
                  </span>
                </div>
                <span className="rounded-lg bg-amber-500 px-2.5 py-0.5 text-[11px] font-extrabold text-slate-950 shadow-md whitespace-nowrap">
                  {activeHotspot.label}
                </span>
              </div>
            )}

            {/* 재생 전 큰 중앙 시작 버튼 */}
            {!isPlaying && (
              <button
                type="button"
                onClick={togglePlay}
                className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/55 hover:bg-slate-950/45 transition group"
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 text-slate-950 shadow-xl group-hover:scale-105 transition">
                  <Play className="h-8 w-8 ml-1 fill-current" />
                </span>
                <span className="rounded-xl bg-slate-950/90 border border-emerald-400/50 px-4 py-1.5 text-sm sm:text-base font-extrabold text-white">
                  누르시면 목소리와 화면이 함께 재생됩니다
                </span>
              </button>
            )}

            {/* 하단 큰 자막 바 */}
            <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/95 via-black/80 to-transparent px-4 pt-8 pb-3 pointer-events-none">
              <p className="text-sm sm:text-base font-bold text-white leading-snug text-center drop-shadow">
                {chapter.subtitle}
              </p>
            </div>
          </div>

          {/* 핵심 꿀팁 배너 */}
          <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-amber-200">
            💡 {chapter.keyTip}
          </div>

          {/* 동영상 재생 컨트롤 & 타임라인 */}
          <div className="rounded-xl border border-[#334155] bg-[#1E293B] p-3 space-y-2.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-300 tabular-nums w-10">
                {formatSec(currentTime)}
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={progress}
                onChange={(e) => handleSeek(Number(e.target.value))}
                className="flex-1 h-2 rounded-lg bg-slate-700 cursor-pointer accent-emerald-500"
                aria-label="재생 위치"
              />
              <span className="text-xs font-bold text-slate-400 tabular-nums w-10 text-right">
                {formatSec(duration)}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => playChapter(Math.max(0, chapterIdx - 1))}
                  disabled={chapterIdx === 0}
                  className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-[#475569] bg-[#0F172A] px-3 py-1.5 text-xs font-bold text-slate-200 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  이전 장
                </button>
                <button
                  type="button"
                  onClick={togglePlay}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-1.5 text-xs sm:text-sm font-extrabold text-slate-950 hover:bg-emerald-400"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-4 w-4" />
                      <span>일시정지</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current" />
                      <span>재생하기</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    playChapter(Math.min(GUIDE_CHAPTERS.length - 1, chapterIdx + 1))
                  }
                  disabled={chapterIdx === GUIDE_CHAPTERS.length - 1}
                  className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-[#475569] bg-[#0F172A] px-3 py-1.5 text-xs font-bold text-slate-200 disabled:opacity-40"
                >
                  다음 장
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => playChapter(0)}
                  className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-[#475569] bg-[#0F172A] px-2.5 py-1.5 text-xs font-bold text-slate-300 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  처음부터
                </button>
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  aria-label={isMuted ? '소리 켜기' : '음소거'}
                  className="min-h-[40px] rounded-xl border border-[#475569] bg-[#0F172A] p-2 text-slate-200 hover:text-white"
                >
                  {isMuted ? (
                    <VolumeX className="h-4 w-4 text-rose-400" />
                  ) : (
                    <Volume2 className="h-4 w-4 text-emerald-400" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* 1~5장 바로가기 버튼 */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
            {GUIDE_CHAPTERS.map((c, idx) => {
              const active = idx === chapterIdx;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => playChapter(idx)}
                  className={`min-h-[42px] rounded-xl border px-2 py-2 text-xs font-extrabold transition ${
                    active
                      ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                      : 'border-[#334155] bg-[#1E293B] text-slate-200 hover:border-slate-500'
                  }`}
                >
                  {c.shortTitle}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
