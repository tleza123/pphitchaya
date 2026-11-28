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

test('buildTruckAnalytics + computeFleetInsights compute revenue, margin, routes, customers, and alerts accurately', () => {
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
      fuelCostSatang: 100000,
      totalDriverPaySatang: 80000,
      tripCount: 2,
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
          weightKg: 18500,
          note: ''
        },
        {
          tripIndex: 2,
          pricingVersion: 3,
          fromLocation: 'บ่อดินลาดหลุมแก้ว',
          destinationMode: 'DEST_1',
          destinationName: 'แพล้นปูนบางใหญ่',
          driverPaySatang: 40000,
          billingSatang: null,
          billable: true,
          customerId: 'c1',
          customerName: 'บจก. คอนกรีตไทย',
          weightKg: 19000,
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
      fuelCostSatang: 50000,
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

  assert.equal(analytics.totals.tripCount, 3);
  assert.equal(analytics.totals.driverPaySatang, 115000);
  assert.equal(analytics.totals.fuelCostSatang, 150000);
  assert.equal(analytics.totals.billingSatang, 250000);
  assert.equal(analytics.totals.billableTripCount, 2);
  assert.equal(analytics.totals.emptyTripCount, 1);
  assert.equal(analytics.totals.unpricedBillingTripCount, 1);
  assert.equal(analytics.totals.weightKg, 37500);
  assert.equal(analytics.routes?.[0].routeKey, 'บ่อดินลาดหลุมแก้ว → แพล้นปูนบางใหญ่');
  assert.equal(analytics.customers?.[0].customerName, 'บจก. คอนกรีตไทย');

  const insights = computeFleetInsights(analytics, '');
  assert.equal(insights.summary.activeTruckCount, 2);
  assert.equal(insights.summary.totalFleetCount, 3);
  assert.equal(insights.summary.hasBillingData, true);
  assert.equal(insights.summary.marginSatang, -15000); // 250000 - (115000 + 150000)
  assert.ok(insights.alerts.some(a => a.id === 'unpriced-trips'));
  assert.ok(insights.alerts.some(a => a.id === 'negative-margin'));
  assert.ok(insights.alerts.some(a => a.id === 'idle-trucks'));
  assert.ok(insights.alerts.some(a => a.id === 'top-route'));
  assert.equal(insights.segmentCounts.unpriced, 1);

  const single = computeFleetInsights(analytics, 't1');
  assert.equal(single.trucks.length, 1);
  assert.equal(single.summary.tripCount, 2);
  assert.equal(single.summary.marginSatang, 70000); // 250000 - (80000 + 100000)
});

test('computeFleetInsights handles empty fleet periods without NaN', () => {
  const analytics = buildTruckAnalytics(new Map(), [], 'month', '2026-11-10', ['2026-11']);
  const insights = computeFleetInsights(analytics, '');
  assert.equal(insights.summary.tripCount, 0);
  assert.equal(insights.summary.fleetUtilizationRate, 0);
  assert.equal(insights.summary.avgDriverPayPerTripSatang, 0);
  assert.equal(insights.alerts.length, 0);
});
