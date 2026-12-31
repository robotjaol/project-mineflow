import type { UnitPreferences, UnitSystem } from './types';

export const METRIC_UNITS: UnitPreferences = {
  system: 'metric',
  massUnit: 't',
  volumeUnit: 'BCM',
  distanceUnit: 'km',
  shortLengthUnit: 'm',
  speedUnit: 'km/h',
  fuelUnit: 'L',
  powerUnit: 'kW',
  areaUnit: 'ha',
  currency: 'USD',
};

export const IMPERIAL_UNITS: UnitPreferences = {
  system: 'imperial',
  massUnit: 'st',
  volumeUnit: 'yd3',
  distanceUnit: 'mi',
  shortLengthUnit: 'ft',
  speedUnit: 'mph',
  fuelUnit: 'gal',
  powerUnit: 'hp',
  areaUnit: 'ac',
  currency: 'USD',
};

export function createUnitPreferences(system: UnitSystem, currency: UnitPreferences['currency'] = 'USD'): UnitPreferences {
  return { ...(system === 'imperial' ? IMPERIAL_UNITS : METRIC_UNITS), currency };
}

// Conversion factors (canonical internal storage is strictly SI / metric)
const FACTORS = {
  tToSt: 1.10231131,
  bcmToYd3: 1.30795062,
  kmToMi: 0.62137119,
  mToFt: 3.2808399,
  lToGal: 0.26417205,
  kwToHp: 1.34102209,
  haToAc: 2.47105381,
};

export function convertMass(tonnes: number, to: UnitPreferences['massUnit']): number {
  if (!Number.isFinite(tonnes)) return 0;
  return to === 'st' ? tonnes * FACTORS.tToSt : tonnes;
}

export function massToCanonicalTonnes(value: number, from: UnitPreferences['massUnit']): number {
  if (!Number.isFinite(value)) return 0;
  return from === 'st' ? value / FACTORS.tToSt : value;
}

export function convertVolume(bcm: number, to: UnitPreferences['volumeUnit']): number {
  if (!Number.isFinite(bcm)) return 0;
  return to === 'yd3' ? bcm * FACTORS.bcmToYd3 : bcm;
}

export function convertDistance(km: number, to: UnitPreferences['distanceUnit']): number {
  if (!Number.isFinite(km)) return 0;
  return to === 'mi' ? km * FACTORS.kmToMi : km;
}

export function distanceToCanonicalKm(value: number, from: UnitPreferences['distanceUnit']): number {
  if (!Number.isFinite(value)) return 0;
  return from === 'mi' ? value / FACTORS.kmToMi : value;
}

export function convertShortLength(m: number, to: UnitPreferences['shortLengthUnit']): number {
  if (!Number.isFinite(m)) return 0;
  return to === 'ft' ? m * FACTORS.mToFt : m;
}

export function convertSpeed(kmh: number, to: UnitPreferences['speedUnit']): number {
  if (!Number.isFinite(kmh)) return 0;
  return to === 'mph' ? kmh * FACTORS.kmToMi : kmh;
}

export function convertFuel(liters: number, to: UnitPreferences['fuelUnit']): number {
  if (!Number.isFinite(liters)) return 0;
  return to === 'gal' ? liters * FACTORS.lToGal : liters;
}

export function convertPower(kw: number, to: UnitPreferences['powerUnit']): number {
  if (!Number.isFinite(kw)) return 0;
  return to === 'hp' ? kw * FACTORS.kwToHp : kw;
}

export function convertArea(ha: number, to: UnitPreferences['areaUnit']): number {
  if (!Number.isFinite(ha)) return 0;
  return to === 'ac' ? ha * FACTORS.haToAc : ha;
}

export function currencySymbol(currency: UnitPreferences['currency']): string {
  switch (currency) {
    case 'EUR': return '€';
    case 'IDR': return 'Rp ';
    case 'AUD': return 'A$';
    case 'CAD': return 'C$';
    case 'USD':
    default: return '$';
  }
}

export function validateUnitConsistency(units: UnitPreferences): string[] {
  const warnings: string[] = [];
  if (units.system === 'metric' && (units.massUnit === 'st' || units.distanceUnit === 'mi' || units.speedUnit === 'mph')) {
    warnings.push('Mixed metric system with imperial mass/distance/speed units detected.');
  }
  if (units.system === 'imperial' && (units.massUnit === 't' || units.distanceUnit === 'km' || units.speedUnit === 'km/h')) {
    warnings.push('Mixed imperial system with metric mass/distance/speed units detected.');
  }
  if ((units.distanceUnit === 'mi' && units.speedUnit === 'km/h') || (units.distanceUnit === 'km' && units.speedUnit === 'mph')) {
    warnings.push('Distance and speed units are dimensionally mismatched (use km with km/h or mi with mph).');
  }
  return warnings;
}

export function computePolygonAreaHa(vertices: { x: number; y: number }[]): number {
  if (vertices.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < vertices.length; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % vertices.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2 / 10000;
}

export function formatMass(tonnes: number, units: UnitPreferences, decimals = 0): string {
  const val = convertMass(tonnes, units.massUnit);
  return `${val.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })} ${units.massUnit}`;
}

export function formatKiloMass(tonnes: number, units: UnitPreferences, decimals = 1): string {
  const val = convertMass(tonnes, units.massUnit) / 1000;
  const label = units.massUnit === 'st' ? 'kst' : 'kt';
  return `${val.toFixed(decimals)} ${label}`;
}

export function formatMassRate(tph: number, units: UnitPreferences): string {
  const val = Math.round(convertMass(tph, units.massUnit));
  return `${val.toLocaleString()} ${units.massUnit}/h`;
}

export function formatDistance(km: number, units: UnitPreferences, decimals = 2): string {
  return `${convertDistance(km, units.distanceUnit).toFixed(decimals)} ${units.distanceUnit}`;
}

export function formatShortLength(m: number, units: UnitPreferences, decimals = 0): string {
  return `${convertShortLength(m, units.shortLengthUnit).toFixed(decimals)} ${units.shortLengthUnit}`;
}

export function formatSpeed(kmh: number, units: UnitPreferences, decimals = 1): string {
  return `${convertSpeed(kmh, units.speedUnit).toFixed(decimals)} ${units.speedUnit}`;
}

export function formatFuel(liters: number, units: UnitPreferences, decimals = 0): string {
  return `${convertFuel(liters, units.fuelUnit).toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })} ${units.fuelUnit}`;
}

export function formatKiloFuel(liters: number, units: UnitPreferences, decimals = 1): string {
  const val = convertFuel(liters, units.fuelUnit) / 1000;
  const label = units.fuelUnit === 'gal' ? 'kgal' : 'kL';
  return `${val.toFixed(decimals)} ${label}`;
}

export function formatFuelRate(lph: number, units: UnitPreferences, decimals = 1): string {
  return `${convertFuel(lph, units.fuelUnit).toFixed(decimals)} ${units.fuelUnit}/h`;
}

export function formatFuelPerMass(litersPerTonne: number, units: UnitPreferences, decimals = 3): string {
  const num = convertFuel(litersPerTonne, units.fuelUnit);
  const denom = convertMass(1, units.massUnit);
  return `${(denom > 0 ? num / denom : 0).toFixed(decimals)} ${units.fuelUnit}/${units.massUnit}`;
}

export function formatPower(kw: number, units: UnitPreferences): string {
  return `${Math.round(convertPower(kw, units.powerUnit)).toLocaleString()} ${units.powerUnit}`;
}

export function formatArea(ha: number, units: UnitPreferences, decimals = 1): string {
  return `${convertArea(ha, units.areaUnit).toFixed(decimals)} ${units.areaUnit}`;
}

export function formatCostPerMass(usdPerTonne: number, units: UnitPreferences, decimals = 2): string {
  const sym = currencySymbol(units.currency);
  const denom = convertMass(1, units.massUnit);
  const val = denom > 0 ? usdPerTonne / denom : 0;
  return `${sym}${val.toFixed(decimals)}/${units.massUnit}`;
}

export function formatVolume(bcm: number, units: UnitPreferences, decimals = 0): string {
  return `${convertVolume(bcm, units.volumeUnit).toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })} ${units.volumeUnit}`;
}

