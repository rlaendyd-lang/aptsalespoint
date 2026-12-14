'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  Hand,
  Home,
  Lightbulb,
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
  userMode?: 'personal' | 'pro';
}

interface PersonalGuideStep {
  id: number;
  title: string;
  shortTitle: string;
  summary: string;
  bullets: Array<{ label: string; desc: string }>;
  tip: string;
}

const PERSONAL_GUIDE_STEPS: PersonalGuideStep[] = [
  {
    id: 1,
    title: '1단계 · 랜드 인사이트(개인용)는 무엇을 해주는 곳인가요?',
    shortTitle: '1. 사이트 소개',
    summary:
      '네이버부동산·호갱노노처럼 집주인 호가나 중개 광고를 보여주는 곳이 아니라, 공적 데이터로 "이 동네·상권이 정말 안전하고 살기 좋은지, 가성비가 맞는지" 점수로 검증해 주는 AI입니다.',
    bullets: [
      {
        label: '국토부 실거래가 · 과거 청약 DB',
        desc: '실제 거래된 가격과 과거 청약 경쟁률을 바탕으로 거품 여부를 따져줍니다.',
      },
      {
        label: '학군 · 전세안전 · 공매/경매',
        desc: '초중고 통학·학원가와 깡통전세 위험, 실제 입찰 가능한 온비드 공매 물건까지 한 번에 확인합니다.',
      },
      {
        label: '보수적 100점 & 5·10년 미래 점수',
        desc: '실측 호재가 확인될 때만 미래 점수가 오르며, 데이터가 부족하면 감점해 안전하게 판단합니다.',
      },
    ],
    tip: '꿀팁: 호가 매물에 현혹되지 않고 동네·상권의 진짜 안전성과 적정 가격을 먼저 검증할 때 쓰시면 가장 좋습니다.',
  },
  {
    id: 2,
    title: '2단계 · 내 조건으로 시작하는 3가지 쉬운 방법',
    shortTitle: '2. 시작하기',
    summary:
      '첫 화면에서 내 상황에 맞는 가장 편한 방법 하나만 골라 바로 시작하세요.',
    bullets: [
      {
        label: '① AI 맞춤 검색 (마이크 · 글)',
        desc: '"가족 5명, 예산 8억 서울 역세권·초중고 도보권 동네"처럼 말하거나 적으면 AI가 실측 검증된 동네 4곳을 추천합니다. 결과 아래에 추가 조건을 이어서 계속 좁힐 수 있어요.',
      },
      {
        label: '② 3단계 스무고개',
        desc: '아파트·상가·토지 등 원하는 유형과 거래방식, 연봉·현금 예산을 순서대로 누르면 딱 맞는 추천 지역과 체크리스트로 연결됩니다.',
      },
      {
        label: '③ 맨 위 동네 검색창',
        desc: '이미 보고 있는 동네(예: 노원구 상계동, 강남구 개포동)가 있다면 바로 입력해 100점 정밀 검증을 시작하세요.',
      },
    ],
    tip: '꿀팁: 동네를 분석한 뒤에는 상단의 [유형·거래방식 바]에서 다른 부동산을 누르기만 해도 위 버튼을 다시 누를 필요 없이 즉시 재분석됩니다.',
  },
  {
    id: 3,
    title: '3단계 · 6개 핵심 탭 활용법 (순서대로 보기)',
    shortTitle: '3. 6개 탭',
    summary:
      '동네를 검색하면 아래 6개 탭에 필요한 모든 정보가 순서대로 정리됩니다.',
    bullets: [
      {
        label: '① 우리동네 · ② 학군·생활',
        desc: '종합 점수, 위험 신호등, 우리 가족 맞춤 교육 점수판(입시·예체능·AI교육)과 초중고·교통·공매 상세 근거를 봅니다.',
      },
      {
        label: '③ 집값·대출 (수익·대출)',
        desc: '내 연봉·현금으로 대출이 얼마까지 나오는지, 한 달 원리금은 얼마인지, 가격을 낮추면 점수가 어떻게 바뀌는지 시뮬레이션합니다.',
      },
      {
        label: '④ 청약·분양 / 공매·체크 · ⑤ 지도·미래 · ⑥ 찜한동네',
        desc: '청약 가점·줍줍, 계약 전 체크리스트, 위성지도·3D 햇빛, 저장한 동네 비교와 PDF 저장까지 한 번에 해결합니다.',
      },
    ],
    tip: '꿀팁: 화면 맨 아래 [다음 · ·· 보기] 파란 버튼을 누르면 1번부터 6번 탭까지 순서대로 편하게 넘어가며 볼 수 있습니다.',
  },
  {
    id: 4,
    title: '4단계 · 상가·오피스텔·빌라·토지 보는 법',
    shortTitle: '4. 상가·토지',
    summary:
      '아파트 외 부동산을 선택하면 계산기와 체크리스트가 그 자산에 맞게 자동으로 바뀝니다.',
    bullets: [
      {
        label: '상가: 건물주(매입) vs 가게 창업(임대·월세)',
        desc: '[매매·매입]은 상가 사서 월세 받을 때 수익률·은행 대출(RTI)을, [임대·월세]는 가게 얻어 장사할 때 환산보증금·월 매출 기준을 계산해 줍니다.',
      },
      {
        label: '빌라 · 오피스텔 전세안전',
        desc: '국토부 실측 전세가율을 바탕으로 전세보증보험(HUG 공시가 126%) 안전 여부와 위반건축물 주의사항을 점검합니다.',
      },
      {
        label: '개인 토지 매입',
        desc: '공시지가 대비 몇 배인지, 맹지(길 없는 땅)와 개발제한 규제에 걸리지 않는지, 농지(3.4%)·대지(4.6%) 취득세까지 바로 계산합니다.',
      },
    ],
    tip: '꿀팁: [지도·미래] 탭에서 위성지도를 켜고 땅을 직접 터치하면 해당 지번의 공시지가와 용도지역이 바로 열립니다.',
  },
  {
    id: 5,
    title: '5단계 · 일반분양 vs 공공분양 청약 & 공매 물건 찾기',
    shortTitle: '5. 청약·공매',
    summary:
      '청약과 공매도 내 조건에 맞춰 틀리지 않게 구분해서 확인하세요.',
    bullets: [
      {
        label: '일반분양(민영) vs 공공분양(국민·뉴:홈) 분리 계산',
        desc: '일반분양은 84점 가점제로, 공공분양은 청약저축 납입인정총액 순위와 소득(120%)·자산 기준으로 각각 정확히 판정합니다.',
      },
      {
        label: '실시간 분양예정 · 무순위(줍줍) 레이더',
        desc: '원하는 권역 버튼을 누르면 청약홈 실공고와 분양 예정 단지를 즉시 불러와 내 조건에 맞는 추천 전형을 알려줍니다.',
      },
      {
        label: '실제 공매 물건 확인',
        desc: '[지도·미래] 탭에서 [공매핀]을 켜면 지도에 주황색 핀으로 실제 온비드 공매 물건의 감정가·최저입찰가가 뜹니다.',
      },
    ],
    tip: '꿀팁: 찜해 둔 동네들은 [찜한동네] 탭에서 최고 점수 비교와 메모 저장 후 PDF 보고서로 가족과 바로 공유할 수 있습니다.',
  },
];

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
      '상단 [지도·수익] 탭에서 항공위성·지적선·용도지역도·공매핀을 켜고 끄실 수 있습니다. 지도 위 원하는 땅을 터치하면 넓이·땅값·규제와 건물 정보까지 즉시 뜹니다.',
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

export default function VideoGuideModal({
  isOpen,
  onClose,
  userMode = 'pro',
}: VideoGuideModalProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [guideTab, setGuideTab] = useState<'personal' | 'pro'>(userMode);
  const [personalStepIdx, setPersonalStepIdx] = useState(0);
  const [chapterIdx, setChapterIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [hotspotIdx, setHotspotIdx] = useState(0);

  const chapter = GUIDE_CHAPTERS[chapterIdx];
  const personalStep = PERSONAL_GUIDE_STEPS[personalStepIdx];

  // 모달 열릴 때 현재 사용자 모드에 맞춰 사용법 탭 기본 선택 / 닫힐 때 오디오 정지
  useEffect(() => {
    if (isOpen) {
      setGuideTab(userMode);
    } else {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      setIsPlaying(false);
      setProgress(0);
      setCurrentTime(0);
      setChapterIdx(0);
      setPersonalStepIdx(0);
    }
  }, [isOpen, userMode]);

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
        {/* 헤더 + 개인용/기업용 사용법 전환 탭 */}
        <div className="border-b border-slate-200 bg-white px-4 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                {guideTab === 'personal'
                  ? '랜드 인사이트 · 일반 개인용 사용법'
                  : '랜드 인사이트 · 기업·개발자용 음성 동영상 사용법'}
              </h2>
              <p className="text-xs text-slate-600">
                {guideTab === 'personal'
                  ? '어려운 용어 없이 5단계만 따라 하면 동네·상권·청약·공매 검증을 바로 끝낼 수 있습니다'
                  : '핵심 기능과 사용 순서를 안내 영상으로 쉽게 확인해 보세요'}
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

          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                if (audioRef.current) audioRef.current.pause();
                setIsPlaying(false);
                setGuideTab('personal');
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-extrabold transition ${
                guideTab === 'personal'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Home className="h-3.5 w-3.5" />
              개인용 사용법 (쉬운 5단계)
            </button>
            <button
              type="button"
              onClick={() => setGuideTab('pro')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-extrabold transition ${
                guideTab === 'pro'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              기업·개발자용 사용법 (영상)
            </button>
          </div>
        </div>

        {/* 개인용 사용법 본문 */}
        {guideTab === 'personal' ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {/* 상단 5단계 이동 버튼 */}
            <div className="grid grid-cols-5 gap-1">
              {PERSONAL_GUIDE_STEPS.map((st, idx) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setPersonalStepIdx(idx)}
                  className={`rounded-xl border px-1.5 py-2 text-center text-[11px] font-extrabold transition ${
                    personalStepIdx === idx
                      ? 'border-sky-600 bg-sky-600 text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-sky-300'
                  }`}
                >
                  {st.shortTitle}
                </button>
              ))}
            </div>

            {/* 현재 단계 상세 카드 */}
            <div className="rounded-2xl border border-sky-200 bg-white p-4 sm:p-5 shadow-sm space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-[11px] font-extrabold text-sky-700">
                  {personalStepIdx + 1} / {PERSONAL_GUIDE_STEPS.length}단계
                </span>
              </div>

              <h3 className="text-base sm:text-lg font-black text-slate-900">
                {personalStep.title}
              </h3>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                {personalStep.summary}
              </p>

              <div className="space-y-2">
                {personalStep.bullets.map((b) => (
                  <div
                    key={b.label}
                    className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-1"
                  >
                    <p className="text-xs sm:text-sm font-extrabold text-sky-800">{b.label}</p>
                    <p className="text-xs text-slate-600 leading-relaxed">{b.desc}</p>
                  </div>
                ))}
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5 text-xs font-bold text-amber-900">
                <Lightbulb className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{personalStep.tip}</span>
              </div>
            </div>

            {/* 이전 / 다음 단계 버튼 */}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={personalStepIdx === 0}
                onClick={() => setPersonalStepIdx((p) => Math.max(0, p - 1))}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-extrabold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                이전 단계
              </button>

              {personalStepIdx < PERSONAL_GUIDE_STEPS.length - 1 ? (
                <button
                  type="button"
                  onClick={() =>
                    setPersonalStepIdx((p) => Math.min(PERSONAL_GUIDE_STEPS.length - 1, p + 1))
                  }
                  className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-sky-500 shadow-sm"
                >
                  다음 단계
                  <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-sky-500 shadow-sm"
                >
                  사용법 닫고 바로 시작하기
                </button>
              )}
            </div>
          </div>
        ) : (
        <>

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
        </>
        )}
      </div>
    </div>
  );
}
