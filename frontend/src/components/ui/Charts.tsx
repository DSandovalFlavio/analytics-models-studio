import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  AreaChart, Area, PieChart, Pie, Cell,
} from 'recharts';
import type { DailyStat } from '../../api/client';

const CHART_COLORS = {
  success: '#22c55e',
  error: '#ef4444',
  cancelled: '#f59e0b',
  primary: '#6366f1',
  bg: '#151d2e',
  grid: '#1e293b',
  text: '#64748b',
  tooltip: '#1a2235',
};

interface TrendChartProps {
  data: DailyStat[];
  height?: number;
}

export function ExecutionTrendChart({ data, height = 240 }: TrendChartProps) {
  const formattedData = data.map((d) => ({
    ...d,
    date: new Date(d.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
  }));

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={formattedData} barGap={2} barCategoryGap="20%">
        <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
        <XAxis
          dataKey="date"
          tick={{ fontSize: 11, fill: CHART_COLORS.text }}
          axisLine={{ stroke: CHART_COLORS.grid }}
          tickLine={false}
        />
        <YAxis
          allowDecimals={false}
          tick={{ fontSize: 11, fill: CHART_COLORS.text }}
          axisLine={false}
          tickLine={false}
          width={30}
        />
        <Tooltip
          contentStyle={{
            background: CHART_COLORS.tooltip,
            border: `1px solid ${CHART_COLORS.grid}`,
            borderRadius: '10px',
            fontSize: '12px',
            boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
          }}
          labelStyle={{ color: '#f1f5f9', fontWeight: 600, marginBottom: '4px' }}
        />
        <Bar dataKey="success" stackId="a" fill={CHART_COLORS.success} radius={[0, 0, 0, 0]} name="Success" />
        <Bar dataKey="error" stackId="a" fill={CHART_COLORS.error} radius={[0, 0, 0, 0]} name="Error" />
        <Bar dataKey="cancelled" stackId="a" fill={CHART_COLORS.cancelled} radius={[4, 4, 0, 0]} name="Cancelled" />
      </BarChart>
    </ResponsiveContainer>
  );
}

interface SuccessRateChartProps {
  rate: number;
  size?: number;
}

export function SuccessRateGauge({ rate, size = 140 }: SuccessRateChartProps) {
  const data = [
    { name: 'Success', value: rate },
    { name: 'Other', value: 100 - rate },
  ];
  const rateColor = rate >= 90 ? CHART_COLORS.success : rate >= 70 ? CHART_COLORS.cancelled : CHART_COLORS.error;

  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={size * 0.35}
            outerRadius={size * 0.45}
            startAngle={90}
            endAngle={-270}
            dataKey="value"
            strokeWidth={0}
          >
            <Cell fill={rateColor} />
            <Cell fill={CHART_COLORS.grid} />
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div style={{
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        textAlign: 'center',
      }}>
        <div style={{ fontSize: size * 0.2, fontWeight: 700, color: rateColor, lineHeight: 1 }}>
          {rate}%
        </div>
        <div style={{ fontSize: 10, color: CHART_COLORS.text, marginTop: 2 }}>success</div>
      </div>
    </div>
  );
}

interface DurationChartProps {
  data: DailyStat[];
  height?: number;
}

export function ExecutionAreaChart({ data, height = 160 }: DurationChartProps) {
  const formatted = data.map((d) => ({
    date: new Date(d.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    total: d.total,
  }));

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={formatted}>
        <defs>
          <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={CHART_COLORS.primary} stopOpacity={0.3} />
            <stop offset="95%" stopColor={CHART_COLORS.primary} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
        <XAxis
          dataKey="date"
          tick={{ fontSize: 10, fill: CHART_COLORS.text }}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          allowDecimals={false}
          tick={{ fontSize: 10, fill: CHART_COLORS.text }}
          axisLine={false}
          tickLine={false}
          width={25}
        />
        <Tooltip
          contentStyle={{
            background: CHART_COLORS.tooltip,
            border: `1px solid ${CHART_COLORS.grid}`,
            borderRadius: '10px',
            fontSize: '12px',
          }}
        />
        <Area
          type="monotone"
          dataKey="total"
          stroke={CHART_COLORS.primary}
          strokeWidth={2}
          fill="url(#colorTotal)"
          name="Executions"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
