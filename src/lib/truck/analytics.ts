import { validateSatang, requireCondition } from '../payroll/money';
import { getTripCustomerChargeSatang, getTripDriverChargeSatang } from './pricing';
import { tripLocationNames } from './location-names';
import {
  TruckDoc,
  TruckDailyRecordDoc,
  TruckReportPeriod,
  TruckAnalyticsBucket,
  TruckAnalyticsTotals,
  TruckAnalyticsTruck,
  TruckAnalyticsResult,
  TruckRouteSummary,
  TruckCustomerSummary
} from './types';

function createEmptyBucket(key: string): TruckAnalyticsBucket {
  return {
    key,
    tripCount: 0,
    driverPaySatang: 0,
    fuelCostSatang: 0,
    totalCostSatang: 0,
    billingSatang: 0,
    billableTripCount: 0,
    emptyTripCount: 0,
    unpricedDriverTripCount: 0,
    unpricedBillingTripCount: 0,
    weightKg: 0,
    activeDays: 0
  };
}

function createEmptyTotals(): TruckAnalyticsTotals {
  return {
    tripCount: 0,
    driverPaySatang: 0,
    fuelCostSatang: 0,
    totalCostSatang: 0,
    billingSatang: 0,
    billableTripCount: 0,
    emptyTripCount: 0,
    unpricedDriverTripCount: 0,
    unpricedBillingTripCount: 0,
    weightKg: 0,
    activeDays: 0
  };
}

interface BucketMetricsInput {
  tripCount: number;
  driverPaySatang: number;
  fuelCostSatang: number;
  billingSatang: number;
  billableTripCount: number;
  emptyTripCount: number;
  unpricedDriverTripCount: number;
  unpricedBillingTripCount: number;
  weightKg: number;
}

function addBucketMetrics(target: TruckAnalyticsBucket | TruckAnalyticsTotals, source: BucketMetricsInput): void {
  target.tripCount += source.tripCount;
  target.driverPaySatang += source.driverPaySatang;
  target.fuelCostSatang += source.fuelCostSatang;
  target.totalCostSatang = target.driverPaySatang + target.fuelCostSatang;
  target.billingSatang = (target.billingSatang || 0) + source.billingSatang;
  target.billableTripCount = (target.billableTripCount || 0) + source.billableTripCount;
  target.emptyTripCount = (target.emptyTripCount || 0) + source.emptyTripCount;
  target.unpricedDriverTripCount = (target.unpricedDriverTripCount || 0) + source.unpricedDriverTripCount;
  target.unpricedBillingTripCount = (target.unpricedBillingTripCount || 0) + source.unpricedBillingTripCount;
  target.weightKg = (target.weightKg || 0) + source.weightKg;

  requireCondition(Number.isSafeInteger(target.tripCount), 'TRIP_COUNT_OVERFLOW');
  requireCondition(Number.isSafeInteger(target.driverPaySatang), 'MONEY_OVERFLOW');
  requireCondition(Number.isSafeInteger(target.fuelCostSatang), 'MONEY_OVERFLOW');
  requireCondition(Number.isSafeInteger(target.totalCostSatang), 'MONEY_OVERFLOW');
  requireCondition(Number.isSafeInteger(target.billingSatang), 'MONEY_OVERFLOW');
}

function addRoute(
  map: Map<string, TruckRouteSummary>,
  origin: string,
  destination: string,
  driverPaySatang: number,
  billingSatang: number,
  weightKg: number
) {
  const routeKey = `${origin} → ${destination}`;
  const entry = map.get(routeKey) || {
    routeKey,
    origin,
    destination,
    tripCount: 0,
    driverPaySatang: 0,
    billingSatang: 0,
    weightKg: 0
  };
  entry.tripCount += 1;
  entry.driverPaySatang += driverPaySatang;
  entry.billingSatang += billingSatang;
  entry.weightKg += weightKg;
  map.set(routeKey, entry);
}

function addCustomer(
  map: Map<string, TruckCustomerSummary>,
  customerKey: string,
  customerName: string,
  driverPaySatang: number,
  billingSatang: number,
  weightKg: number
) {
  const entry = map.get(customerKey) || {
    customerKey,
    customerName,
    tripCount: 0,
    driverPaySatang: 0,
    billingSatang: 0,
    weightKg: 0
  };
  entry.tripCount += 1;
  entry.driverPaySatang += driverPaySatang;
  entry.billingSatang += billingSatang;
  entry.weightKg += weightKg;
  map.set(customerKey, entry);
}

function sortRoutes(map: Map<string, TruckRouteSummary>): TruckRouteSummary[] {
  return [...map.values()].sort(
    (a, b) => b.tripCount - a.tripCount || b.billingSatang - a.billingSatang || a.routeKey.localeCompare(b.routeKey, 'th')
  );
}

function sortCustomers(map: Map<string, TruckCustomerSummary>): TruckCustomerSummary[] {
  return [...map.values()].sort(
    (a, b) => b.billingSatang - a.billingSatang || b.tripCount - a.tripCount || a.customerName.localeCompare(b.customerName, 'th')
  );
}

/**
 * Builds analytics buckets for truck operations over 'day', 'month', or 'year' periods.
 */
export function buildTruckAnalytics(
  recordsByMonth: Map<string, TruckDailyRecordDoc[]>,
  trucks: TruckDoc[],
  period: TruckReportPeriod,
  today: string,
  months: string[]
): TruckAnalyticsResult {
  requireCondition(
    period === 'day' || period === 'month' || period === 'year',
    'INVALID_PERIOD'
  );
  requireCondition(typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today), 'INVALID_TODAY');
  requireCondition(Array.isArray(months), 'INVALID_MONTHS');

  const globalBucketMap = new Map<string, TruckAnalyticsBucket>();
  const truckBucketMap = new Map<string, Map<string, TruckAnalyticsBucket>>();
  const truckTotalsMap = new Map<string, TruckAnalyticsTotals>();

  const globalActiveDates = new Set<string>();
  const globalBucketDates = new Map<string, Set<string>>();
  const truckActiveDates = new Map<string, Set<string>>();
  const truckBucketDates = new Map<string, Map<string, Set<string>>>();

  const globalRoutes = new Map<string, TruckRouteSummary>();
  const globalCustomers = new Map<string, TruckCustomerSummary>();
  const truckRoutesMap = new Map<string, Map<string, TruckRouteSummary>>();
  const truckCustomersMap = new Map<string, Map<string, TruckCustomerSummary>>();

  // Collect all trucks
  const allTrucksMap = new Map<string, TruckDoc>();
  for (const t of trucks) {
    allTrucksMap.set(t.truckId, t);
  }

  // Pre-populate period keys for non-day views to prevent missing empty intervals
  if (period !== 'day') {
    for (const m of months) {
      const key = period === 'month' ? m : m.slice(0, 4);
      if (!globalBucketMap.has(key)) {
        globalBucketMap.set(key, createEmptyBucket(key));
      }
    }
  }

  // Iterate through records for requested months
  for (const monthKey of months) {
    const records = recordsByMonth.get(monthKey) || [];
    for (const record of records) {
      validateSatang(record.totalDriverPaySatang);
      validateSatang(record.fuelCostSatang);

      // Register truck if not present
      if (!allTrucksMap.has(record.truckId)) {
        allTrucksMap.set(record.truckId, {
          truckId: record.truckId,
          plateNumber: record.plateNumberSnapshot || record.truckId,
          driverName: record.driverNameSnapshot || '',
          status: 'ACTIVE',
          revision: 1,
          createdAt: record.createdAt,
          updatedAt: record.updatedAt
        });
      }

      const key =
        period === 'day'
          ? record.dateKey
          : period === 'month'
          ? record.monthKey || record.dateKey.slice(0, 7)
          : record.dateKey.slice(0, 4);

      if (!truckRoutesMap.has(record.truckId)) truckRoutesMap.set(record.truckId, new Map());
      if (!truckCustomersMap.has(record.truckId)) truckCustomersMap.set(record.truckId, new Map());
      const tRoutes = truckRoutesMap.get(record.truckId)!;
      const tCustomers = truckCustomersMap.get(record.truckId)!;

      // Extract trip-level operational & financial insights cleanly
      let billingSatang = 0;
      let billableTripCount = 0;
      let emptyTripCount = 0;
      let unpricedDriverTripCount = 0;
      let unpricedBillingTripCount = 0;
      let weightKg = 0;

      const activeTrips = Array.isArray(record.trips)
        ? record.trips.filter(t => t && t.status !== 'CANCELLED')
        : [];

      for (const trip of activeTrips) {
        const isBillable = trip.billable !== false && Boolean(trip.customerId || trip.customerName || trip.billingSatang != null);
        const customerCharge = trip.billable === false ? null : getTripCustomerChargeSatang(trip);
        const tripBilling = customerCharge != null && Number.isSafeInteger(customerCharge) && customerCharge >= 0 ? customerCharge : 0;
        const tripDriver = getTripDriverChargeSatang(trip);
        const safeDriver = Number.isSafeInteger(tripDriver) && tripDriver >= 0 ? tripDriver : 0;
        const tripWeight = typeof trip.weightKg === 'number' && Number.isFinite(trip.weightKg) && trip.weightKg > 0
          ? Math.round(trip.weightKg)
          : 0;

        if (isBillable) {
          billableTripCount += 1;
          billingSatang += tripBilling;
          if (trip.billingSatang == null) unpricedBillingTripCount += 1;
        } else {
          emptyTripCount += 1;
        }

        if (trip.driverPaySatang == null) {
          unpricedDriverTripCount += 1;
        }
        weightKg += tripWeight;

        const names = tripLocationNames(trip);
        addRoute(globalRoutes, names.origin, names.destination, safeDriver, tripBilling, tripWeight);
        addRoute(tRoutes, names.origin, names.destination, safeDriver, tripBilling, tripWeight);

        if (isBillable) {
          const cName = (trip.customerName || '').trim() || 'ลูกค้าทั่วไป';
          const cKey = trip.customerId || cName;
          addCustomer(globalCustomers, cKey, cName, safeDriver, tripBilling, tripWeight);
          addCustomer(tCustomers, cKey, cName, safeDriver, tripBilling, tripWeight);
        }
      }

      const metrics: BucketMetricsInput = {
        tripCount: record.tripCount,
        driverPaySatang: record.totalDriverPaySatang,
        fuelCostSatang: record.fuelCostSatang,
        billingSatang,
        billableTripCount,
        emptyTripCount,
        unpricedDriverTripCount,
        unpricedBillingTripCount,
        weightKg
      };

      if (record.tripCount > 0) {
        globalActiveDates.add(record.dateKey);
        if (!globalBucketDates.has(key)) globalBucketDates.set(key, new Set());
        globalBucketDates.get(key)!.add(record.dateKey);

        if (!truckActiveDates.has(record.truckId)) truckActiveDates.set(record.truckId, new Set());
        truckActiveDates.get(record.truckId)!.add(record.dateKey);
        if (!truckBucketDates.has(record.truckId)) truckBucketDates.set(record.truckId, new Map());
        const tbMap = truckBucketDates.get(record.truckId)!;
        if (!tbMap.has(key)) tbMap.set(key, new Set());
        tbMap.get(key)!.add(record.dateKey);
      }

      // Update global bucket
      let gBucket = globalBucketMap.get(key);
      if (!gBucket) {
        gBucket = createEmptyBucket(key);
        globalBucketMap.set(key, gBucket);
      }
      addBucketMetrics(gBucket, metrics);

      // Update truck-specific bucket
      let tMap = truckBucketMap.get(record.truckId);
      if (!tMap) {
        tMap = new Map<string, TruckAnalyticsBucket>();
        truckBucketMap.set(record.truckId, tMap);
      }
      let tBucket = tMap.get(key);
      if (!tBucket) {
        tBucket = createEmptyBucket(key);
        tMap.set(key, tBucket);
      }
      addBucketMetrics(tBucket, metrics);

      // Update truck totals
      let tTotals = truckTotalsMap.get(record.truckId);
      if (!tTotals) {
        tTotals = createEmptyTotals();
        truckTotalsMap.set(record.truckId, tTotals);
      }
      addBucketMetrics(tTotals, metrics);
    }
  }

  // Pre-populate truck buckets for non-day views
  if (period !== 'day') {
    for (const truckId of allTrucksMap.keys()) {
      let tMap = truckBucketMap.get(truckId);
      if (!tMap) {
        tMap = new Map<string, TruckAnalyticsBucket>();
        truckBucketMap.set(truckId, tMap);
      }
      for (const m of months) {
        const key = period === 'month' ? m : m.slice(0, 4);
        if (!tMap.has(key)) {
          tMap.set(key, createEmptyBucket(key));
        }
      }
    }
  }

  // Finalize global activeDays & totals
  const totals = createEmptyTotals();
  for (const bucket of globalBucketMap.values()) {
    bucket.activeDays = globalBucketDates.get(bucket.key)?.size || 0;
    addBucketMetrics(totals, {
      tripCount: bucket.tripCount,
      driverPaySatang: bucket.driverPaySatang,
      fuelCostSatang: bucket.fuelCostSatang,
      billingSatang: bucket.billingSatang || 0,
      billableTripCount: bucket.billableTripCount || 0,
      emptyTripCount: bucket.emptyTripCount || 0,
      unpricedDriverTripCount: bucket.unpricedDriverTripCount || 0,
      unpricedBillingTripCount: bucket.unpricedBillingTripCount || 0,
      weightKg: bucket.weightKg || 0
    });
  }
  totals.activeDays = globalActiveDates.size;

  // Sort global buckets by key ascending
  const buckets = [...globalBucketMap.values()].sort((a, b) => a.key.localeCompare(b.key));

  // Build per-truck analytics
  const truckAnalyticsList: TruckAnalyticsTruck[] = [];
  for (const truck of allTrucksMap.values()) {
    const tTotals = truckTotalsMap.get(truck.truckId) || createEmptyTotals();
    tTotals.activeDays = truckActiveDates.get(truck.truckId)?.size || 0;
    const tMap = truckBucketMap.get(truck.truckId) || new Map<string, TruckAnalyticsBucket>();
    const tbDates = truckBucketDates.get(truck.truckId);
    const tBuckets = [...tMap.values()]
      .sort((a, b) => a.key.localeCompare(b.key))
      .map(b => ({ ...b, activeDays: tbDates?.get(b.key)?.size || 0 }));

    truckAnalyticsList.push({
      truckId: truck.truckId,
      plateNumber: truck.plateNumber,
      driverName: truck.driverName,
      status: truck.status,
      totals: tTotals,
      buckets: tBuckets,
      routes: sortRoutes(truckRoutesMap.get(truck.truckId) || new Map()),
      customers: sortCustomers(truckCustomersMap.get(truck.truckId) || new Map())
    });
  }

  // Sort trucks by plateNumber
  truckAnalyticsList.sort((a, b) => a.plateNumber.localeCompare(b.plateNumber, 'th'));

  return {
    period,
    today,
    months,
    totals,
    buckets,
    trucks: truckAnalyticsList,
    routes: sortRoutes(globalRoutes),
    customers: sortCustomers(globalCustomers)
  };
}
