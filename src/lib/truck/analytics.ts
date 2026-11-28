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
  TruckCustomerSummary,
  TruckOriginSummary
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
    missingWeightTripCount: 0,
    weightedTripCount: 0,
    invoicedTripCount: 0,
    invoicedSatang: 0,
    unbilledReadyTripCount: 0,
    unbilledReadySatang: 0,
    completedTripCount: 0,
    openTripCount: 0,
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
    missingWeightTripCount: 0,
    weightedTripCount: 0,
    invoicedTripCount: 0,
    invoicedSatang: 0,
    unbilledReadyTripCount: 0,
    unbilledReadySatang: 0,
    completedTripCount: 0,
    openTripCount: 0,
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
  missingWeightTripCount: number;
  weightedTripCount: number;
  invoicedTripCount: number;
  invoicedSatang: number;
  unbilledReadyTripCount: number;
  unbilledReadySatang: number;
  completedTripCount: number;
  openTripCount: number;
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
  target.missingWeightTripCount = (target.missingWeightTripCount || 0) + source.missingWeightTripCount;
  target.weightedTripCount = (target.weightedTripCount || 0) + source.weightedTripCount;
  target.invoicedTripCount = (target.invoicedTripCount || 0) + source.invoicedTripCount;
  target.invoicedSatang = (target.invoicedSatang || 0) + source.invoicedSatang;
  target.unbilledReadyTripCount = (target.unbilledReadyTripCount || 0) + source.unbilledReadyTripCount;
  target.unbilledReadySatang = (target.unbilledReadySatang || 0) + source.unbilledReadySatang;
  target.completedTripCount = (target.completedTripCount || 0) + source.completedTripCount;
  target.openTripCount = (target.openTripCount || 0) + source.openTripCount;
  target.weightKg = (target.weightKg || 0) + source.weightKg;

  requireCondition(Number.isSafeInteger(target.tripCount), 'TRIP_COUNT_OVERFLOW');
  requireCondition(Number.isSafeInteger(target.driverPaySatang), 'MONEY_OVERFLOW');
  requireCondition(Number.isSafeInteger(target.fuelCostSatang), 'MONEY_OVERFLOW');
  requireCondition(Number.isSafeInteger(target.totalCostSatang), 'MONEY_OVERFLOW');
  requireCondition(Number.isSafeInteger(target.billingSatang), 'MONEY_OVERFLOW');
  requireCondition(Number.isSafeInteger(target.invoicedSatang), 'MONEY_OVERFLOW');
  requireCondition(Number.isSafeInteger(target.unbilledReadySatang), 'MONEY_OVERFLOW');
}

function addRoute(
  map: Map<string, TruckRouteSummary>,
  origin: string,
  destination: string,
  driverPaySatang: number,
  billingSatang: number,
  weightKg: number,
  hasWeight: boolean
) {
  const routeKey = `${origin} → ${destination}`;
  const entry = map.get(routeKey) || {
    routeKey,
    origin,
    destination,
    tripCount: 0,
    driverPaySatang: 0,
    billingSatang: 0,
    weightKg: 0,
    weightedTripCount: 0
  };
  entry.tripCount += 1;
  entry.driverPaySatang += driverPaySatang;
  entry.billingSatang += billingSatang;
  entry.weightKg += weightKg;
  entry.weightedTripCount = (entry.weightedTripCount || 0) + (hasWeight ? 1 : 0);
  map.set(routeKey, entry);
}

function addCustomer(
  map: Map<string, TruckCustomerSummary>,
  customerKey: string,
  customerName: string,
  driverPaySatang: number,
  billingSatang: number,
  weightKg: number,
  hasWeight: boolean,
  invoicedSatang: number,
  unbilledReadySatang: number
) {
  const entry = map.get(customerKey) || {
    customerKey,
    customerName,
    tripCount: 0,
    driverPaySatang: 0,
    billingSatang: 0,
    weightKg: 0,
    weightedTripCount: 0,
    invoicedSatang: 0,
    unbilledReadySatang: 0
  };
  entry.tripCount += 1;
  entry.driverPaySatang += driverPaySatang;
  entry.billingSatang += billingSatang;
  entry.weightKg += weightKg;
  entry.weightedTripCount = (entry.weightedTripCount || 0) + (hasWeight ? 1 : 0);
  entry.invoicedSatang = (entry.invoicedSatang || 0) + invoicedSatang;
  entry.unbilledReadySatang = (entry.unbilledReadySatang || 0) + unbilledReadySatang;
  map.set(customerKey, entry);
}

function addOrigin(
  map: Map<string, TruckOriginSummary>,
  originName: string,
  driverPaySatang: number,
  billingSatang: number,
  weightKg: number,
  hasWeight: boolean
) {
  const entry = map.get(originName) || {
    originName,
    tripCount: 0,
    driverPaySatang: 0,
    billingSatang: 0,
    weightKg: 0,
    weightedTripCount: 0
  };
  entry.tripCount += 1;
  entry.driverPaySatang += driverPaySatang;
  entry.billingSatang += billingSatang;
  entry.weightKg += weightKg;
  entry.weightedTripCount += hasWeight ? 1 : 0;
  map.set(originName, entry);
}

function sortRoutes(map: Map<string, TruckRouteSummary>): TruckRouteSummary[] {
  return [...map.values()].sort(
    (a, b) =>
      b.weightKg - a.weightKg ||
      b.tripCount - a.tripCount ||
      b.billingSatang - a.billingSatang ||
      a.routeKey.localeCompare(b.routeKey, 'th')
  );
}

function sortCustomers(map: Map<string, TruckCustomerSummary>): TruckCustomerSummary[] {
  return [...map.values()].sort(
    (a, b) =>
      b.billingSatang - a.billingSatang ||
      b.weightKg - a.weightKg ||
      b.tripCount - a.tripCount ||
      a.customerName.localeCompare(b.customerName, 'th')
  );
}

function sortOrigins(map: Map<string, TruckOriginSummary>): TruckOriginSummary[] {
  return [...map.values()].sort(
    (a, b) =>
      b.weightKg - a.weightKg ||
      b.tripCount - a.tripCount ||
      b.billingSatang - a.billingSatang ||
      a.originName.localeCompare(b.originName, 'th')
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
  const globalOrigins = new Map<string, TruckOriginSummary>();
  const truckRoutesMap = new Map<string, Map<string, TruckRouteSummary>>();
  const truckCustomersMap = new Map<string, Map<string, TruckCustomerSummary>>();
  const truckOriginsMap = new Map<string, Map<string, TruckOriginSummary>>();

  const allTrucksMap = new Map<string, TruckDoc>();
  for (const t of trucks) {
    allTrucksMap.set(t.truckId, t);
  }

  if (period !== 'day') {
    for (const m of months) {
      const key = period === 'month' ? m : m.slice(0, 4);
      if (!globalBucketMap.has(key)) {
        globalBucketMap.set(key, createEmptyBucket(key));
      }
    }
  }

  for (const monthKey of months) {
    const records = recordsByMonth.get(monthKey) || [];
    for (const record of records) {
      validateSatang(record.totalDriverPaySatang);
      validateSatang(record.fuelCostSatang);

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
      if (!truckOriginsMap.has(record.truckId)) truckOriginsMap.set(record.truckId, new Map());
      const tRoutes = truckRoutesMap.get(record.truckId)!;
      const tCustomers = truckCustomersMap.get(record.truckId)!;
      const tOrigins = truckOriginsMap.get(record.truckId)!;

      let billingSatang = 0;
      let billableTripCount = 0;
      let emptyTripCount = 0;
      let unpricedDriverTripCount = 0;
      let unpricedBillingTripCount = 0;
      let missingWeightTripCount = 0;
      let weightedTripCount = 0;
      let invoicedTripCount = 0;
      let invoicedSatang = 0;
      let unbilledReadyTripCount = 0;
      let unbilledReadySatang = 0;
      let completedTripCount = 0;
      let openTripCount = 0;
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
        const hasValidWeightNumber = typeof trip.weightKg === 'number' && Number.isFinite(trip.weightKg) && trip.weightKg >= 0;
        const hasPositiveWeight = hasValidWeightNumber && (trip.weightKg as number) > 0;
        const tripWeight = hasPositiveWeight ? Math.round(trip.weightKg as number) : 0;

        let tripInvoicedSatang = 0;
        let tripUnbilledReadySatang = 0;

        if (isBillable) {
          billableTripCount += 1;
          billingSatang += tripBilling;
          if (trip.billingSatang == null) unpricedBillingTripCount += 1;
          if (!hasValidWeightNumber) missingWeightTripCount += 1;

          if (trip.invoiceId) {
            invoicedTripCount += 1;
            invoicedSatang += tripBilling;
            tripInvoicedSatang = tripBilling;
          } else if (trip.billingSatang != null && hasValidWeightNumber && Boolean(trip.customerId || trip.customerName)) {
            unbilledReadyTripCount += 1;
            unbilledReadySatang += tripBilling;
            tripUnbilledReadySatang = tripBilling;
          }
        } else {
          emptyTripCount += 1;
        }

        if (trip.driverPaySatang == null) {
          unpricedDriverTripCount += 1;
        }
        if (hasPositiveWeight) {
          weightedTripCount += 1;
          weightKg += tripWeight;
        }
        if (trip.status === 'OPEN' || (!trip.arrivalDate && trip.status !== 'COMPLETED')) {
          openTripCount += 1;
        } else {
          completedTripCount += 1;
        }

        const names = tripLocationNames(trip);
        addRoute(globalRoutes, names.origin, names.destination, safeDriver, tripBilling, tripWeight, hasPositiveWeight);
        addRoute(tRoutes, names.origin, names.destination, safeDriver, tripBilling, tripWeight, hasPositiveWeight);
        addOrigin(globalOrigins, names.origin, safeDriver, tripBilling, tripWeight, hasPositiveWeight);
        addOrigin(tOrigins, names.origin, safeDriver, tripBilling, tripWeight, hasPositiveWeight);

        if (isBillable) {
          const cName = (trip.customerName || '').trim() || 'ลูกค้าทั่วไป';
          const cKey = trip.customerId || cName;
          addCustomer(
            globalCustomers,
            cKey,
            cName,
            safeDriver,
            tripBilling,
            tripWeight,
            hasPositiveWeight,
            tripInvoicedSatang,
            tripUnbilledReadySatang
          );
          addCustomer(
            tCustomers,
            cKey,
            cName,
            safeDriver,
            tripBilling,
            tripWeight,
            hasPositiveWeight,
            tripInvoicedSatang,
            tripUnbilledReadySatang
          );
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
        missingWeightTripCount,
        weightedTripCount,
        invoicedTripCount,
        invoicedSatang,
        unbilledReadyTripCount,
        unbilledReadySatang,
        completedTripCount,
        openTripCount,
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

      let gBucket = globalBucketMap.get(key);
      if (!gBucket) {
        gBucket = createEmptyBucket(key);
        globalBucketMap.set(key, gBucket);
      }
      addBucketMetrics(gBucket, metrics);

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

      let tTotals = truckTotalsMap.get(record.truckId);
      if (!tTotals) {
        tTotals = createEmptyTotals();
        truckTotalsMap.set(record.truckId, tTotals);
      }
      addBucketMetrics(tTotals, metrics);
    }
  }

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
      missingWeightTripCount: bucket.missingWeightTripCount || 0,
      weightedTripCount: bucket.weightedTripCount || 0,
      invoicedTripCount: bucket.invoicedTripCount || 0,
      invoicedSatang: bucket.invoicedSatang || 0,
      unbilledReadyTripCount: bucket.unbilledReadyTripCount || 0,
      unbilledReadySatang: bucket.unbilledReadySatang || 0,
      completedTripCount: bucket.completedTripCount || 0,
      openTripCount: bucket.openTripCount || 0,
      weightKg: bucket.weightKg || 0
    });
  }
  totals.activeDays = globalActiveDates.size;

  const buckets = [...globalBucketMap.values()].sort((a, b) => a.key.localeCompare(b.key));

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
      customers: sortCustomers(truckCustomersMap.get(truck.truckId) || new Map()),
      origins: sortOrigins(truckOriginsMap.get(truck.truckId) || new Map())
    });
  }

  truckAnalyticsList.sort((a, b) => a.plateNumber.localeCompare(b.plateNumber, 'th'));

  return {
    period,
    today,
    months,
    totals,
    buckets,
    trucks: truckAnalyticsList,
    routes: sortRoutes(globalRoutes),
    customers: sortCustomers(globalCustomers),
    origins: sortOrigins(globalOrigins)
  };
}
