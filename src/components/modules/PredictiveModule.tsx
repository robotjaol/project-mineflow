import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useMine } from '../../context/MineContext';
import { useProject } from '../../context/ProjectContext';
import { formatMassRate, METRIC_UNITS } from '../../domain/units';
import { Card, KpiCard, PageHeader, SectionHeader, StatusText } from '../ui/Primitives';

export function PredictiveModule() {
  const { predictiveForecast, fleet } = useMine();
  const { activeProject } = useProject();
  const units = activeProject?.units ?? METRIC_UNITS;

  const futureOnly = predictiveForecast.filter((p) => p.historical === undefined);
  const next6hAvg = Math.round(
    futureOnly.reduce((s, p) => s + p.predicted, 0) / Math.max(1, futureOnly.length),
  );
  const peakRisk = Math.max(...futureOnly.map((p) => p.congestionRiskPct));

  const downtimeRisk = [...fleet]
    .sort((a, b) => a.healthScore - b.healthScore)
    .slice(0, 6)
    .map((u) => ({
      id: u.id,
      model: u.model,
      healthScore: u.healthScore,
      riskPct: Math.min(92, Math.max(4, Math.round((100 - u.healthScore) * 1.15))),
      driver:
        u.vibrationMmS >= 4.5
          ? 'Vibration signature'
          : u.coolantTempC >= 94
            ? 'Coolant temperature'
            : u.oilConditionPct < 70
              ? 'Oil degradation'
              : 'Normal wear profile',
    }));

  return (
    <div className="space-y-5">
      <PageHeader
        meta="Simulated Local Forecasting · Non-Production Models"
        title="Predictive Analytics"
        subtitle="Deterministic local trend regression and heuristic risk estimates for 6-hour production output, congestion exposure, and equipment downtime risk."
      />

      <div className="bg-[#FAFAFC] border border-[#E5E5EA] rounded-[10px] px-4 py-2.5 text-[12px] text-[#6E6E73]">
        Notice: Forecasts shown below are computed client-side using simple deterministic linear regression and heuristic scoring on synthetic shift data, clearly separated from live operational ML systems.
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Forecast avg (next 6h)"
          value={formatMassRate(next6hAvg, units).split(' ')[0]}
          unit={units.massUnit === 't' ? 't/h' : 'st/h'}
          context="Rolling regression output"
        />
        <KpiCard label="Peak congestion risk" value={peakRisk} unit="%" deltaTone={peakRisk >= 60 ? 'warning' : 'neutral'} context="Shovel & crusher queue prob." />
        <KpiCard label="Units at watch risk" value={downtimeRisk.filter((d) => d.riskPct >= 30).length} context="Heuristic health threshold" />
        <KpiCard label="Model horizon" value="6" unit="hours" context="90% confidence envelope" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Card className="xl:col-span-8">
          <SectionHeader
            title="Production forecast & confidence band"
            description="Historical 8-hour window followed by deterministic 6-hour projection with uncertainty bounds (tonnes/hr)."
          />
          <div className="h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={predictiveForecast} margin={{ top: 8, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid stroke="#F2F2F7" vertical={false} />
                <XAxis dataKey="period" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                <YAxis tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E5E5EA', fontSize: '12px' }} />
                <Legend wrapperStyle={{ fontSize: '11.5px' }} />
                <Area type="monotone" dataKey="upperBound" name="Upper bound" stroke="none" fill="#0071E3" fillOpacity={0.08} />
                <Area type="monotone" dataKey="lowerBound" name="Lower bound" stroke="none" fill="#FFFFFF" fillOpacity={0.9} />
                <Line type="monotone" dataKey="historical" name="Historical actual" stroke="#1D1D1F" strokeWidth={2} dot={{ r: 2.5 }} connectNulls={false} />
                <Line type="monotone" dataKey="predicted" name="Simulated forecast" stroke="#0071E3" strokeWidth={2} strokeDasharray="5 4" dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="xl:col-span-4">
          <SectionHeader title="Congestion risk curve" description="Estimated queue breach probability (%)." />
          <div className="h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={predictiveForecast} margin={{ top: 8, right: 10, left: -16, bottom: 0 }}>
                <CartesianGrid stroke="#F2F2F7" vertical={false} />
                <XAxis dataKey="period" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E5E5EA', fontSize: '12px' }} />
                <Line type="monotone" dataKey="congestionRiskPct" name="Risk %" stroke="#D97706" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card padding="p-0" className="overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5E5EA]">
          <h2 className="text-[15px] font-semibold text-[#1D1D1F]">Estimated downtime risk watchlist</h2>
          <p className="text-[12px] text-[#6E6E73]">Ranked by composite health degradation (vibration, coolant temperature, oil life).</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[580px]">
            <thead className="bg-[#FAFAFC] border-b border-[#E5E5EA] text-[11.5px] font-medium text-[#6E6E73]">
              <tr>
                <th className="px-4 h-9">Unit ID</th>
                <th className="px-4 h-9">Model</th>
                <th className="px-4 h-9">Primary driver</th>
                <th className="px-4 h-9 text-right">Health score</th>
                <th className="px-4 h-9 text-right">24h Risk %</th>
                <th className="px-4 h-9 text-right">Priority</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F2F7] text-[12.5px]">
              {downtimeRisk.map((d) => (
                <tr key={d.id} className="h-10 hover:bg-[#F5F5F7]">
                  <td className="px-4 font-mono font-semibold text-[#1D1D1F]">{d.id}</td>
                  <td className="px-4 text-[#6E6E73]">{d.model}</td>
                  <td className="px-4 text-[#1D1D1F]">{d.driver}</td>
                  <td className="px-4 text-right font-mono tabular-nums">{d.healthScore}</td>
                  <td className="px-4 text-right font-mono tabular-nums font-semibold">{d.riskPct}%</td>
                  <td className="px-4 text-right">
                    <StatusText
                      label={d.riskPct >= 50 ? 'High' : d.riskPct >= 28 ? 'Watch' : 'Low'}
                      tone={d.riskPct >= 50 ? 'critical' : d.riskPct >= 28 ? 'warning' : 'ok'}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
