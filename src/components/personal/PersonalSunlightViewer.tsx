'use client';

import { useState } from 'react';
import { Sun } from 'lucide-react';
import Mini3DAssetPreview from '@/components/Mini3DAssetPreview';
import { PropertyType } from '@/types/analysis';

interface PersonalSunlightViewerProps {
  propertyType?: PropertyType;
}

const TIME_SLOTS = [
  { id: 'morning', label: '오전 9시', desc: '동향·남동향 거실에 아침 햇살이 깊게 들어오는 시간입니다.' },
  { id: 'noon', label: '정오 12시', desc: '남향 기준 가장 햇빛이 잘 들며 겨울철 난방비 절감 효과가 큽니다.' },
  { id: 'afternoon', label: '오후 4시', desc: '서향·남서향 집이 따뜻하고 채광이 오래 유지되는 시간대입니다.' },
];

/**
 * 일반 개인용 모드 전용: 3D 건물 에셋 기반 햇빛(채광) 방향 미리보기
 */
export default function PersonalSunlightViewer({
  propertyType = 'apt_large',
}: PersonalSunlightViewerProps) {
  const [slotIdx, setSlotIdx] = useState(1);
  const current = TIME_SLOTS[slotIdx];
  const isLandOrCommercial = propertyType === 'land' || propertyType === 'commercial';
  const modelPath =
    propertyType === 'commercial'
      ? '/models/commercial.glb'
      : propertyType === 'officetel'
      ? '/models/officetel.glb'
      : '/models/apartment.glb';

  return (
    <section className="rounded-3xl border border-sky-200/80 bg-white p-4 sm:p-5 shadow-[0_6px_24px_rgba(2,132,199,0.06)] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sun className="h-5 w-5 text-amber-500" />
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
              {isLandOrCommercial
                ? '부지 · 상권 3D 일조 · 채광 방향 보기'
                : '우리 집 3D 햇빛 · 향(방향) 미리보기'}
            </h3>
            <p className="text-[11px] text-slate-500">
              건물을 돌려보며 시간대별 채광 방향을 가볍게 확인하세요
            </p>
          </div>
        </div>

        <div className="flex gap-1">
          {TIME_SLOTS.map((slot, idx) => (
            <button
              key={slot.id}
              type="button"
              onClick={() => setSlotIdx(idx)}
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                slotIdx === idx
                  ? 'bg-sky-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-sky-50'
              }`}
            >
              {slot.label}
            </button>
          ))}
        </div>
      </div>

      <Mini3DAssetPreview modelPath={modelPath} tone="sky" height={180} sunSlot={slotIdx} />

      <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-sky-100 bg-sky-50/50 px-3 py-1.5 text-[11px] font-bold text-slate-700">
        <span>방위 기준:</span>
        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-md bg-white px-2 py-0.5 text-sky-800 border border-sky-200">남(거실 정면)</span>
          <span className="rounded-md bg-white px-2 py-0.5 text-amber-800 border border-amber-200">동(아침 해)</span>
          <span className="rounded-md bg-white px-2 py-0.5 text-orange-800 border border-orange-200">서(오후 해)</span>
          <span className="rounded-md bg-white px-2 py-0.5 text-slate-600 border border-slate-200">북(후면)</span>
        </div>
      </div>

      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-slate-700">
        <strong className="text-amber-800">{current.label} 채광 팁:</strong>{' '}
        {current.desc}
      </div>
    </section>
  );
}
