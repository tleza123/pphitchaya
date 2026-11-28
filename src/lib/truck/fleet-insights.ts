import { formatMoney } from '../payroll/money';
import { formatThaiDate, formatThaiMonth, monthDates } from '../payroll/dates';
import {
  TruckAnalyticsBucket,
  TruckAnalyticsResult,
  TruckAnalyticsTotals,
  TruckAnalyticsTruck,
  TruckCustomerSummary,
  TruckOriginSummary,
  TruckReportPeriod,
  TruckRouteSummary
} from './types';

export type FleetHealthStatus = 'healthy' | 'watch' | 'risk';
export type FleetAlertSeverity = 'danger' | 'warning' | 'positive' | 'info';
export type TruckSegmentFilter = 'all' | 'high_volume' | 'low_or_idle' | 'unpriced';

export interface TruckInsight {
  truckId: string;
  plateNumber: string;
  driverName: string;
  status: 'ACTIVE' | 'SUSPENDED';
  totals: TruckAnalyticsTotals;
  activeDays: number;
  avgTripsPerActiveDay: number;
  avgDriverPayPerTripSatang: number;
  avgFuelPerTripSatang: number;
  avgBillingPerTripSatang: number;
  billingSatang: number;
  marginSatang: number;
  marginRate: number;
  revenuePerTonSatang: number;
  driverPayPerTonSatang: number;
  billableRate: number;
  tripShare: number;
  tonnageShare: number;
  unpricedTotalCount: number;
  missingWeightTripCount: number;
  invoicedSatang: number;
  unbilledReadySatang: number;
  unbilledReadyTripCount: number;
  weightKg: number;
  avgWeightKgPerLoadedTrip: number;
  isHighVolume: boolean;
  isLowOrIdle: boolean;
  hasUnpriced: boolean;
  hasDataGap: boolean;
  primaryBadge: {
    label: string;
    tone: 'good' | 'warn' | 'danger' | 'neutral';
  };
}

export interface FleetWeekdayPattern {
  weekday: number;
  shortLabel: string;
  fullLabel: string;
  activeDayCount: number;
  tripCount: number;
  weightKg: number;
  driverPaySatang: number;
  billingSatang: number;
  avgTripsPerDay: number;
}

export interface FleetHeatmapCell {
  key: string;
  label: string;
  shortLabel: string;
  weekday: number | null;
  weekIndex: number;
  tripCount: number;
  driverPaySatang: number;
  fuelCostSatang: number;
  totalCostSatang: number;
  billingSatang: number;
  weightKg: number;
  level: 0 | 1 | 2 | 3 | 4;
  weightLevel: 0 | 1 | 2 | 3 | 4;
}

export interface FleetAlert {
  id: string;
  severity: FleetAlertSeverity;
  category: string;
  title: string;
  detail: string;
  metricText: string;
  truckId?: string;
  href?: string;
}

export interface FleetSummary {
  hasBillingData: boolean;
  hasFuelData: boolean;
  hasWeightData: boolean;
  hasInvoiceActivity: boolean;
  tripCount: number;
  activeDays: number;
  avgTripsPerActiveDay: number;
  activeTruckCount: number;
  totalFleetCount: number;
  fleetUtilizationRate: number;
  billableTripCount: number;
  emptyTripCount: number;
  billableRate: number;
  driverPaySatang: number;
  fuelCostSatang: number;
  totalCostSatang: number;
  billingSatang: number;
  marginSatang: number;
  marginRate: number;
  driverPayShare: number;
  fuelCostShare: number;
  avgDriverPayPerTripSatang: number;
  avgCostPerTripSatang: number;
  avgBillingPerTripSatang: number;
  revenuePerTonSatang: number;
  driverPayPerTonSatang: number;
  marginPerTonSatang: number;
  unpricedDriverTripCount: number;
  unpricedBillingTripCount: number;
  unpricedTotalCount: number;
  missingWeightTripCount: number;
  weightedTripCount: number;
  weightCompletenessRate: number;
  invoicedTripCount: number;
  invoicedSatang: number;
  unbilledReadyTripCount: number;
  unbilledReadySatang: number;
  invoicedRate: number;
  pricingReadyRate: number;
  weightKg: number;
  avgWeightKgPerTrip: number;
  avgWeightKgPerLoadedTrip: number;
  healthStatus: FleetHealthStatus;
  healthLabel: string;
  healthNote: string;
  peakBucket: { key: string; label: string; tripCount: number; weightKg: number; driverPaySatang: number; billingSatang: number } | null;
  lowestActiveBucket: { key: string; label: string; tripCount: number; weightKg: number } | null;
}

export interface FleetInsights {
  summary: FleetSummary;
  trucks: TruckInsight[];
  routes: TruckRouteSummary[];
  customers: TruckCustomerSummary[];
  origins: TruckOriginSummary[];
  weekdays: FleetWeekdayPattern[];
  heatmapCells: FleetHeatmapCell[];
  alerts: FleetAlert[];
  segmentCounts: Record<TruckSegmentFilter, number>;
}

const WEEKDAY_META: Array<{ weekday: number; shortLabel: string; fullLabel: string }> = [
  { weekday: 1, shortLabel: 'จ.', fullLabel: 'วันจันทร์' },
  { weekday: 2, shortLabel: 'อ.', fullLabel: 'วันอังคาร' },
  { weekday: 3, shortLabel: 'พ.', fullLabel: 'วันพุธ' },
  { weekday: 4, shortLabel: 'พฤ.', fullLabel: 'วันพฤหัสบดี' },
  { weekday: 5, shortLabel: 'ศ.', fullLabel: 'วันศุกร์' },
  { weekday: 6, shortLabel: 'ส.', fullLabel: 'วันเสาร์' },
  { weekday: 0, shortLabel: 'อา.', fullLabel: 'วันอาทิตย์' }
];

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function formatTruckBucketLabel(key: string, period: TruckReportPeriod, short = false): string {
  if (period === 'year') return String(Number(key) + 543);
  if (period === 'month') {
    if (/^\d{4}-\d{2}$/.test(key)) {
      return short ? formatThaiDate(`${key}-01`, { month: 'short' }) : formatThaiMonth(key);
    }
    return key;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
    return formatThaiDate(key, short ? { day: 'numeric' } : { day: 'numeric', month: 'short', year: 'numeric' });
  }
  return key;
}

export function formatTons(weightKg: number): string {
  if (!Number.isFinite(weightKg) || weightKg <= 0) return '0';
  return new Intl.NumberFormat('th-TH', { maximumFractionDigits: 2 }).format(weightKg / 1000);
}

export function satangPerTon(satang: number, weightKg: number): number {
  if (!Number.isFinite(weightKg) || weightKg <= 0) return 0;
  return Math.round((satang * 1000) / weightKg);
}

function isoWeekday(dateKey: string): number {
  const date = new Date(`${dateKey}T12:00:00+07:00`);
  return date.getUTCDay();
}

function monBasedRow(jsDay: number): number {
  return jsDay === 0 ? 6 : jsDay - 1;
}

function levelFromRatio(value: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (value <= 0 || max <= 0) return 0;
  const ratio = value / max;
  if (ratio >= 0.8) return 4;
  if (ratio >= 0.55) return 3;
  if (ratio >= 0.3) return 2;
  return 1;
}

function buildTruckInsight(
  truck: TruckAnalyticsTruck,
  fleetTotalTrips: number,
  fleetTotalWeightKg: number,
  avgTripsPerTruck: number
): TruckInsight {
  const t = truck.totals;
  const activeDays = t.activeDays ?? truck.buckets.filter(b => b.tripCount > 0).length;
  const billingSatang = t.billingSatang || 0;
  const billableTrips = t.billableTripCount || 0;
  const emptyTrips = t.emptyTripCount || 0;
  const classifiedTrips = billableTrips + emptyTrips;
  const unpricedTotalCount = (t.unpricedDriverTripCount || 0) + (t.unpricedBillingTripCount || 0);
  const missingWeightTripCount = t.missingWeightTripCount || 0;
  const invoicedSatang = t.invoicedSatang || 0;
  const unbilledReadySatang = t.unbilledReadySatang || 0;
  const unbilledReadyTripCount = t.unbilledReadyTripCount || 0;
  const weightKg = t.weightKg || 0;
  const weightedTrips = t.weightedTripCount || 0;
  const avgWeightKgPerLoadedTrip = weightedTrips > 0 ? Math.round(weightKg / weightedTrips) : 0;

  const marginSatang = billingSatang - t.totalCostSatang;
  const marginRate = billingSatang > 0 ? round1((marginSatang / billingSatang) * 100) : 0;
  const revenuePerTonSatang = satangPerTon(billingSatang, weightKg);
  const driverPayPerTonSatang = satangPerTon(t.driverPaySatang, weightKg);
  const billableRate = classifiedTrips > 0 ? round1((billableTrips / classifiedTrips) * 100) : 100;
  const tripShare = fleetTotalTrips > 0 ? round1((t.tripCount / fleetTotalTrips) * 100) : 0;
  const tonnageShare = fleetTotalWeightKg > 0 ? round1((weightKg / fleetTotalWeightKg) * 100) : 0;
  const avgTripsPerActiveDay = activeDays > 0 ? round1(t.tripCount / activeDays) : 0;
  const avgDriverPayPerTripSatang = t.tripCount > 0 ? Math.round(t.driverPaySatang / t.tripCount) : 0;
  const avgFuelPerTripSatang = t.tripCount > 0 ? Math.round(t.fuelCostSatang / t.tripCount) : 0;
  const avgBillingPerTripSatang = billableTrips > 0 ? Math.round(billingSatang / billableTrips) : 0;

  const hasUnpriced = unpricedTotalCount > 0;
  const hasDataGap = hasUnpriced || missingWeightTripCount > 0;
  const isLowOrIdle = t.tripCount === 0 || (avgTripsPerTruck >= 4 && t.tripCount < avgTripsPerTruck * 0.5);
  const isHighVolume = t.tripCount > 0 && (avgTripsPerTruck === 0 || t.tripCount >= avgTripsPerTruck * 1.15);

  let primaryBadge: TruckInsight['primaryBadge'];
  if (billingSatang > 0 && marginSatang < 0) {
    primaryBadge = { label: 'ต้นทุนเกินรายได้', tone: 'danger' };
  } else if (hasUnpriced) {
    primaryBadge = { label: `รอตั้งราคา ${unpricedTotalCount}`, tone: 'warn' };
  } else if (missingWeightTripCount > 0) {
    primaryBadge = { label: `ค้างน้ำหนัก ${missingWeightTripCount}`, tone: 'warn' };
  } else if (t.tripCount === 0) {
    primaryBadge = { label: 'ยังไม่มีเที่ยววิ่ง', tone: 'neutral' };
  } else if (isHighVolume) {
    primaryBadge = { label: 'บรรทุกเด่น', tone: 'good' };
  } else {
    primaryBadge = { label: 'ปกติ', tone: 'neutral' };
  }

  return {
    truckId: truck.truckId,
    plateNumber: truck.plateNumber,
    driverName: truck.driverName || 'ไม่ระบุคนขับ',
    status: truck.status || 'ACTIVE',
    totals: t,
    activeDays,
    avgTripsPerActiveDay,
    avgDriverPayPerTripSatang,
    avgFuelPerTripSatang,
    avgBillingPerTripSatang,
    billingSatang,
    marginSatang,
    marginRate,
    revenuePerTonSatang,
    driverPayPerTonSatang,
    billableRate,
    tripShare,
    tonnageShare,
    unpricedTotalCount,
    missingWeightTripCount,
    invoicedSatang,
    unbilledReadySatang,
    unbilledReadyTripCount,
    weightKg,
    avgWeightKgPerLoadedTrip,
    isHighVolume,
    isLowOrIdle,
    hasUnpriced,
    hasDataGap,
    primaryBadge
  };
}

export function computeFleetInsights(
  result: TruckAnalyticsResult,
  selectedTruckId: string
): FleetInsights {
  const selectedTruck = selectedTruckId
    ? result.trucks.find(t => t.truckId === selectedTruckId)
    : undefined;

  const scopeTotals = selectedTruck ? selectedTruck.totals : result.totals;
  const scopeBuckets = selectedTruck ? selectedTruck.buckets : result.buckets;
  const scopeTrucks = selectedTruck ? [selectedTruck] : result.trucks;
  const scopeRoutes = (selectedTruck ? selectedTruck.routes : result.routes) || [];
  const scopeCustomers = (selectedTruck ? selectedTruck.customers : result.customers) || [];
  const scopeOrigins = (selectedTruck ? selectedTruck.origins : result.origins) || [];

  const fleetTrips = result.totals.tripCount;
  const fleetWeightKg = result.totals.weightKg || 0;
  const activeFleetForAvg = result.trucks.filter(t => t.totals.tripCount > 0);
  const avgTripsPerTruck = activeFleetForAvg.length > 0 ? fleetTrips / activeFleetForAvg.length : 0;

  const truckInsights = scopeTrucks
    .map(t =>
      buildTruckInsight(
        t,
        selectedTruck ? t.totals.tripCount : fleetTrips,
        selectedTruck ? (t.totals.weightKg || 0) : fleetWeightKg,
        avgTripsPerTruck
      )
    )
    .sort(
      (a, b) =>
        b.weightKg - a.weightKg ||
        b.totals.tripCount - a.totals.tripCount ||
        b.totals.driverPaySatang - a.totals.driverPaySatang ||
        a.plateNumber.localeCompare(b.plateNumber, 'th')
    );

  // Build heatmap cells
  const bucketByKey = new Map<string, TruckAnalyticsBucket>(scopeBuckets.map(b => [b.key, b]));
  let calendarKeys: string[];
  if (result.period === 'day' && result.months.length === 1 && /^\d{4}-\d{2}$/.test(result.months[0])) {
    const m = result.months[0];
    const allDates = monthDates(m);
    const maxDataDate = scopeBuckets.length > 0 ? scopeBuckets[scopeBuckets.length - 1].key : '';
    const cutoff = m === result.today.slice(0, 7)
      ? (maxDataDate > result.today ? maxDataDate : result.today)
      : allDates[allDates.length - 1];
    calendarKeys = allDates.filter(d => d <= cutoff);
  } else {
    calendarKeys = scopeBuckets.map(b => b.key);
  }

  const maxTripsInCell = Math.max(1, ...calendarKeys.map(k => bucketByKey.get(k)?.tripCount || 0));
  const maxWeightInCell = Math.max(1, ...calendarKeys.map(k => bucketByKey.get(k)?.weightKg || 0));
  const firstOffset = result.period === 'day' && calendarKeys.length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(calendarKeys[0])
    ? monBasedRow(isoWeekday(calendarKeys[0]))
    : 0;

  const weekdayAcc = new Map<
    number,
    { activeDayCount: number; tripCount: number; weightKg: number; driverPaySatang: number; billingSatang: number }
  >();
  for (const m of WEEKDAY_META) {
    weekdayAcc.set(m.weekday, { activeDayCount: 0, tripCount: 0, weightKg: 0, driverPaySatang: 0, billingSatang: 0 });
  }

  let peakBucket: FleetSummary['peakBucket'] = null;
  let lowestActiveBucket: FleetSummary['lowestActiveBucket'] = null;
  const heatmapCells: FleetHeatmapCell[] = [];

  calendarKeys.forEach((key, index) => {
    const b = bucketByKey.get(key);
    const tripCount = b?.tripCount || 0;
    const driverPaySatang = b?.driverPaySatang || 0;
    const fuelCostSatang = b?.fuelCostSatang || 0;
    const totalCostSatang = b?.totalCostSatang || 0;
    const billingSatang = b?.billingSatang || 0;
    const weightKg = b?.weightKg || 0;
    const label = formatTruckBucketLabel(key, result.period);
    const shortLabel = formatTruckBucketLabel(key, result.period, true);

    let wd: number | null = null;
    let weekIndex = index;
    if (result.period === 'day' && /^\d{4}-\d{2}-\d{2}$/.test(key)) {
      wd = isoWeekday(key);
      weekIndex = Math.floor((firstOffset + index) / 7);
      if (tripCount > 0) {
        const acc = weekdayAcc.get(wd)!;
        acc.activeDayCount += 1;
        acc.tripCount += tripCount;
        acc.weightKg += weightKg;
        acc.driverPaySatang += driverPaySatang;
        acc.billingSatang += billingSatang;
      }
    }

    if (tripCount > 0) {
      if (
        !peakBucket ||
        tripCount > peakBucket.tripCount ||
        (tripCount === peakBucket.tripCount && weightKg > peakBucket.weightKg) ||
        (tripCount === peakBucket.tripCount && weightKg === peakBucket.weightKg && (billingSatang || driverPaySatang) > (peakBucket.billingSatang || peakBucket.driverPaySatang))
      ) {
        peakBucket = { key, label, tripCount, weightKg, driverPaySatang, billingSatang };
      }
      if (!lowestActiveBucket || tripCount < lowestActiveBucket.tripCount) {
        lowestActiveBucket = { key, label, tripCount, weightKg };
      }
    }

    heatmapCells.push({
      key,
      label,
      shortLabel,
      weekday: wd,
      weekIndex,
      tripCount,
      driverPaySatang,
      fuelCostSatang,
      totalCostSatang,
      billingSatang,
      weightKg,
      level: levelFromRatio(tripCount, maxTripsInCell),
      weightLevel: levelFromRatio(weightKg, maxWeightInCell)
    });
  });

  const weekdays: FleetWeekdayPattern[] = WEEKDAY_META.map(meta => {
    const acc = weekdayAcc.get(meta.weekday)!;
    return {
      weekday: meta.weekday,
      shortLabel: meta.shortLabel,
      fullLabel: meta.fullLabel,
      activeDayCount: acc.activeDayCount,
      tripCount: acc.tripCount,
      weightKg: acc.weightKg,
      driverPaySatang: acc.driverPaySatang,
      billingSatang: acc.billingSatang,
      avgTripsPerDay: acc.activeDayCount > 0 ? round1(acc.tripCount / acc.activeDayCount) : 0
    };
  });

  // Summary metrics
  const tripCount = scopeTotals.tripCount;
  const activeDays = scopeTotals.activeDays ?? scopeBuckets.filter(b => b.tripCount > 0).length;
  const avgTripsPerActiveDay = activeDays > 0 ? round1(tripCount / activeDays) : 0;
  const activeTruckCount = scopeTrucks.filter(t => t.totals.tripCount > 0).length;
  const totalFleetCount = scopeTrucks.length;
  const fleetUtilizationRate = totalFleetCount > 0 ? round1((activeTruckCount / totalFleetCount) * 100) : 0;

  const billableTripCount = scopeTotals.billableTripCount || 0;
  const emptyTripCount = scopeTotals.emptyTripCount || 0;
  const classifiedTrips = billableTripCount + emptyTripCount;
  const billableRate = classifiedTrips > 0 ? round1((billableTripCount / classifiedTrips) * 100) : (tripCount > 0 ? 100 : 0);

  const driverPaySatang = scopeTotals.driverPaySatang;
  const fuelCostSatang = scopeTotals.fuelCostSatang;
  const totalCostSatang = scopeTotals.totalCostSatang;
  const billingSatang = scopeTotals.billingSatang || 0;
  const hasBillingData = billingSatang > 0;
  const hasFuelData = fuelCostSatang > 0;

  const weightKg = scopeTotals.weightKg || 0;
  const hasWeightData = weightKg > 0;
  const weightedTripCount = scopeTotals.weightedTripCount || 0;
  const missingWeightTripCount = scopeTotals.missingWeightTripCount || 0;
  const weightCompletenessRate = billableTripCount > 0
    ? round1(Math.max(0, ((billableTripCount - missingWeightTripCount) / billableTripCount) * 100))
    : 100;

  const avgWeightKgPerTrip = tripCount > 0 ? Math.round(weightKg / tripCount) : 0;
  const avgWeightKgPerLoadedTrip = weightedTripCount > 0 ? Math.round(weightKg / weightedTripCount) : avgWeightKgPerTrip;

  const marginSatang = billingSatang - totalCostSatang;
  const marginRate = hasBillingData ? round1((marginSatang / billingSatang) * 100) : 0;
  const driverPayShare = totalCostSatang > 0 ? round1((driverPaySatang / totalCostSatang) * 100) : 0;
  const fuelCostShare = totalCostSatang > 0 ? round1((fuelCostSatang / totalCostSatang) * 100) : 0;

  const avgDriverPayPerTripSatang = tripCount > 0 ? Math.round(driverPaySatang / tripCount) : 0;
  const avgCostPerTripSatang = tripCount > 0 ? Math.round(totalCostSatang / tripCount) : 0;
  const avgBillingPerTripSatang = billableTripCount > 0
    ? Math.round(billingSatang / billableTripCount)
    : (tripCount > 0 && hasBillingData ? Math.round(billingSatang / tripCount) : 0);

  const revenuePerTonSatang = satangPerTon(billingSatang, weightKg);
  const driverPayPerTonSatang = satangPerTon(driverPaySatang, weightKg);
  const marginPerTonSatang = satangPerTon(marginSatang, weightKg);

  const unpricedDriverTripCount = scopeTotals.unpricedDriverTripCount || 0;
  const unpricedBillingTripCount = scopeTotals.unpricedBillingTripCount || 0;
  const unpricedTotalCount = unpricedDriverTripCount + unpricedBillingTripCount;
  const pricingReadyRate = tripCount > 0
    ? round1(Math.max(0, ((tripCount - Math.min(tripCount, Math.max(unpricedDriverTripCount, unpricedBillingTripCount))) / tripCount) * 100))
    : 100;

  const invoicedTripCount = scopeTotals.invoicedTripCount || 0;
  const invoicedSatang = scopeTotals.invoicedSatang || 0;
  const unbilledReadyTripCount = scopeTotals.unbilledReadyTripCount || 0;
  const unbilledReadySatang = scopeTotals.unbilledReadySatang || 0;
  const hasInvoiceActivity = invoicedTripCount > 0 || unbilledReadyTripCount > 0;
  const invoicedRate = billingSatang > 0
    ? round1((invoicedSatang / billingSatang) * 100)
    : billableTripCount > 0
      ? round1((invoicedTripCount / billableTripCount) * 100)
      : 0;

  // Health verdict computed strictly from real cargo & billing metrics
  let healthStatus: FleetHealthStatus = 'healthy';
  let healthLabel = 'การบรรทุกและเดินรถคล่องตัว';
  let healthNote = 'อัตราเที่ยวมีรายได้ ความครบถ้วนของน้ำหนัก และต้นทุนอยู่ในเกณฑ์ดี';

  if (tripCount === 0) {
    healthStatus = 'healthy';
    healthLabel = 'ยังไม่มีเที่ยวบรรทุกในช่วงนี้';
    healthNote = 'เลือกช่วงเวลาอื่นเพื่อตรวจสอบปริมาณบรรทุก เส้นทาง และความพร้อมวางบิล';
  } else if (
    (hasBillingData && marginSatang < 0) ||
    unpricedBillingTripCount >= 3 ||
    unpricedDriverTripCount >= 3 ||
    missingWeightTripCount >= 3
  ) {
    healthStatus = 'risk';
    healthLabel = 'มีจุดเสี่ยงที่ต้องแก้ไข';
    healthNote = hasBillingData && marginSatang < 0
      ? 'ต้นทุนเดินรถสูงกว่ายอดเรียกเก็บลูกค้า ควรทบทวนอัตราค่าขนส่งและเส้นทางทันที'
      : missingWeightTripCount >= 3
        ? `มีเที่ยวบรรทุกที่ยังไม่ได้ลงน้ำหนัก ${missingWeightTripCount} เที่ยว ทำให้ไม่สามารถออกใบวางบิลได้`
        : `พบเที่ยววิ่งรอตั้งราคา ${unpricedTotalCount} รายการ เสี่ยงรายได้วางบิลและค่าแรงตกหล่น`;
  } else if (
    unpricedTotalCount > 0 ||
    missingWeightTripCount > 0 ||
    unbilledReadySatang > 0 ||
    (classifiedTrips >= 4 && billableRate < 80) ||
    (!selectedTruck && totalFleetCount >= 2 && fleetUtilizationRate < 70)
  ) {
    healthStatus = 'watch';
    healthLabel = 'ควรติดตามงานบรรทุกและวางบิล';
    healthNote = unpricedTotalCount > 0 || missingWeightTripCount > 0
      ? `มีข้อมูลค้างก่อนวางบิล (รอราคา ${unpricedTotalCount} · ค้างน้ำหนัก ${missingWeightTripCount}) ควรอัปเดตให้ครบ`
      : unbilledReadySatang > 0
        ? `มียอดพร้อมวางบิลค้างอยู่ ฿${formatMoney(unbilledReadySatang)} (${unbilledReadyTripCount} เที่ยว)`
        : classifiedTrips >= 4 && billableRate < 80
          ? `สัดส่วนรถเปล่าอยู่ที่ ${round1(100 - billableRate)}% ควรวางแผนจับคู่เที่ยวขากลับ`
          : `มีรถใช้งานจริง ${activeTruckCount} จาก ${totalFleetCount} คัน (${fleetUtilizationRate}%)`;
  } else if (hasBillingData) {
    healthNote = `ส่วนต่างหลังค่าขนส่ง ${marginRate}%${hasWeightData ? ` · บรรทุกรวม ${formatTons(weightKg)} ตัน` : ''}`;
  }

  // Actionable Cargo & Fleet Alerts (CFO + Ops + Pricing + Board + Plan)
  const alerts: FleetAlert[] = [];

  if (missingWeightTripCount > 0) {
    alerts.push({
      id: 'missing-weight',
      severity: missingWeightTripCount >= 3 ? 'danger' : 'warning',
      category: 'ข้อมูลบรรทุก',
      title: `ยังไม่ลงน้ำหนักสินค้า ${missingWeightTripCount} เที่ยว`,
      detail: 'ระบบต้องมีข้อมูลน้ำหนักบรรทุกก่อนจึงจะออกใบวางบิลลูกค้าได้ ควรอัปเดตตั๋วน้ำหนักให้ครบ',
      metricText: `${missingWeightTripCount} เที่ยว`
    });
  }

  if (unpricedBillingTripCount > 0 || unpricedDriverTripCount > 0) {
    const parts: string[] = [];
    if (unpricedBillingTripCount > 0) parts.push(`รอราคาลูกค้า ${unpricedBillingTripCount} เที่ยว`);
    if (unpricedDriverTripCount > 0) parts.push(`รอค่าเที่ยวคนขับ ${unpricedDriverTripCount} เที่ยว`);
    alerts.push({
      id: 'unpriced-trips',
      severity: unpricedTotalCount >= 3 ? 'danger' : 'warning',
      category: 'ราคาและรายได้',
      title: 'พบเที่ยววิ่งที่ยังไม่ได้ตั้งราคา',
      detail: `${parts.join(' · ')} ควรกำหนดราคาในตารางเส้นทางเพื่อป้องกันรายได้รั่วไหลก่อนปิดรอบ`,
      metricText: `${unpricedTotalCount} รายการ`
    });
  }

  if (hasBillingData && marginSatang < 0) {
    alerts.push({
      id: 'negative-margin',
      severity: 'danger',
      category: 'กำไรและต้นทุน',
      title: 'ต้นทุนเดินรถสูงกว่ายอดเรียกเก็บลูกค้า',
      detail: `เรียกเก็บ ฿${formatMoney(billingSatang)} แต่ต้นทุนรวม ฿${formatMoney(totalCostSatang)} ควรทบทวนราคาต่อเที่ยวหรือสัดส่วนรถเปล่า`,
      metricText: `${marginRate}%`
    });
  }

  if (unbilledReadySatang > 0 && unbilledReadyTripCount > 0) {
    alerts.push({
      id: 'unbilled-ready',
      severity: 'warning',
      category: 'กระแสเงินสด',
      title: `มียอดพร้อมวางบิลรอออกใบแจ้งหนี้ ${unbilledReadyTripCount} เที่ยว`,
      detail: `น้ำหนักและราคาครบพร้อมเรียกเก็บแล้ว รวม ฿${formatMoney(unbilledReadySatang)} สามารถไปออกใบวางบิลเพื่อเร่งรอบรับเงินได้ทันที`,
      metricText: `฿${formatMoney(unbilledReadySatang)}`,
      href: '/truck/billing'
    });
  }

  if (classifiedTrips >= 4 && billableRate < 80) {
    const emptyPct = round1(100 - billableRate);
    alerts.push({
      id: 'empty-trips',
      severity: 'warning',
      category: 'การใช้กำลังรถ',
      title: `สัดส่วนเที่ยวรถเปล่าสูง (${emptyPct}%)`,
      detail: `มีเที่ยวรถเปล่า/ไม่เรียกเก็บ ${emptyTripCount} จาก ${classifiedTrips} เที่ยว การจับคู่ขนสินค้าขากลับจะเพิ่มกำไรต่อคันได้โดยตรง`,
      metricText: `${emptyTripCount} เที่ยว`
    });
  }

  // Low-yield route alert (Pricing/CFO lens)
  const pricedRoutes = scopeRoutes.filter(r => r.billingSatang > 0 && r.tripCount >= 2);
  if (pricedRoutes.length >= 2) {
    const worstRoute = [...pricedRoutes].sort(
      (a, b) => (a.billingSatang - a.driverPaySatang) / a.billingSatang - (b.billingSatang - b.driverPaySatang) / b.billingSatang
    )[0];
    const worstMargin = round1(((worstRoute.billingSatang - worstRoute.driverPaySatang) / worstRoute.billingSatang) * 100);
    if (worstMargin < 65) {
      alerts.push({
        id: `low-yield-${worstRoute.routeKey}`,
        severity: 'info',
        category: 'อัตราราคาเส้นทาง',
        title: `เส้นทางส่วนต่างต่ำสุด: ${worstRoute.routeKey}`,
        detail: `ส่วนต่างหลังหักค่าเที่ยวอยู่ที่ ${worstMargin}% (${worstRoute.tripCount} เที่ยว) ควรพิจารณาทบทวนราคาค่าขนส่งหรือควบคุมต้นทุนเที่ยว`,
        metricText: `ส่วนต่าง ${worstMargin}%`
      });
    }
  }

  if (!selectedTruck) {
    const idleTrucks = truckInsights.filter(t => t.totals.tripCount === 0 && t.status !== 'SUSPENDED');
    if (idleTrucks.length > 0 && tripCount > 0) {
      const plates = idleTrucks.slice(0, 3).map(t => t.plateNumber).join(', ');
      alerts.push({
        id: 'idle-trucks',
        severity: 'warning',
        category: 'กำลังรถว่าง',
        title: `มีรถที่ยังไม่มีเที่ยวบรรทุก ${idleTrucks.length} คัน`,
        detail: `ทะเบียน ${plates}${idleTrucks.length > 3 ? ` และอีก ${idleTrucks.length - 3} คัน` : ''} ตรวจสอบสถานะซ่อมบำรุงหรือการกระจายคิวงาน`,
        metricText: `${activeTruckCount}/${totalFleetCount} คัน`,
        truckId: idleTrucks.length === 1 ? idleTrucks[0].truckId : undefined
      });
    }

    if (truckInsights.length >= 3 && tripCount >= 4) {
      const leader = truckInsights[0];
      if (leader && leader.tripShare >= 50) {
        alerts.push({
          id: `truck-conc-${leader.truckId}`,
          severity: 'info',
          category: 'ความเสี่ยงกองรถ',
          title: `งานบรรทุกกระจุกตัวที่รถ ${leader.plateNumber}`,
          detail: `รับภาระ ${leader.totals.tripCount} เที่ยว (${leader.tripShare}% ของทั้งหมด${leader.weightKg > 0 ? ` · ${formatTons(leader.weightKg)} ตัน` : ''}) ควรวางแผนซ่อมบำรุงล่วงหน้า`,
          metricText: `${leader.tripShare}% ของเที่ยว`,
          truckId: leader.truckId
        });
      }
    }
  }

  if (scopeCustomers.length >= 2 && hasBillingData) {
    const topCustomer = scopeCustomers[0];
    const share = round1((topCustomer.billingSatang / billingSatang) * 100);
    if (share >= 55) {
      alerts.push({
        id: `cust-conc-${topCustomer.customerKey}`,
        severity: 'info',
        category: 'ความเสี่ยงลูกค้า',
        title: `รายได้กระจุกตัวที่ ${topCustomer.customerName}`,
        detail: `คิดเป็น ${share}% ของยอดเรียกเก็บทั้งหมด (฿${formatMoney(topCustomer.billingSatang)}) ควรกระจายฐานลูกค้าเพิ่มความมั่นคง`,
        metricText: `${share}% ของรายได้`
      });
    }
  }

  if (scopeRoutes.length > 0 && tripCount > 0) {
    const topRoute = scopeRoutes[0];
    const routeShare = round1((topRoute.tripCount / tripCount) * 100);
    alerts.push({
      id: 'top-route',
      severity: 'positive',
      category: 'เส้นทางทำเงินหลัก',
      title: `เส้นทางบรรทุกหนาแน่นที่สุด: ${topRoute.routeKey}`,
      detail: `วิ่ง ${topRoute.tripCount} เที่ยว (${routeShare}%)${topRoute.weightKg > 0 ? ` · ปริมาณ ${formatTons(topRoute.weightKg)} ตัน` : ''} · ค่าเที่ยว ฿${formatMoney(topRoute.driverPaySatang)}`,
      metricText: topRoute.weightKg > 0 ? `${formatTons(topRoute.weightKg)} ตัน` : `${topRoute.tripCount} เที่ยว`
    });
  }

  const order: Record<FleetAlertSeverity, number> = { danger: 0, warning: 1, info: 2, positive: 3 };
  alerts.sort((a, b) => order[a.severity] - order[b.severity]);

  const segmentCounts: Record<TruckSegmentFilter, number> = {
    all: truckInsights.length,
    high_volume: truckInsights.filter(t => t.isHighVolume).length,
    low_or_idle: truckInsights.filter(t => t.isLowOrIdle).length,
    unpriced: truckInsights.filter(t => t.hasDataGap).length
  };

  return {
    summary: {
      hasBillingData,
      hasFuelData,
      hasWeightData,
      hasInvoiceActivity,
      tripCount,
      activeDays,
      avgTripsPerActiveDay,
      activeTruckCount,
      totalFleetCount,
      fleetUtilizationRate,
      billableTripCount,
      emptyTripCount,
      billableRate,
      driverPaySatang,
      fuelCostSatang,
      totalCostSatang,
      billingSatang,
      marginSatang,
      marginRate,
      driverPayShare,
      fuelCostShare,
      avgDriverPayPerTripSatang,
      avgCostPerTripSatang,
      avgBillingPerTripSatang,
      revenuePerTonSatang,
      driverPayPerTonSatang,
      marginPerTonSatang,
      unpricedDriverTripCount,
      unpricedBillingTripCount,
      unpricedTotalCount,
      missingWeightTripCount,
      weightedTripCount,
      weightCompletenessRate,
      invoicedTripCount,
      invoicedSatang,
      unbilledReadyTripCount,
      unbilledReadySatang,
      invoicedRate,
      pricingReadyRate,
      weightKg,
      avgWeightKgPerTrip,
      avgWeightKgPerLoadedTrip,
      healthStatus,
      healthLabel,
      healthNote,
      peakBucket,
      lowestActiveBucket
    },
    trucks: truckInsights,
    routes: scopeRoutes,
    customers: scopeCustomers,
    origins: scopeOrigins,
    weekdays,
    heatmapCells,
    alerts: alerts.slice(0, 6),
    segmentCounts
  };
}
