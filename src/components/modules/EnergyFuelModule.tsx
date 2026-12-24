import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useMine } from '../../context/MineContext';
import { Card, KpiCard, PageHeader, SectionHeader } from '../ui/Primitives';

export function EnergyFuelModule() {
  const { fleet, routes, shiftProduction, optimization, config } = useMine();

  const totalHourlyFuel = useMemo(
    () => Math.round(fleet.reduce((s, u) => s + u.fuelRateLph, 0)),
    [fleet],
  );
  const shiftFuel = totalHourlyFuel * config.shiftHours;
  const shiftFuelCost = Math.round(shiftFuel * config.fuelPriceUsd);

  const byType = useMemo(() => {
    const groups = ['truck', 'excavator', 'dozer', 'grader', 'support'] as const;
    return groups.map((g) => {
      const units = fleet.filter((u) => u.type === g);
      return {
        type: g.charAt(0).toUpperCase() + g.slice(1) + 's',
        lph: Math.round(units.reduce((s, u) => s + u.fuelRateLph, 0)),
      };
    });
  }, [fleet]);

  const byRoute = routes.map((r) => ({
    route: r.id,
    fuelLph: Math.round(r.trafficDensity * (98 + r.avgGradePct * 3.1)),
    grade: r.avgGradePct,
  }));

  const intensityTrend = shiftProduction.slice(0, 12).map((d) => ({
    hour: d.hour,
    lpt: Number((d.fuelLiters / Math.max(1, d.actualTonnes)).toFixed(3)),
  }));

  return (
    <div className="space-y-5">
      <PageHeader
        meta="Energy Intensity · Diesel Fleet Modeling"
        title="Energy & Fuel Analytics"
        subtitle="Estimated diesel burn by fleet class, haul route grade, and hourly fuel intensity (L/tonne) derived from the active simulation."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Total burn rate" value={totalHourlyFuel.toLocaleString()} unit="L/h" context="All active fleet units" />
        <KpiCard label="Shift consumption" value={(shiftFuel / 1000).toFixed(1)} unit="kL" context={`${config.shiftHours}h shift window`} />
        <KpiCard
          label="Fuel intensity"
          value={optimization.baseline.fuelPerTonne.toFixed(3)}
          unit="L/t"
          delta={`${optimization.deltaFuelPerTonnePct.toFixed(1)}% opt`}
          deltaTone="positive"
          context={`Optimized ${optimization.optimized.fuelPerTonne.toFixed(3)} L/t`}
        />
        <KpiCard label="Est. shift fuel cost" value={`$${(shiftFuelCost / 1000).toFixed(1)}k`} context={`At $${config.fuelPriceUsd.toFixed(2)}/L`} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Card className="xl:col-span-6">
          <SectionHeader title="Fuel burn by equipment class" description="Aggregate hourly consumption (L/h)." />
          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byType} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="#EEF2F6" vertical={false} />
                <XAxis dataKey="type" tick={{ fill: '#647181', fontSize: 12 }} axisLine={{ stroke: '#E4E9EF' }} tickLine={false} />
                <YAxis tick={{ fill: '#647181', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E4E9EF', fontSize: '12px' }} />
                <Bar dataKey="lph" name="Burn rate (L/h)" fill="#17212B" radius={[3, 3, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="xl:col-span-6">
          <SectionHeader title="Haul corridor burn & grade" description="Corridor consumption weighted by ramp grade and truck count." />
          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byRoute} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="#EEF2F6" vertical={false} />
                <XAxis dataKey="route" tick={{ fill: '#647181', fontSize: 12 }} axisLine={{ stroke: '#E4E9EF' }} tickLine={false} />
                <YAxis tick={{ fill: '#647181', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E4E9EF', fontSize: '12px' }} />
                <Legend wrapperStyle={{ fontSize: '11.5px' }} />
                <Bar dataKey="fuelLph" name="Route fuel (L/h)" fill="#2563EB" radius={[3, 3, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card>
        <SectionHeader title="Hourly fuel intensity (L/tonne)" description="Lower values reflect better haul road efficiency and reduced queue idling." />
        <div className="h-[240px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={intensityTrend} margin={{ top: 8, right: 14, left: -12, bottom: 0 }}>
              <CartesianGrid stroke="#EEF2F6" vertical={false} />
              <XAxis dataKey="hour" tick={{ fill: '#647181', fontSize: 11 }} axisLine={{ stroke: '#E4E9EF' }} tickLine={false} />
              <YAxis domain={['auto', 'auto']} tick={{ fill: '#647181', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E4E9EF', fontSize: '12px' }} />
              <Line type="monotone" dataKey="lpt" name="Fuel L/tonne" stroke="#2563EB" strokeWidth={2} dot={{ r: 2.5 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
