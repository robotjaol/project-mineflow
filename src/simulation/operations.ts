import type {
  ComponentRulItem,
  EquipmentUnit,
  RoadHazardKind,
  ScenarioEvaluation,
  SegmentHazard,
  WeatherMode,
} from '../types/mine';

export interface WeatherEffect {
  mode: WeatherMode;
  label: string;
  speedMultiplier: number;
  rrDeltaPct: number;
  fogMultiplier: number;
  dustMultiplier: number;
  roadWetness: number; // 0 dry -> 1 soaked/glossy
  rainOpacity: number;
  description: string;
}

export const WEATHER_EFFECTS: Record<WeatherMode, WeatherEffect> = {
  clear: {
    mode: 'clear',
    label: 'Clear',
    speedMultiplier: 1.0,
    rrDeltaPct: 0,
    fogMultiplier: 1.0,
    dustMultiplier: 1.0,
    roadWetness: 0,
    rainOpacity: 0,
    description: 'Dry compacted ramps, full sightlines, normal rolling resistance.',
  },
  overcast: {
    mode: 'overcast',
    label: 'Overcast',
    speedMultiplier: 0.96,
    rrDeltaPct: 0.3,
    fogMultiplier: 1.25,
    dustMultiplier: 0.65,
    roadWetness: 0.25,
    rainOpacity: 0,
    description: 'Cool ambient air with light mist and suppressed haul dust.',
  },
  rain: {
    mode: 'rain',
    label: 'Rain',
    speedMultiplier: 0.82,
    rrDeltaPct: 1.4,
    fogMultiplier: 1.7,
    dustMultiplier: 0.2,
    roadWetness: 0.78,
    rainOpacity: 0.45,
    description: 'Wet slick haul roads, reduced braking traction, and active rainfall.',
  },
  storm: {
    mode: 'storm',
    label: 'Storm',
    speedMultiplier: 0.64,
    rrDeltaPct: 2.6,
    fogMultiplier: 2.35,
    dustMultiplier: 0.08,
    roadWetness: 1.0,
    rainOpacity: 0.78,
    description: 'Heavy tropical squall with low visibility and strict ramp speed caps.',
  },
};

export interface HazardPreset {
  kind: RoadHazardKind;
  label: string;
  speedCapKmh: number;
  rrPenaltyPct: number;
  colorHex: number;
  badgeColor: string;
  description: string;
}

export const HAZARD_PRESETS: Record<RoadHazardKind, HazardPreset> = {
  wet_slip: {
    kind: 'wet_slip',
    label: 'Wet Slip',
    speedCapKmh: 22,
    rrPenaltyPct: 1.8,
    colorHex: 0x38bdf8,
    badgeColor: '#0284C7',
    description: 'Standing water / slick mud patch requiring reduced braking speed.',
  },
  rockfall: {
    kind: 'rockfall',
    label: 'Rockfall',
    speedCapKmh: 12,
    rrPenaltyPct: 2.4,
    colorHex: 0xef4444,
    badgeColor: '#DC2626',
    description: 'Loose bench rock encroaching on haul lane pending dozer cleanup.',
  },
  speed_zone: {
    kind: 'speed_zone',
    label: 'Speed Zone 20',
    speedCapKmh: 20,
    rrPenaltyPct: 0.4,
    colorHex: 0xf59e0b,
    badgeColor: '#D97706',
    description: 'Temporary 20 km/h traffic control corridor near crew or intersection.',
  },
  grading: {
    kind: 'grading',
    label: 'Road Grading',
    speedCapKmh: 18,
    rrPenaltyPct: 0.8,
    colorHex: 0xeab308,
    badgeColor: '#CA8A04',
    description: 'Active motor grader reshaping crown and drainage berms.',
  },
};

export function computeSegmentSpeedMultiplier(
  progress: number,
  segCount: number,
  routeId: string,
  segmentHazards: Record<string, SegmentHazard>,
  weatherMode: WeatherMode,
): { multiplier: number; activeHazard: SegmentHazard | null } {
  const safeProg = ((progress % 1) + 1) % 1;
  const segIndex = Math.min(segCount, Math.floor(safeProg * segCount) + 1);
  const segId = `${routeId}-S${segIndex}`;
  const hazard = segmentHazards[segId] ?? null;

  const weatherMult = WEATHER_EFFECTS[weatherMode].speedMultiplier;
  if (!hazard) {
    return { multiplier: weatherMult, activeHazard: null };
  }
  const hazardMult = Math.min(1.0, Math.max(0.28, hazard.speedCapKmh / 40));
  return {
    multiplier: Number((weatherMult * hazardMult).toFixed(3)),
    activeHazard: hazard,
  };
}

export function computeComponentRulSchedule(fleet: EquipmentUnit[]): ComponentRulItem[] {
  const componentDefs: {
    component: ComponentRulItem['component'];
    baseLifeH: number;
    downtimeH: number;
    wearWeight: (u: EquipmentUnit) => number;
  }[] = [
    {
      component: 'Engine',
      baseLifeH: 18000,
      downtimeH: 24,
      wearWeight: (u) => 1 + Math.max(0, u.coolantTempC - 86) * 0.032 + Math.max(0, 75 - u.oilConditionPct) * 0.008,
    },
    {
      component: 'Hydraulic Pump',
      baseLifeH: 12000,
      downtimeH: 14,
      wearWeight: (u) => 1 + Math.max(0, u.vibrationMmS - 3.0) * 0.08 + Math.max(0, u.hydraulicTempC - 74) * 0.02,
    },
    {
      component: 'Transmission',
      baseLifeH: 14500,
      downtimeH: 18,
      wearWeight: (u) => 1 + Math.max(0, 72 - u.oilConditionPct) * 0.014,
    },
    {
      component: 'Tires',
      baseLifeH: 4800,
      downtimeH: 5,
      wearWeight: (u) => (u.type === 'truck' || u.type === 'grader' || u.type === 'support' ? 1.15 : 0.4),
    },
    {
      component: 'Final Drive',
      baseLifeH: 16000,
      downtimeH: 16,
      wearWeight: (u) => 1 + Math.max(0, u.vibrationMmS - 3.5) * 0.09,
    },
  ];

  const items: ComponentRulItem[] = [];
  fleet.forEach((u) => {
    const primaryDefs =
      u.type === 'excavator'
        ? componentDefs.filter((d) => d.component !== 'Tires')
        : componentDefs;

    primaryDefs.forEach((def) => {
      const wear = def.wearWeight(u);
      const effectiveUsed = (u.engineHours % def.baseLifeH) * Math.min(1.55, Math.max(0.7, wear));
      const remainingHours = Math.max(18, Math.round(def.baseLifeH - effectiveUsed));
      const lifePct = Number(Math.max(2, Math.min(99, (remainingHours / def.baseLifeH) * 100)).toFixed(1));

      let urgency: ComponentRulItem['urgency'] = 'Nominal';
      let recommendedWindow = 'Next 30 days';
      if (remainingHours <= 220 || lifePct <= 10) {
        urgency = 'Critical';
        recommendedWindow = 'Immediate (0-24h)';
      } else if (remainingHours <= 600 || lifePct <= 20) {
        urgency = 'Urgent';
        recommendedWindow = 'This week (48-96h)';
      } else if (remainingHours <= 1400 || lifePct <= 35) {
        urgency = 'Watch';
        recommendedWindow = 'Next 14 days';
      }

      items.push({
        id: `${u.id}-${def.component.replace(/\s+/g, '-').toLowerCase()}`,
        unitId: u.id,
        model: u.model,
        component: def.component,
        remainingHours,
        lifePct,
        urgency,
        recommendedWindow,
        estimatedDowntimeH: def.downtimeH,
      });
    });
  });

  return items.sort((a, b) => a.remainingHours - b.remainingHours);
}

export interface ScenarioWinnerMap {
  bestTphId: string;
  lowestCycleId: string;
  lowestWaitId: string;
  lowestFuelId: string;
  lowestCostId: string;
  highestUtilId: string;
  highestMarginId: string;
}

export function findScenarioWinners(evals: ScenarioEvaluation[]): ScenarioWinnerMap {
  if (evals.length === 0) {
    return {
      bestTphId: '',
      lowestCycleId: '',
      lowestWaitId: '',
      lowestFuelId: '',
      lowestCostId: '',
      highestUtilId: '',
      highestMarginId: '',
    };
  }
  const maxBy = (fn: (e: ScenarioEvaluation) => number) =>
    evals.reduce((best, cur) => (fn(cur) > fn(best) ? cur : best), evals[0]).scenarioId;
  const minBy = (fn: (e: ScenarioEvaluation) => number) =>
    evals.reduce((best, cur) => (fn(cur) < fn(best) ? cur : best), evals[0]).scenarioId;

  return {
    bestTphId: maxBy((e) => e.productionTph),
    lowestCycleId: minBy((e) => e.avgCycleTimeMin),
    lowestWaitId: minBy((e) => e.avgWaitTimeMin),
    lowestFuelId: minBy((e) => e.fuelPerTonne),
    lowestCostId: minBy((e) => e.costPerTonneUsd),
    highestUtilId: maxBy((e) => e.utilizationPct),
    highestMarginId: maxBy((e) => e.netMarginPerTonneUsd),
  };
}
