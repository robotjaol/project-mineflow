import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useMine } from '../../context/MineContext';
import { Card, KpiCard, PageHeader, SectionHeader, SliderField } from '../ui/Primitives';

export function EconomicPerformanceModule() {
  const { config, updateConfig, haulageParams, optimization, scenarioEvaluations } = useMine();

  const shiftTonnes = optimization.baseline.shiftTonnes;
  const fuelExp = Math.round(optimization.baseline.fuelLphTotal * config.shiftHours * config.fuelPriceUsd);
  const truckOpCost = Math.round(haulageParams.truckCount * config.truckHourlyCostUsd * config.shiftHours);
  const exOpCost = Math.round(haulageParams.excavatorCount * config.excavatorHourlyCostUsd * config.shiftHours);
  const supportOpCost = Math.round(4 * config.supportHourlyCostUsd * config.shiftHours);
  const totalOpCost = fuelExp + truckOpCost + exOpCost + supportOpCost;
  const costPerTonne = totalOpCost / Math.max(1, shiftTonnes);
  const blendedValue = config.oreValuePerTonneUsd * 0.45 + config.overburdenCreditUsd * 0.55;
  const shiftValue = Math.round(shiftTonnes * blendedValue);
  const marginPerTonne = blendedValue - costPerTonne;

  const costBreakdown = [
    { item: 'Haul Trucks', value: truckOpCost, color: '#1D1D1F' },
    { item: 'Excavators', value: exOpCost, color: '#334155' },
    { item: 'Diesel Fuel', value: fuelExp, color: '#0071E3' },
    { item: 'Support Fleet', value: supportOpCost, color: '#94A3B8' },
  ];

  const scenarioEcon = scenarioEvaluations.map((e) => ({
    name: e.name.length > 16 ? e.name.slice(0, 15) + '…' : e.name,
    costPerTonne: e.costPerTonneUsd,
    marginPerTonne: e.netMarginPerTonneUsd,
  }));

  return (
    <div className="space-y-5">
      <PageHeader
        meta="Transparent Unit Economics · Illustrative Assumptions"
        title="Economic Performance"
        subtitle="Estimate cost per tonne, diesel expenditure, fleet operating expense, and scenario margin sensitivity using editable assumptions."
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Cost per tonne" value={`$${costPerTonne.toFixed(2)}`} context="All-in haul & load opex" />
        <KpiCard label="Shift fuel expense" value={`$${(fuelExp / 1000).toFixed(1)}k`} context={`${((fuelExp / Math.max(1, totalOpCost)) * 100).toFixed(0)}% of shift cost`} />
        <KpiCard label="Productivity value" value={`$${(shiftValue / 1000).toFixed(0)}k`} context={`Blended $${blendedValue.toFixed(2)}/t`} />
        <KpiCard
          label="Net margin / tonne"
          value={`$${marginPerTonne.toFixed(2)}`}
          deltaTone={marginPerTonne >= 3 ? 'positive' : 'warning'}
          context="Value minus operating cost"
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <Card className="xl:col-span-4 space-y-4">
          <SectionHeader title="Economic assumptions" description="Adjust rates to recalculate unit economics immediately." />
          <SliderField
            id="econ-fuel"
            label="Diesel price"
            value={config.fuelPriceUsd}
            min={0.7}
            max={2.2}
            step={0.02}
            unit=" $/L"
            onChange={(v) => updateConfig({ fuelPriceUsd: v })}
          />
          <SliderField
            id="econ-truck"
            label="Truck hourly cost"
            value={config.truckHourlyCostUsd}
            min={150}
            max={400}
            step={5}
            unit=" $/h"
            onChange={(v) => updateConfig({ truckHourlyCostUsd: v })}
          />
          <SliderField
            id="econ-ex"
            label="Excavator hourly cost"
            value={config.excavatorHourlyCostUsd}
            min={250}
            max={650}
            step={10}
            unit=" $/h"
            onChange={(v) => updateConfig({ excavatorHourlyCostUsd: v })}
          />
          <SliderField
            id="econ-ore"
            label="Ore value credit"
            value={config.oreValuePerTonneUsd}
            min={8}
            max={26}
            step={0.2}
            unit=" $/t"
            onChange={(v) => updateConfig({ oreValuePerTonneUsd: v })}
          />
        </Card>

        <div className="xl:col-span-8 space-y-4">
          <Card>
            <SectionHeader title="Shift operating cost structure (USD)" description={`Total ${config.shiftHours}h shift expenditure: $${totalOpCost.toLocaleString()}`} />
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={costBreakdown} layout="vertical" margin={{ top: 6, right: 20, left: 20, bottom: 0 }}>
                  <CartesianGrid stroke="#F2F2F7" horizontal={false} />
                  <XAxis type="number" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                  <YAxis type="category" dataKey="item" width={100} tick={{ fill: '#1D1D1F', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(val) => `$${Number(val ?? 0).toLocaleString()}`} contentStyle={{ borderRadius: '8px', border: '1px solid #E5E5EA', fontSize: '12px' }} />
                  <Bar dataKey="value" name="Shift cost" radius={[0, 3, 3, 0]} barSize={22}>
                    {costBreakdown.map((b) => (
                      <Cell key={b.item} fill={b.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card>
            <SectionHeader title="Scenario unit cost vs net margin ($/tonne)" description="Transparent comparison across all configured scenarios." />
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={scenarioEcon} margin={{ top: 8, right: 10, left: -12, bottom: 26 }}>
                  <CartesianGrid stroke="#F2F2F7" vertical={false} />
                  <XAxis dataKey="name" angle={-18} textAnchor="end" interval={0} height={54} tick={{ fill: '#6E6E73', fontSize: 10.5 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                  <YAxis tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} unit="$" />
                  <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E5E5EA', fontSize: '12px' }} />
                  <Legend wrapperStyle={{ fontSize: '11.5px' }} />
                  <Bar dataKey="costPerTonne" name="Cost $/t" fill="#1D1D1F" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="marginPerTonne" name="Margin $/t" fill="#0071E3" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
