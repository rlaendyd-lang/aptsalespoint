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
    <section className="rounded-2xl border border-[#334155] bg-[#1E293B] p-4 sm:p-5 shadow-lg space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
            <History className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">시계열 분양성 점수 추이</h3>
            <p className="text-[11px] text-slate-400">
              {region} 주기적 재분석 누적 기록 ({history.length}건)
            </p>
          </div>
        </div>
      </div>

      <div className="h-56 w-full rounded-xl border border-[#334155] bg-[#0F172A]/70 p-2.5">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={history} margin={{ top: 24, right: 20, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
            <XAxis dataKey="date" tick={{ fill: '#94A3B8', fontSize: 10 }} />
            <YAxis domain={[0, 100]} tick={{ fill: '#94A3B8', fontSize: 10 }} />
            <Tooltip
              contentStyle={{
                backgroundColor: '#0F172A',
                borderColor: '#334155',
                borderRadius: '10px',
                fontSize: '12px',
                color: '#F8FAFC',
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
