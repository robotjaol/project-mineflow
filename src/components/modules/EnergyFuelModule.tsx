import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ShieldAlert, ShieldCheck, SlidersHorizontal, Wrench } from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { computeCarbonPerBcm } from '../../simulation/fieldOps';
import {
  DIESEL_CO2E_KG_PER_L,
  computeDecarbonizationSummary,
  computeTruckTkphAnalysis,
} from '../../simulation/operations';
import { Button, Card, DisclosureSection, KpiCard, PageHeader, SectionHeader, SliderField, StatusText } from '../ui/Primitives';

export function EnergyFuelModule() {
  const {
    fleet,
    routes,
    shiftProduction,
    optimization,
    config,
    haulageParams,
    updateHaulageParams,
    ahsMode,
    weatherMode,
    ambientTempC,
    setAmbientTempC,
    carbonPriceUsd,
    setCarbonPriceUsd,
    tkphGovernorEnabled,
    setTkphGovernorEnabled,
    detourUnits,
    toggleUnitDetour,
    pushToast,
  } = useMine();

  const totalHourlyFuel = useMemo(
    () => Math.round(fleet.reduce((s, u) => s + u.fuelRateLph, 0)),
    [fleet],
  );
  const shiftFuel = totalHourlyFuel * config.shiftHours;
  const shiftFuelCost = Math.round(shiftFuel * config.fuelPriceUsd);

  const truckCount = useMemo(() => fleet.filter((u) => u.type === 'truck').length, [fleet]);
  const annualTonnesMt = useMemo(() => {
    const shiftTonnes = shiftProduction.slice(0, config.shiftHours).reduce((s, r) => s + r.actualTonnes, 0);
    return Number(((shiftTonnes * 2 * 340) / 1_000_000).toFixed(1));
  }, [shiftProduction, config.shiftHours]);

  const tkph = useMemo(
    () =>
      computeTruckTkphAnalysis({
        fleet,
        routes,
        ambientTempC,
        rollingResistancePct: haulageParams.roadRollingResistancePct,
        ahsMode,
        weatherMode,
        tkphGovernorEnabled,
      }),
    [fleet, routes, ambientTempC, haulageParams.roadRollingResistancePct, ahsMode, weatherMode, tkphGovernorEnabled],
  );

  const decarb = useMemo(
    () =>
      computeDecarbonizationSummary({
        baseHourlyFuelLph: totalHourlyFuel,
        shiftHours: config.shiftHours,
        fuelPriceUsd: config.fuelPriceUsd,
        carbonPriceUsdPerTonne: carbonPriceUsd,
        rollingResistancePct: haulageParams.roadRollingResistancePct,
        annualTonnesMt: Math.max(10, annualTonnesMt),
        tkphOverLimitCount: tkph.overLimitCount,
        truckCount,
      }),
    [
      totalHourlyFuel,
      config.shiftHours,
      config.fuelPriceUsd,
      carbonPriceUsd,
      haulageParams.roadRollingResistancePct,
      annualTonnesMt,
      tkph.overLimitCount,
      truckCount,
    ],
  );

  const carbonPerBcm = useMemo(
    () =>
      computeCarbonPerBcm({
        kgCo2ePerTonne: decarb.kgCo2ePerTonne,
        bankDensityTPerBcm: 2.05,
        carbonPriceUsdPerTonne: carbonPriceUsd,
      }),
    [decarb.kgCo2ePerTonne, carbonPriceUsd],
  );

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

  const handleApplyOptimalRoad = () => {
    updateHaulageParams({ roadRollingResistancePct: 1.8 });
    pushToast('success', 'Road stabilized to 1.8% RR', 'Rolling resistance fuel waste and tire flex heat reduced.');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        meta={`TKPH Tire Thermal & Decarbonization · ${ahsMode ? 'AHS Mode' : 'Manned Mode'} · IPCC ${DIESEL_CO2E_KG_PER_L} kg CO2e/L`}
        title="Energy, TKPH & Carbon Control"
        subtitle="Haulage consumes 50 to 60% of open-pit operating cost and OTR tires represent 10 to 20% of haulage spend. Optimize rolling resistance, protect tires from thermal blowout, and evaluate decarbonization pathways."
        actions={
          <>
            <Button variant="secondary" onClick={handleApplyOptimalRoad}>
              <span>Target 1.8% RR road</span>
            </Button>
            <Button
              variant={tkphGovernorEnabled ? 'primary' : 'secondary'}
              onClick={() => {
                setTkphGovernorEnabled(!tkphGovernorEnabled);
                pushToast(
                  'info',
                  !tkphGovernorEnabled ? 'TKPH Speed Governor ON' : 'TKPH Speed Governor OFF',
                  !tkphGovernorEnabled
                    ? 'Over-limit haul trucks governed below 95% tire thermal limit.'
                    : 'Trucks restored to uncapped haul cycle speed profiles.',
                );
              }}
            >
              {tkphGovernorEnabled ? <ShieldCheck className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5 text-[#D97706]" />}
              <span>{tkphGovernorEnabled ? 'TKPH Guard ON' : 'Enable TKPH Guard'}</span>
            </Button>
          </>
        }
      />

      {/* Interactive Engineering Control Bar */}
      <DisclosureSection
        icon={<SlidersHorizontal className="w-4 h-4" />}
        title="Environmental & carbon parameters"
        description="Adjust ambient temperature, haul road rolling resistance, and shadow carbon price."
        summary={`${ambientTempC} °C · RR ${haulageParams.roadRollingResistancePct.toFixed(1)}% · $${carbonPriceUsd}/tCO2e`}
        defaultOpen
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <SliderField
            id="tkph-ambient"
            label="Ambient pit temperature"
            value={ambientTempC}
            min={22}
            max={50}
            step={1}
            unit=" °C"
            onChange={setAmbientTempC}
          />
          <SliderField
            id="tkph-rr"
            label="Haul road rolling resistance (RR)"
            value={haulageParams.roadRollingResistancePct}
            min={1.5}
            max={6.0}
            step={0.1}
            unit="%"
            onChange={(v) => updateHaulageParams({ roadRollingResistancePct: v })}
          />
          <SliderField
            id="carbon-price"
            label="Carbon shadow price"
            value={carbonPriceUsd}
            min={0}
            max={150}
            step={5}
            unit=" $/tCO2e"
            onChange={setCarbonPriceUsd}
          />
        </div>
      </DisclosureSection>

      {/* Primary KPIs: Fuel + TKPH + Scope 1 CO2e per BCM */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Peak tire TKPH"
          value={`${tkph.peakTkphPct.toFixed(1)}%`}
          delta={tkph.overLimitCount > 0 ? `${tkph.overLimitCount} over limit` : 'All safe'}
          deltaTone={tkph.overLimitCount > 0 ? 'negative' : 'positive'}
          context={`Temp factor ${tkph.tempDeratingFactor.toFixed(2)}x at ${ambientTempC} °C`}
        />
        <KpiCard
          label="Carbon intensity / BCM"
          value={carbonPerBcm.kgCo2ePerBcm.toFixed(2)}
          unit="kg/BCM"
          context={`$${carbonPerBcm.carbonCostUsdPerBcm.toFixed(3)}/BCM · ${decarb.kgCo2ePerTonne.toFixed(2)} kg/t`}
        />
        <KpiCard
          label="Carbon tax liability"
          value={`$${decarb.annualCarbonLiabilityUsdK.toLocaleString()}k`}
          unit="/yr"
          deltaTone={decarb.annualCarbonLiabilityUsdK > 1500 ? 'warning' : 'neutral'}
          context={`${(decarb.annualCo2eTonnes / 1000).toFixed(1)} kt CO2e/yr at $${carbonPriceUsd}/t`}
        />
        <KpiCard
          label="Avoidable RR waste"
          value={`$${decarb.avoidableRrWasteUsdK.toLocaleString()}k`}
          unit="/yr"
          delta={decarb.avoidableRrWasteUsdK > 0 ? `${decarb.avoidableRrCo2eTonnes.toLocaleString()} t CO2e` : 'Optimal'}
          deltaTone={decarb.avoidableRrWasteUsdK > 0 ? 'warning' : 'positive'}
          context="Excess diesel + carbon above 1.8% RR"
        />
      </div>

      {/* TKPH Thermal Risk + Decarbonization Abatement */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Card className="xl:col-span-7">
          <SectionHeader
            title="Haul Truck TKPH Thermal Utilization"
            description="Effective TKPH vs ambient-derated OTR tire capacity (100% red dashed limit, 88% amber watch)."
            action={
              <div className="flex items-center gap-3 text-[11px] text-[#6E6E73]">
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#16A34A]" />Safe</span>
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#D97706]" />Watch</span>
                <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-[#DC2626]" />Over 100%</span>
              </div>
            }
          />
          <div className="h-[265px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={tkph.trucks.slice(0, 12)} margin={{ top: 12, right: 16, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="#F2F2F7" vertical={false} />
                <XAxis dataKey="unitId" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                <YAxis domain={[0, Math.max(115, Math.ceil(tkph.peakTkphPct / 10) * 10 + 10)]} tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} unit="%" />
                <Tooltip
                  contentStyle={{ borderRadius: '8px', border: '1px solid #E5E5EA', fontSize: '12px' }}
                  formatter={(value) => [`${Number(value ?? 0).toFixed(1)}%`, 'Thermal load']}
                />
                <ReferenceLine y={100} stroke="#DC2626" strokeDasharray="4 4" />
                <ReferenceLine y={88} stroke="#D97706" strokeDasharray="3 3" />
                <Bar dataKey="thermalUtilizationPct" name="TKPH %" radius={[3, 3, 0, 0]} maxBarSize={30}>
                  {tkph.trucks.slice(0, 12).map((t) => (
                    <Cell
                      key={t.unitId}
                      fill={
                        t.riskLevel === 'Over-Limit'
                          ? '#DC2626'
                          : t.riskLevel === 'Watch'
                            ? '#D97706'
                            : '#16A34A'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="xl:col-span-5">
          <SectionHeader
            title="Decarbonization CO2e Pathways"
            description="Annualized Scope 1 emissions (kt CO2e/yr) comparing diesel baseline against practical interventions."
          />
          <div className="h-[265px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={decarb.pathways.map((p) => ({
                  name: p.shortLabel,
                  ktCo2e: Number((p.annualCo2eTonnes / 1000).toFixed(1)),
                  id: p.id,
                }))}
                margin={{ top: 10, right: 12, left: -12, bottom: 10 }}
              >
                <CartesianGrid stroke="#F2F2F7" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#6E6E73', fontSize: 10.5 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                <YAxis tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} unit=" kt" />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E5E5EA', fontSize: '12px' }} />
                <Bar dataKey="ktCo2e" name="Scope 1 (kt CO2e/yr)" radius={[3, 3, 0, 0]} maxBarSize={36}>
                  {decarb.pathways.map((p) => (
                    <Cell
                      key={p.id}
                      fill={
                        p.id === 'baseline'
                          ? '#475569'
                          : p.id === 'road_stabilization'
                            ? '#0071E3'
                            : p.id === 'tkph_speed_cap'
                              ? '#0EA5E9'
                              : '#16A34A'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Decarbonization Economic & Tire Trade-Off Matrix */}
      <Card padding="p-0" className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E5EA]">
          <h2 className="text-[14.5px] font-semibold text-[#1D1D1F]">
            Abatement Economics &amp; Tire TKPH Trade-Off Matrix
          </h2>
          <p className="text-[12px] text-[#6E6E73] mt-0.5">
            Balances diesel savings, carbon tax avoided, OTR tire life impact, and battery mass penalties across all pathways.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead className="bg-[#FAFAFC] border-b border-[#E5E5EA] text-[11.5px] font-medium text-[#6E6E73]">
              <tr>
                <th className="px-5 py-2.5">Pathway</th>
                <th className="px-3 py-2.5 text-right">CO2e Cut</th>
                <th className="px-3 py-2.5 text-right">Tire Life</th>
                <th className="px-3 py-2.5 text-right">TKPH Impact</th>
                <th className="px-3 py-2.5 text-right">Net Saving ($k/yr)</th>
                <th className="px-3 py-2.5 text-right">Payback</th>
                <th className="px-5 py-2.5">Engineering Trade-Off</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F2F7] text-[12px]">
              {decarb.pathways.map((p) => (
                <tr key={p.id} className="hover:bg-[#FAFAFC]">
                  <td className="px-5 py-2.5 font-medium text-[#1D1D1F]">{p.label}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#15803D] font-medium">
                    {p.co2ReductionPct > 0 ? `-${p.co2ReductionPct.toFixed(1)}%` : '0.0%'}
                  </td>
                  <td className={`px-3 py-2.5 text-right font-mono tabular-nums ${p.tireLifeDeltaPct > 0 ? 'text-[#15803D]' : p.tireLifeDeltaPct < 0 ? 'text-[#B91C1C]' : 'text-[#6E6E73]'}`}>
                    {p.tireLifeDeltaPct > 0 ? `+${p.tireLifeDeltaPct.toFixed(1)}%` : `${p.tireLifeDeltaPct.toFixed(1)}%`}
                  </td>
                  <td className={`px-3 py-2.5 text-right font-mono tabular-nums ${p.tkphDemandDeltaPct < 0 ? 'text-[#15803D]' : p.tkphDemandDeltaPct > 0 ? 'text-[#B45309]' : 'text-[#6E6E73]'}`}>
                    {p.tkphDemandDeltaPct > 0 ? `+${p.tkphDemandDeltaPct.toFixed(1)}%` : `${p.tkphDemandDeltaPct.toFixed(1)}%`}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-[#1D1D1F]">
                    {p.netAnnualSavingUsdK > 0 ? `$${p.netAnnualSavingUsdK.toLocaleString()}k` : '$0'}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#6E6E73]">
                    {p.paybackMonths > 0 ? `${p.paybackMonths} mo` : 'Base'}
                  </td>
                  <td className="px-5 py-2.5 text-[#6E6E73]">{p.tradeoffNote}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Per-Truck TKPH Protection Schedule */}
      <Card padding="p-0" className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E5EA] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[14.5px] font-semibold text-[#1D1D1F]">
              Per-Truck OTR Tire Protection Schedule
            </h2>
            <p className="text-[12px] text-[#6E6E73] mt-0.5">
              Route cooling bay detours directly into the 3D Digital Twin for over-limit trucks.
            </p>
          </div>
          <span className="text-[11px] font-mono text-[#6E6E73]">
            {tkph.overLimitCount} over-limit · {tkph.watchCount} watch
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[740px]">
            <thead className="bg-[#FAFAFC] border-b border-[#E5E5EA] text-[11.5px] font-medium text-[#6E6E73]">
              <tr>
                <th className="px-5 py-2.5">Truck</th>
                <th className="px-3 py-2.5">Route</th>
                <th className="px-3 py-2.5 text-right">Eff / Limit TKPH</th>
                <th className="px-3 py-2.5 text-right">Cycle Speed</th>
                <th className="px-3 py-2.5 text-right">Safe Cap</th>
                <th className="px-3 py-2.5 text-right">Tire Life Loss</th>
                <th className="px-3 py-2.5">Risk</th>
                <th className="px-5 py-2.5 text-right">3D Bay Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F2F7] text-[12px]">
              {tkph.trucks.slice(0, 8).map((t) => {
                const isDetoured = Boolean(detourUnits[t.unitId]);
                return (
                  <tr key={t.unitId} className="hover:bg-[#FAFAFC]">
                    <td className="px-5 py-2">
                      <span className="font-mono font-semibold text-[#1D1D1F]">{t.unitId}</span>
                      <span className="ml-2 text-[11px] text-[#86868B]">{t.model}</span>
                    </td>
                    <td className="px-3 py-2 font-mono text-[#6E6E73]">{t.routeId}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      <span className="font-semibold text-[#1D1D1F]">{t.effectiveTkph}</span>
                      <span className="text-[#86868B]"> / {t.adjustedLimitTkph}</span>
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {t.governedSpeedKmh.toFixed(1)} km/h
                      {t.isGoverned && <span className="ml-1 text-[10px] text-[#0071E3]">CAP</span>}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-[#6E6E73]">
                      {t.recommendedSpeedCapKmh.toFixed(1)} km/h
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums">
                      {t.estTireLifeLossPct > 0 ? `-${t.estTireLifeLossPct.toFixed(1)}%` : '0.0%'}
                    </td>
                    <td className="px-3 py-2">
                      <StatusText
                        label={t.riskLevel}
                        tone={t.riskLevel === 'Over-Limit' ? 'critical' : t.riskLevel === 'Watch' ? 'warning' : 'ok'}
                      />
                    </td>
                    <td className="px-5 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => toggleUnitDetour(t.unitId, isDetoured ? null : 'workshop')}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border text-[11px] font-medium cursor-pointer transition-colors ${
                          isDetoured
                            ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#0066CC]'
                            : 'border-[#E5E5EA] bg-white text-[#1D1D1F] hover:bg-[#F5F5F7]'
                        }`}
                      >
                        <Wrench className="w-3 h-3" />
                        <span>{isDetoured ? 'Return to haul' : 'Cool at bay'}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Core Diesel Analytics */}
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
                <CartesianGrid stroke="#F2F2F7" vertical={false} />
                <XAxis dataKey="type" tick={{ fill: '#6E6E73', fontSize: 12 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                <YAxis tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E5E5EA', fontSize: '12px' }} />
                <Bar dataKey="lph" name="Burn rate (L/h)" fill="#1D1D1F" radius={[3, 3, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="xl:col-span-6">
          <SectionHeader title="Haul corridor burn & grade" description="Corridor consumption weighted by ramp grade and truck count." />
          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byRoute} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="#F2F2F7" vertical={false} />
                <XAxis dataKey="route" tick={{ fill: '#6E6E73', fontSize: 12 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                <YAxis tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E5E5EA', fontSize: '12px' }} />
                <Legend wrapperStyle={{ fontSize: '11.5px' }} />
                <Bar dataKey="fuelLph" name="Route fuel (L/h)" fill="#0071E3" radius={[3, 3, 0, 0]} maxBarSize={42} />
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
              <CartesianGrid stroke="#F2F2F7" vertical={false} />
              <XAxis dataKey="hour" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
              <YAxis domain={['auto', 'auto']} tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E5E5EA', fontSize: '12px' }} />
              <Line type="monotone" dataKey="lpt" name="Fuel L/tonne" stroke="#0071E3" strokeWidth={2} dot={{ r: 2.5 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}
