import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTruckAnalytics } from '../src/lib/truck/analytics';
import { computeFleetInsights } from '../src/lib/truck/fleet-insights';
import { TruckDailyRecordDoc, TruckDoc } from '../src/lib/truck/types';

function makeTruck(truckId: string, plateNumber: string, driverName: string): TruckDoc {
  return {
    truckId,
    plateNumber,
    driverName,
    status: 'ACTIVE',
    revision: 1,
    createdAt: '2026-08-01T00:00:00.000Z',
    updatedAt: '2026-08-01T00:00:00.000Z'
  };
}

test('buildTruckAnalytics + computeFleetInsights compute cargo tonnage, yield/ton, billing readiness, origins, and alerts accurately', () => {
  const trucks = [
    makeTruck('t1', '82-4510', 'สมหมาย สายลุย'),
    makeTruck('t2', '83-1029', 'วิเชียร โชคดี'),
    makeTruck('t3', '84-9901', 'ประเสริฐ มั่นคง') // idle truck
  ];

  const records: TruckDailyRecordDoc[] = [
    {
      recordId: '2026-11-02_t1',
      dateKey: '2026-11-02',
      monthKey: '2026-11',
      truckId: 't1',
      plateNumberSnapshot: '82-4510',
      driverNameSnapshot: 'สมหมาย สายลุย',
      fuelCostSatang: 0,
      totalDriverPaySatang: 120000,
      tripCount: 3,
      trips: [
        {
          tripIndex: 1,
          pricingVersion: 3,
          fromLocation: 'บ่อดินลาดหลุมแก้ว',
          destinationMode: 'DEST_1',
          destinationName: 'แพล้นปูนบางใหญ่',
          driverPaySatang: 40000,
          billingSatang: 250000,
          billable: true,
          customerId: 'c1',
          customerName: 'บจก. คอนกรีตไทย',
          invoiceId: 'inv-1',
          weightKg: 20000,
          note: ''
        },
        {
          tripIndex: 2,
          pricingVersion: 3,
          fromLocation: 'บ่อดินลาดหลุมแก้ว',
          destinationMode: 'DEST_1',
          destinationName: 'แพล้นปูนบางใหญ่',
          driverPaySatang: 40000,
          billingSatang: 250000,
          billable: true,
          customerId: 'c1',
          customerName: 'บจก. คอนกรีตไทย',
          invoiceId: null,
          weightKg: 20000,
          note: ''
        },
        {
          tripIndex: 3,
          pricingVersion: 3,
          fromLocation: 'บ่อดินลาดหลุมแก้ว',
          destinationMode: 'DEST_1',
          destinationName: 'แพล้นปูนบางใหญ่',
          driverPaySatang: 40000,
          billingSatang: null,
          billable: true,
          customerId: 'c1',
          customerName: 'บจก. คอนกรีตไทย',
          weightKg: null,
          note: ''
        }
      ],
      photos: [],
      revision: 1,
      createdAt: '2026-11-02T00:00:00.000Z',
      updatedAt: '2026-11-02T00:00:00.000Z',
      updatedBy: 'owner'
    },
    {
      recordId: '2026-11-03_t2',
      dateKey: '2026-11-03',
      monthKey: '2026-11',
      truckId: 't2',
      plateNumberSnapshot: '83-1029',
      driverNameSnapshot: 'วิเชียร โชคดี',
      fuelCostSatang: 0,
      totalDriverPaySatang: 35000,
      tripCount: 1,
      trips: [
        {
          tripIndex: 1,
          pricingVersion: 3,
          fromLocation: 'ท่าทรายบางปะอิน',
          destinationMode: 'DEST_2',
          destinationName: 'โกดังรังสิต',
          driverPaySatang: 35000,
          billingSatang: null,
          billable: false,
          note: 'รถเปล่า'
        }
      ],
      photos: [],
      revision: 1,
      createdAt: '2026-11-03T00:00:00.000Z',
      updatedAt: '2026-11-03T00:00:00.000Z',
      updatedBy: 'owner'
    }
  ];

  const byMonth = new Map<string, TruckDailyRecordDoc[]>([['2026-11', records]]);
  const analytics = buildTruckAnalytics(byMonth, trucks, 'day', '2026-11-10', ['2026-11']);

  assert.equal(analytics.totals.tripCount, 4);
  assert.equal(analytics.totals.driverPaySatang, 155000);
  assert.equal(analytics.totals.billingSatang, 500000);
  assert.equal(analytics.totals.billableTripCount, 3);
  assert.equal(analytics.totals.emptyTripCount, 1);
  assert.equal(analytics.totals.unpricedBillingTripCount, 1);
  assert.equal(analytics.totals.missingWeightTripCount, 1);
  assert.equal(analytics.totals.weightedTripCount, 2);
  assert.equal(analytics.totals.invoicedTripCount, 1);
  assert.equal(analytics.totals.invoicedSatang, 250000);
  assert.equal(analytics.totals.unbilledReadyTripCount, 1);
  assert.equal(analytics.totals.unbilledReadySatang, 250000);
  assert.equal(analytics.totals.weightKg, 40000);
  assert.equal(analytics.routes?.[0].routeKey, 'บ่อดินลาดหลุมแก้ว → แพล้นปูนบางใหญ่');
  assert.equal(analytics.customers?.[0].customerName, 'บจก. คอนกรีตไทย');
  assert.equal(analytics.origins?.[0].originName, 'บ่อดินลาดหลุมแก้ว');

  const insights = computeFleetInsights(analytics, '');
  assert.equal(insights.summary.activeTruckCount, 2);
  assert.equal(insights.summary.totalFleetCount, 3);
  assert.equal(insights.summary.hasBillingData, true);
  assert.equal(insights.summary.hasWeightData, true);
  assert.equal(insights.summary.avgWeightKgPerLoadedTrip, 20000); // 40,000 kg / 2 weighted trips
  assert.equal(insights.summary.revenuePerTonSatang, 12500); // 5,000 THB / 40 tons = 125.00 THB/ton
  assert.equal(insights.summary.invoicedRate, 50); // 250,000 / 500,000
  assert.equal(insights.summary.marginSatang, 345000);
  assert.ok(insights.alerts.some(a => a.id === 'missing-weight'));
  assert.ok(insights.alerts.some(a => a.id === 'unpriced-trips'));
  assert.ok(insights.alerts.some(a => a.id === 'unbilled-ready' && a.href === '/truck/billing'));
  assert.ok(insights.alerts.some(a => a.id === 'idle-trucks'));
  assert.equal(insights.segmentCounts.unpriced, 1);

  const single = computeFleetInsights(analytics, 't1');
  assert.equal(single.trucks.length, 1);
  assert.equal(single.summary.tripCount, 3);
  assert.equal(single.summary.marginSatang, 380000);
});

test('computeFleetInsights handles empty fleet periods without NaN', () => {
  const analytics = buildTruckAnalytics(new Map(), [], 'month', '2026-11-10', ['2026-11']);
  const insights = computeFleetInsights(analytics, '');
  assert.equal(insights.summary.tripCount, 0);
  assert.equal(insights.summary.fleetUtilizationRate, 0);
  assert.equal(insights.summary.revenuePerTonSatang, 0);
  assert.equal(insights.summary.avgWeightKgPerLoadedTrip, 0);
  assert.equal(insights.alerts.length, 0);
});
