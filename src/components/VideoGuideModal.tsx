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
    title: '1장 · 유형 고르고 동네·지번 검색 & 요약 보기',
    shortTitle: '1. 유형·검색',
    imageSrc: '/guide/scene-1.png',
    audioSrc: '/guide/guide-1.m4a',
    subtitle:
      '먼저 위에서 아파트, 빌라, 상가, 공장 등 원하시는 유형을 고르세요. 검색창에 동네를 입력하고 [상세 지번 추가]를 눌러 지번까지 적으면, 요약 점수와 5·10년 전망이 한눈에 펼쳐집니다.',
    keyTip: '꿀팁: 지번까지 입력해야 실제 내 땅 모양과 예상 순이익이 열립니다!',
    hotspots: [
      { x: 45, y: 27, label: '9대 부동산 유형 선택' },
      { x: 45, y: 14, label: '동네·상세 지번 입력' },
      { x: 50, y: 62, label: '종합 점수 · 5/10년 전망' },
    ],
  },
  {
    id: 2,
    title: '2장 · 실거래·공매 최저가율 근거 & 20년 전망',
    shortTitle: '2. 근거·전망',
    imageSrc: '/guide/scene-2.png',
    audioSrc: '/guide/guide-2.m4a',
    subtitle:
      '하단 [근거] 탭에서는 실거래 시세·전세가율·온비드 공매 최저가율·용도지역을 바로 보고, 궁금한 항목만 터치해 펼칠 수 있습니다. [전망] 탭에서는 20년 가치 변화 차트를 확인하세요.',
    keyTip: '꿀팁: 보고 싶은 상세 항목만 터치해 깔끔하게 펼쳐보세요!',
    hotspots: [
      { x: 35, y: 26, label: '4대 핵심 지표 요약' },
      { x: 50, y: 52, label: '터치해 상세 근거 펼치기' },
      { x: 50, y: 92, label: '하단 5개 탭 즉시 이동' },
    ],
  },
  {
    id: 3,
    title: '3장 · 유망 개발 후보지 추천 & 이장님·부동산 연결',
    shortTitle: '3. 후보지 추천',
    imageSrc: '/guide/scene-3.png',
    audioSrc: '/guide/guide-3.m4a',
    subtitle:
      '어느 동네가 좋을지 막막할 때는 상단 [후보지 추천]을 눌러보세요. 남이 개발 중이거나 개발이 불가능한 땅은 자동으로 빼고 알짜 후보지를 골라주며, 시골은 이장님·부동산 전화도 바로 연결됩니다.',
    keyTip: '꿀팁: 시골 후보지는 전화 버튼을 누르면 바로 통화 연결됩니다!',
    hotspots: [
      { x: 50, y: 22, label: '유형별 유망 후보지 조건' },
      { x: 50, y: 55, label: '지역·조건 선택' },
      { x: 50, y: 82, label: '알짜 후보지 · 연락처 확인' },
    ],
  },
  {
    id: 4,
    title: '4장 · 실시간 위성·지적도 탐색 & 건물 정보 조회',
    shortTitle: '4. 위성·지적도',
    imageSrc: '/guide/scene-4.png',
    audioSrc: '/guide/guide-4.m4a',
    subtitle:
      '하단 [지도·수지] 탭에서 항공위성·지적편집선·용도지역도·공매핀을 켜고 끄실 수 있습니다. 지도 위 원하는 땅을 터치하면 면적·공시지가·용도지역과 건축물대장 정보까지 즉시 뜹니다.',
    keyTip: '꿀팁: [이 지번 정밀 분석하기]를 누르면 해당 땅으로 바로 분석됩니다!',
    hotspots: [
      { x: 55, y: 24, label: '위성 · 지적도 · 공매핀 전환' },
      { x: 50, y: 42, label: '지도 위 필지 터치' },
      { x: 50, y: 74, label: '공시지가 · 건축물대장 확인' },
    ],
  },
  {
    id: 5,
    title: '5장 · 지적도 합필 가설계 · 주차 · 사업수지 시뮬레이터',
    shortTitle: '5. 가설계·수지',
    imageSrc: '/guide/scene-5.png',
    audioSrc: '/guide/guide-5.m4a',
    subtitle:
      '지도 아래로 내리면 내 땅 모양 그대로 가설계 도면과 주변 필지 터치 합필, 자동 심의 주차대수가 계산됩니다. 땅값과 목표 분양가 슬라이더를 움직여 예상 순이익과 점수 변화를 시험해 보세요.',
    keyTip: '꿀팁: 슬라이더를 움직이면 위쪽 실시간 예상 점수가 즉시 바뀝니다!',
    hotspots: [
      { x: 50, y: 26, label: '지번 입력 → 가설계 열기' },
      { x: 50, y: 45, label: '실시간 예상 점수 확인' },
      { x: 50, y: 66, label: '목표 분양가 · 가중치 조절' },
    ],
  },
  {
    id: 6,
    title: '6장 · 5번째 [관심지역] 탭 · 현장 메모 · PDF 공유',
    shortTitle: '6. 관심지역',
    imageSrc: '/guide/scene-6.png',
    audioSrc: '/guide/guide-6.m4a',
    subtitle:
      '마지막 다섯 번째 [관심지역] 탭에서는 저장해 둔 동네를 한눈에 비교하고 삭제할 수 있습니다. 동네별 현장 메모 저장, 분석 바로 이동, 일일 추적 보고서와 PDF 보고서 저장·카톡 공유까지 한곳에서 이용하세요.',
    keyTip: '꿀팁: 동네마다 현장 호가나 지주 메모를 적어두고 카톡 공유(PDF)로 전체 보고서를 바로 보내 보세요!',
    hotspots: [
      { x: 50, y: 22, label: '저장 지역 수 · 최고 점수 비교' },
      { x: 50, y: 52, label: '현장 메모 · 분석 보기 · 삭제' },
      { x: 86, y: 92, label: '하단 [관심지역] 5번째 탭' },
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

  // 스마트폰 홈 화면 이동 등 백그라운드 전환 시 가이드 재생 자동 일시정지
  useEffect(() => {
    const pauseOnBackground = () => {
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
      setIsPlaying(false);
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') pauseOnBackground();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('app:enter-background', pauseOnBackground);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('app:enter-background', pauseOnBackground);
    };
  }, []);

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
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="랜드 인사이트 동영상 사용법"
    >
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-slate-50 shadow-2xl overflow-hidden flex flex-col max-h-[94dvh]">
        {/* 헤더 */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
              랜드 인사이트 · 음성 동영상 사용법
            </h2>
            <p className="text-xs text-slate-600">
              핵심 기능과 사용 순서를 안내 영상으로 쉽게 확인해 보세요
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:text-slate-900"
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
          <div className="relative w-full h-[320px] sm:h-[420px] rounded-2xl border border-slate-200 bg-slate-100 overflow-hidden select-none">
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
              <span className="rounded-lg bg-slate-100/85 border border-emerald-200 px-3 py-1 text-xs sm:text-sm font-extrabold text-emerald-700 shadow">
                {chapter.title}
              </span>
              <span className="shrink-0 whitespace-nowrap rounded-lg bg-slate-100/90 border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-800 tabular-nums">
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
                className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-100/20 hover:bg-slate-100/10 transition group"
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500 text-slate-950 shadow-xl group-hover:scale-105 transition">
                  <Play className="h-8 w-8 ml-1 fill-current" />
                </span>
                <span className="rounded-xl bg-white/95 border border-emerald-200 px-4 py-1.5 text-sm sm:text-base font-extrabold text-slate-900 shadow-lg">
                  눌러서 안내 영상 보기
                </span>
              </button>
            )}

            {/* 하단 큰 자막 바 */}
            <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-slate-950/95 via-slate-900/85 to-transparent px-4 pt-10 pb-3 pointer-events-none">
              <p className="text-xs sm:text-sm font-bold text-white leading-snug text-center drop-shadow">
                {chapter.subtitle}
              </p>
            </div>
          </div>

          {/* 핵심 꿀팁 배너 */}
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-amber-800">
            💡 {chapter.keyTip}
          </div>

          {/* 동영상 재생 컨트롤 & 타임라인 */}
          <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-600 tabular-nums w-10">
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
              <span className="text-xs font-bold text-slate-500 tabular-nums w-10 text-right">
                {formatSec(duration)}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => playChapter(Math.max(0, chapterIdx - 1))}
                  disabled={chapterIdx === 0}
                  className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 disabled:opacity-40"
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
                  className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 disabled:opacity-40"
                >
                  다음 장
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => playChapter(0)}
                  className="min-h-[40px] inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:text-slate-900"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  처음부터
                </button>
                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  aria-label={isMuted ? '소리 켜기' : '음소거'}
                  className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-800 hover:text-slate-900"
                >
                  {isMuted ? (
                    <VolumeX className="h-4 w-4 text-rose-600" />
                  ) : (
                    <Volume2 className="h-4 w-4 text-emerald-600" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* 1~6장 바로가기 버튼 */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
            {GUIDE_CHAPTERS.map((c, idx) => {
              const active = idx === chapterIdx;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => playChapter(idx)}
                  className={`min-h-[42px] rounded-xl border px-2 py-2 text-xs font-extrabold transition ${
                    active
                      ? 'border-emerald-500 bg-emerald-600 text-white'
                      : 'border-slate-200 bg-white text-slate-800 hover:border-slate-400'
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
