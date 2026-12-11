'use client';

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { History } from 'lucide-react';
import { HistoryPoint } from '@/types/analysis';

interface HistoryTrendChartProps {
  region: string;
  history: HistoryPoint[];
}

/**
 * 시계열 점수 변화 꺾은선 차트
 */
export default function HistoryTrendChart({ region, history }: HistoryTrendChartProps) {
  if (!history || history.length === 0) return null;

  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-[0_6px_24px_rgba(15,23,42,0.06)] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-600">
            <History className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">시계열 분양성 점수 추이</h3>
            <p className="text-[11px] text-slate-500">
              {region} 주기적 재분석 누적 기록 ({history.length}건)
            </p>
          </div>
        </div>
      </div>

      <div className="h-56 w-full rounded-2xl border border-slate-200 bg-slate-50/70 p-2.5">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={history} margin={{ top: 24, right: 26, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
            <XAxis dataKey="date" tick={{ fill: '#475569', fontSize: 10 }} />
            <YAxis domain={[0, 100]} tick={{ fill: '#475569', fontSize: 10 }} />
            <Tooltip
              contentStyle={{
                backgroundColor: '#FFFFFF',
                borderColor: '#E2E8F0',
                borderRadius: '10px',
                fontSize: '12px',
                color: '#0F172A',
              }}
            />
            <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
            <Line
              type="monotone"
              dataKey="totalScore"
              name="총점(100)"
              stroke="#10B981"
              strokeWidth={2.5}
              dot={{ r: 4, fill: '#10B981' }}
              activeDot={{ r: 6 }}
            />
            <Line
              type="monotone"
              dataKey="locationInfra"
              name="입지(30)"
              stroke="#38BDF8"
              strokeWidth={1.5}
              dot={{ r: 2.5 }}
            />
            <Line
              type="monotone"
              dataKey="priceSupply"
              name="가격/수급(30)"
              stroke="#F59E0B"
              strokeWidth={1.5}
              dot={{ r: 2.5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
