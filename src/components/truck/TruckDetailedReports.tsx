'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  CheckCircle2,
  ChevronRight,
  Info,
  Package,
  Printer,
  ReceiptText,
  RefreshCw,
  Route,
  ShieldAlert
} from 'lucide-react';
import { SegmentedMeter } from '@/components/reports/AnalyticsCharts';
import styles from '@/components/reports/detailed-reports.module.css';
import { formatMoney } from '@/lib/payroll/money';
import { formatThaiMonth } from '@/lib/payroll/dates';
import { TruckAnalyticsResult, TruckReportPeriod } from '@/lib/truck/types';
import {
  computeFleetInsights,
  formatTons,
  formatTruckBucketLabel,
  satangPerTon,
  TruckSegmentFilter
} from '@/lib/truck/fleet-insights';
import { errMsg, getJson } from './api';
import type { TruckBoot } from './TruckShell';
import {
  FleetActivityHeatmapCard,
  FleetComparisonBarCard,
  FleetTrendChartCard
} from './TruckAnalyticsCharts';

const PERIODS: Array<{ key: TruckReportPeriod; label: string }> = [
  { key: 'day', label: 'รายวัน' },
  { key: 'month', label: 'รายเดือน' },
  { key: 'year', label: 'รายปี' }
];

const PERIOD_LABELS: Record<TruckReportPeriod, string> = {
  day: 'รายวัน',
  month: 'รายเดือน',
  year: 'รายปี'
};

export function TruckDetailedReports({
  active,
  boot,
  onBack
}: {
  active: boolean;
  boot: TruckBoot;
  onBack: () => void;
}) {
  const currentYear = boot.monthKey.slice(0, 4);
  const [period, setPeriod] = useState<TruckReportPeriod>('day');
  const [month, setMonth] = useState(boot.monthKey);
  const [year, setYear] = useState(currentYear);
  const [truckId, setTruckId] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<TruckSegmentFilter>('all');
  const [rightTab, setRightTab] = useState<'routes' | 'customers' | 'origins'>('routes');

  const [storedData, setData] = useState<TruckAnalyticsResult | null>(null);
  const [loadedQuery, setLoadedQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);

  const fleetSectionRef = useRef<HTMLElement | null>(null);
  const tableSectionRef = useRef<HTMLElement | null>(null);

  const query = useMemo(() => {
    const validYear = /^\d{4}$/.test(year) ? year : currentYear;
    const to = Number(validYear);
    if (period === 'day') return `period=day&month=${month}`;
    if (period === 'month') return `period=month&year=${validYear}`;
    return `period=year&fromYear=${to - 2}&toYear=${to}`;
  }, [period, month, year, currentYear]);

  const data = loadedQuery === query && storedData?.period === period ? storedData : null;

  useEffect(() => {
    if (!active) return;
    if (period !== 'day' && !/^\d{4}$/.test(year)) return;
    let stale = false;
    setLoading(true);
    setError(null);
    getJson(`/api/truck/reports/analytics?${query}`)
      .then((d: TruckAnalyticsResult) => {
        if (!stale) {
          setLoadedQuery(query);
          setData(d);
        }
      })
      .catch(e => {
        if (!stale) {
          setError(errMsg(e));
          setData(null);
        }
      })
      .finally(() => {
        if (!stale) setLoading(false);
      });
    return () => {
      stale = true;
    };
  }, [active, period, year, query, refresh]);

  const selectedTruck = truckId ? data?.trucks.find(t => t.truckId === truckId) : null;
  const rows = (selectedTruck ? selectedTruck.buckets : data?.buckets) || [];
  const totals = selectedTruck ? selectedTruck.totals : data?.totals;

  const insights = useMemo(
    () => (data && totals ? computeFleetInsights(data, truckId) : null),
    [data, totals, truckId]
  );

  const filteredTrucks = useMemo(() => {
    if (!insights) return [];
    if (selectedTruck || segmentFilter === 'all') return insights.trucks;
    if (segmentFilter === 'high_volume') return insights.trucks.filter(t => t.isHighVolume);
    if (segmentFilter === 'low_or_idle') return insights.trucks.filter(t => t.isLowOrIdle);
    return insights.trucks.filter(t => t.hasDataGap);
  }, [insights, selectedTruck, segmentFilter]);

  const years = useMemo(() => {
    const cur = Number(currentYear);
    const start = Math.min(cur - 4, 2025);
    const list: string[] = [];
    for (let y = cur; y >= start; y--) list.push(String(y));
    return list;
  }, [currentYear]);

  const rangeText = useMemo(() => {
    if (period === 'day' && /^\d{4}-\d{2}$/.test(month)) return formatThaiMonth(month);
    const yNum = Number(/^\d{4}$/.test(year) ? year : currentYear);
    if (period === 'month') return `ปี ${yNum + 543}`;
    return `ปี ${yNum - 2 + 543}–${yNum + 543}`;
  }, [period, month, year, currentYear]);

  const scrollToSection = (ref: React.RefObject<HTMLElement | null>) => {
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const singleTruckInsight = selectedTruck && insights ? insights.trucks[0] || null : null;
  const effectiveRightTab =
    rightTab === 'customers' && (!insights || insights.customers.length === 0)
      ? 'routes'
      : rightTab === 'origins' && (!insights || insights.origins.length === 0)
        ? 'routes'
        : rightTab;

  const truckSelectOptions = useMemo(() => {
    const map = new Map<string, { truckId: string; plateNumber: string; driverName?: string }>();
    for (const t of boot.trucks) map.set(t.truckId, t);
    for (const t of data?.trucks || []) {
      if (!map.has(t.truckId)) map.set(t.truckId, t);
    }
    return [...map.values()].sort((a, b) => a.plateNumber.localeCompare(b.plateNumber, 'th'));
  }, [boot.trucks, data]);

  return (
    <div className={styles.page}>
      <div className={styles.topBar}>
        <div>
          <button
            type="button"
            className={`btn btn-secondary btn-sm ${styles.backBtn}`}
            onClick={() => {
              if (truckId) {
                setTruckId('');
                setSegmentFilter('all');
              } else {
                onBack();
              }
            }}
          >
            <ArrowLeft size={18} aria-hidden="true" />
            <span>{truckId ? 'กลับภาพรวมทุกคัน' : 'กลับหน้ารายงาน'}</span>
          </button>
        </div>

        <div className={styles.topBarRow}>
          <div className={styles.titleGroup}>
            <div className={styles.titleLine}>
              <h2>
                {selectedTruck
                  ? `วิเคราะห์การบรรทุกรายคัน: ${selectedTruck.plateNumber}`
                  : 'ภาพรวมวิเคราะห์การบรรทุกสินค้า'}
              </h2>
              {insights && (
                <span
                  className={`${styles.healthPill} ${
                    insights.summary.healthStatus === 'healthy'
                      ? styles.healthPillHealthy
                      : insights.summary.healthStatus === 'watch'
                        ? styles.healthPillWatch
                        : styles.healthPillRisk
                  }`}
                >
                  <span className={styles.healthDot} aria-hidden="true" />
                  <span>{insights.summary.healthLabel}</span>
                </span>
              )}
            </div>
            <p className={styles.subtitleLine}>
              {selectedTruck
                ? `คนขับ ${selectedTruck.driverName || 'ไม่ระบุ'} · `
                : data
                  ? `รถในระบบ ${data.trucks.length} คัน · `
                  : ''}
              {rangeText}
              {insights ? ` · ${insights.summary.healthNote}` : ''}
            </p>
          </div>

          <div className={styles.actions}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setRefresh(v => v + 1)}
              disabled={loading}
            >
              <RefreshCw size={18} aria-hidden="true" />
              <span>อัปเดต</span>
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => window.print()}
              disabled={loading || !data || !totals || Boolean(error)}
            >
              <Printer size={18} aria-hidden="true" />
              <span>พิมพ์รายงาน</span>
            </button>
          </div>
        </div>
      </div>

      <section className={`${styles.card} ${styles.filterBar}`} aria-label="ตัวกรองรายงานการบรรทุก">
        <div className={styles.periods} role="group" aria-label="ช่วงเวลารายงาน">
          {PERIODS.map(p => (
            <button
              key={p.key}
              type="button"
              aria-pressed={period === p.key}
              className={`${styles.periodBtn} ${period === p.key ? styles.periodBtnActive : ''}`}
              onClick={() => setPeriod(p.key)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className={styles.fields}>
          {period === 'day' ? (
            <label className={styles.fieldLabel} htmlFor="trd-month">
              <span>เดือน</span>
              <input
                id="trd-month"
                type="month"
                className={styles.fieldControl}
                value={month}
                onChange={e => e.target.value && setMonth(e.target.value)}
              />
            </label>
          ) : (
            <label className={styles.fieldLabel} htmlFor="trd-year">
              <span>{period === 'month' ? 'ปี (พ.ศ.)' : 'ปีสุดท้าย (ย้อนหลัง 3 ปี)'}</span>
              <select
                id="trd-year"
                className={styles.fieldControl}
                value={years.includes(year) ? year : currentYear}
                onChange={e => setYear(e.target.value)}
              >
                {years.map(y => (
                  <option key={y} value={y}>
                    {Number(y) + 543}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className={styles.fieldLabel} htmlFor="trd-truck">
            <span>รถสิบล้อ</span>
            <select
              id="trd-truck"
              className={styles.fieldControl}
              value={truckId}
              onChange={e => {
                setTruckId(e.target.value);
                setSegmentFilter('all');
              }}
            >
              <option value="">ทุกคัน</option>
              {truckSelectOptions.map(t => (
                <option key={t.truckId} value={t.truckId}>
                  {t.plateNumber}
                  {t.driverName ? ` (${t.driverName})` : ''}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {loading && (
        <div className="refreshStatus" role="status">
          กำลังโหลดรายงานวิเคราะห์การบรรทุกสินค้า
        </div>
      )}

      {error && (
        <div className={styles.notice} role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setRefresh(v => v + 1)}
          >
            ลองใหม่
          </button>
        </div>
      )}

      {loading && !data ? (
        <div aria-busy="true" aria-label="กำลังโหลดรายงานวิเคราะห์การบรรทุก">
          <div className={styles.kpiRow}>
            {[0, 1, 2].map(i => (
              <div className="loadingCard" key={i}>
                <span className="loadingLine" />
                <span className="loadingLine" />
              </div>
            ))}
          </div>
          <div className={styles.skeletonCard} style={{ marginTop: '1rem' }}>
            <span className="loadingLine" />
            <span className="loadingLine" />
          </div>
          <div className={styles.chartsRow} style={{ marginTop: '1rem' }}>
            {[0, 1].map(i => (
              <div className={styles.skeletonCard} key={i}>
                <span className="loadingLine" />
                <span className="loadingLine" />
              </div>
            ))}
          </div>
        </div>
      ) : data && totals && insights ? (
        <>
          {/* Row 1: 3 Executive Cargo & Freight KPI Cards with 36-Segment Tick Meters */}
          <section className={styles.kpiRow} aria-label="ตัวชี้วัดหลักบริหารการบรรทุกสินค้า">
            <article className={styles.kpiCard}>
              <div className={styles.kpiHead}>
                <span className={styles.kpiTitle}>
                  <Package size={16} aria-hidden="true" />
                  <span>ปริมาณบรรทุกและเที่ยววิ่ง</span>
                </span>
                <button
                  type="button"
                  className={styles.kpiActionBtn}
                  aria-label="ดูสรุปการบรรทุกรายคัน"
                  onClick={() => scrollToSection(fleetSectionRef)}
                >
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
              <div className={styles.kpiValueLine}>
                <strong className={styles.kpiMainVal}>
                  {insights.summary.hasWeightData
                    ? `${formatTons(insights.summary.weightKg)} ตัน`
                    : `${insights.summary.tripCount.toLocaleString('th-TH')} เที่ยว`}
                </strong>
                <span className={styles.kpiDenom}>
                  {insights.summary.hasWeightData
                    ? `/ ${insights.summary.tripCount} เที่ยว (เฉลี่ย ${formatTons(insights.summary.avgWeightKgPerLoadedTrip)} ต./เที่ยว)`
                    : `/ เที่ยวมีรายได้ ${insights.summary.billableRate}%`}
                </span>
              </div>
              <SegmentedMeter
                percent={insights.summary.tripCount > 0 ? insights.summary.billableRate : 0}
                tone={
                  insights.summary.billableRate >= 85
                    ? 'good'
                    : insights.summary.billableRate >= 70
                      ? 'warn'
                      : 'danger'
                }
                ariaLabel={`อัตราเที่ยวมีรายได้ ${insights.summary.billableRate} เปอร์เซ็นต์`}
              />
              <p className={styles.kpiFoot}>
                รถวิ่งงาน {insights.summary.activeTruckCount}/{insights.summary.totalFleetCount} คัน · มีรายได้ {insights.summary.billableRate}% · รถเปล่า {insights.summary.emptyTripCount}
              </p>
            </article>

            <article className={styles.kpiCard}>
              <div className={styles.kpiHead}>
                <span className={styles.kpiTitle}>
                  <Banknote size={16} aria-hidden="true" />
                  <span>
                    {insights.summary.hasBillingData
                      ? 'ยอดเรียกเก็บและส่วนต่างสุทธิ'
                      : 'ค่าเที่ยวคนขับและต้นทุนต่อเที่ยว'}
                  </span>
                </span>
                <button
                  type="button"
                  className={styles.kpiActionBtn}
                  aria-label="ดูตารางตัวเลขทั้งหมด"
                  onClick={() => scrollToSection(tableSectionRef)}
                >
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
              {insights.summary.hasBillingData ? (
                <>
                  <div className={styles.kpiValueLine}>
                    <strong
                      className={`${styles.kpiMainVal} ${
                        insights.summary.marginSatang < 0 ? styles.kpiMainValDanger : ''
                      }`}
                    >
                      ฿{formatMoney(insights.summary.marginSatang)}
                    </strong>
                    <span className={styles.kpiDenom}>
                      / เรียกเก็บ ฿{formatMoney(insights.summary.billingSatang)} ({insights.summary.marginRate}%)
                    </span>
                  </div>
                  <SegmentedMeter
                    percent={Math.max(0, Math.min(100, insights.summary.marginRate))}
                    tone={
                      insights.summary.marginSatang < 0
                        ? 'danger'
                        : insights.summary.marginRate >= 40
                          ? 'good'
                          : 'warn'
                    }
                    ariaLabel={`อัตราส่วนต่างหลังค่าขนส่ง ${insights.summary.marginRate} เปอร์เซ็นต์`}
                  />
                  <p className={styles.kpiFoot}>
                    ค่าเที่ยว ฿{formatMoney(insights.summary.driverPaySatang)}
                    {insights.summary.revenuePerTonSatang > 0
                      ? ` · ฿${formatMoney(insights.summary.revenuePerTonSatang)}/ตัน · ฿${formatMoney(insights.summary.avgBillingPerTripSatang)}/เที่ยว`
                      : ` · เฉลี่ย ฿${formatMoney(insights.summary.avgBillingPerTripSatang)}/เที่ยว`}
                  </p>
                </>
              ) : (
                <>
                  <div className={styles.kpiValueLine}>
                    <strong className={styles.kpiMainVal}>
                      ฿{formatMoney(insights.summary.driverPaySatang)}
                    </strong>
                    <span className={styles.kpiDenom}>
                      / เฉลี่ย ฿{formatMoney(insights.summary.avgDriverPayPerTripSatang)}/เที่ยว
                    </span>
                  </div>
                  <SegmentedMeter
                    percent={insights.summary.tripCount > 0 ? 100 : 0}
                    tone="primary"
                    ariaLabel="สรุปค่าเที่ยวคนขับ"
                  />
                  <p className={styles.kpiFoot}>
                    {insights.summary.driverPayPerTonSatang > 0
                      ? `ค่าเที่ยวเฉลี่ย ฿${formatMoney(insights.summary.driverPayPerTonSatang)}/ตัน · `
                      : ''}
                    วิ่งทั้งหมด {insights.summary.activeDays} วัน ({insights.summary.avgTripsPerActiveDay} เที่ยว/วัน)
                  </p>
                </>
              )}
            </article>

            <article className={styles.kpiCard}>
              <div className={styles.kpiHead}>
                <span className={styles.kpiTitle}>
                  <ReceiptText size={16} aria-hidden="true" />
                  <span>ความพร้อมวางบิลและเก็บเงิน</span>
                </span>
                <button
                  type="button"
                  className={styles.kpiActionBtn}
                  aria-label="กรองรถที่ติดค้างข้อมูลวางบิล"
                  onClick={() => {
                    if (!selectedTruck && (insights.summary.unpricedTotalCount > 0 || insights.summary.missingWeightTripCount > 0)) {
                      setSegmentFilter('unpriced');
                    }
                    scrollToSection(fleetSectionRef);
                  }}
                >
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
              {insights.summary.hasInvoiceActivity ? (
                <>
                  <div className={styles.kpiValueLine}>
                    <strong className={styles.kpiMainVal}>
                      ฿{formatMoney(insights.summary.invoicedSatang)}
                    </strong>
                    <span className={styles.kpiDenom}>
                      / รอออกบิล ฿{formatMoney(insights.summary.unbilledReadySatang)}
                    </span>
                  </div>
                  <SegmentedMeter
                    percent={insights.summary.invoicedRate}
                    tone={
                      insights.summary.invoicedRate >= 85
                        ? 'good'
                        : insights.summary.unbilledReadySatang > 0
                          ? 'warn'
                          : 'primary'
                    }
                    ariaLabel={`อัตราออกใบวางบิลแล้ว ${insights.summary.invoicedRate} เปอร์เซ็นต์`}
                  />
                  <p className={styles.kpiFoot}>
                    ออกบิล {insights.summary.invoicedTripCount} · พร้อมบิล {insights.summary.unbilledReadyTripCount} · ค้างราคา/น้ำหนัก {insights.summary.unpricedTotalCount + insights.summary.missingWeightTripCount}
                  </p>
                </>
              ) : (
                <>
                  <div className={styles.kpiValueLine}>
                    <strong
                      className={`${styles.kpiMainVal} ${
                        insights.summary.unpricedTotalCount + insights.summary.missingWeightTripCount > 0
                          ? styles.kpiMainValDanger
                          : ''
                      }`}
                    >
                      {Math.min(insights.summary.pricingReadyRate, insights.summary.weightCompletenessRate)}%
                    </strong>
                    <span className={styles.kpiDenom}>
                      / ข้อมูลครบพร้อมวางบิล
                    </span>
                  </div>
                  <SegmentedMeter
                    percent={Math.min(insights.summary.pricingReadyRate, insights.summary.weightCompletenessRate)}
                    tone={
                      insights.summary.unpricedTotalCount + insights.summary.missingWeightTripCount === 0
                        ? 'good'
                        : 'warn'
                    }
                    ariaLabel="ความครบถ้วนข้อมูลราคาและน้ำหนักก่อนวางบิล"
                  />
                  <p className={styles.kpiFoot}>
                    รอตั้งราคา {insights.summary.unpricedTotalCount} · ยังไม่ลงน้ำหนัก {insights.summary.missingWeightTripCount} เที่ยว
                  </p>
                </>
              )}
            </article>
          </section>

          {(insights.summary.unpricedTotalCount > 0 || insights.summary.missingWeightTripCount > 0) && (
            <div className={styles.notice} role="status">
              <span>
                ข้อมูลที่ยังต้องเติมก่อนปิดรอบวางบิล:
                {insights.summary.unpricedDriverTripCount > 0 ? ` รอค่าเที่ยวคนขับ ${insights.summary.unpricedDriverTripCount} เที่ยว` : ''}
                {insights.summary.unpricedBillingTripCount > 0 ? ` · รอราคาลูกค้า ${insights.summary.unpricedBillingTripCount} เที่ยว` : ''}
                {insights.summary.missingWeightTripCount > 0 ? ` · ยังไม่ลงน้ำหนัก ${insights.summary.missingWeightTripCount} เที่ยว` : ''}
              </span>
            </div>
          )}

          {/* Row 2: Full-Width Fleet Cargo Activity Heatmap */}
          <FleetActivityHeatmapCard
            period={period}
            cells={insights.heatmapCells}
            weekdays={insights.weekdays}
            trucks={data.trucks}
            selectedTruckId={truckId}
            hasWeightData={insights.summary.hasWeightData}
            peakLabel={
              insights.summary.peakBucket
                ? `${insights.summary.peakBucket.tripCount} เที่ยว${
                    insights.summary.peakBucket.weightKg > 0
                      ? ` · ${formatTons(insights.summary.peakBucket.weightKg)} ตัน`
                      : ''
                  } (${insights.summary.peakBucket.label})`
                : null
            }
            lowestLabel={
              insights.summary.lowestActiveBucket &&
              insights.summary.lowestActiveBucket.key !== insights.summary.peakBucket?.key
                ? `${insights.summary.lowestActiveBucket.tripCount} เที่ยว (${insights.summary.lowestActiveBucket.label})`
                : null
            }
            onSelectTruck={id => {
              setTruckId(id);
              setSegmentFilter('all');
            }}
          />

          {/* Row 3: Dual 2-Column Analytical Charts */}
          <div className={styles.chartsRow}>
            <FleetTrendChartCard
              rows={rows}
              period={period}
              hasBillingData={insights.summary.hasBillingData}
              hasFuelData={insights.summary.hasFuelData}
              hasWeightData={insights.summary.hasWeightData}
            />
            <FleetComparisonBarCard
              trucks={insights.trucks}
              routes={insights.routes}
              customers={insights.customers}
              origins={insights.origins}
              singleTruck={singleTruckInsight}
              hasBillingData={insights.summary.hasBillingData}
              hasWeightData={insights.summary.hasWeightData}
              onSelectTruck={id => {
                setTruckId(id);
                setSegmentFilter('all');
              }}
            />
          </div>

          {/* Row 4: Quick Actions & Fleet Segmentation Bar */}
          <section className={`${styles.card} ${styles.quickBar}`} aria-label="ตัวกรองกลุ่มกองรถและการดำเนินการด่วน">
            <div className={styles.quickBarHead}>
              <h3>กลุ่มวิเคราะห์การบรรทุกและการดำเนินการ</h3>
              <p className={styles.contextNote}>
                {insights.summary.hasBillingData
                  ? 'ส่วนต่างสุทธิ = ยอดเรียกเก็บลูกค้า − ค่าเที่ยวคนขับ' + (insights.summary.hasFuelData ? ' − ค่าน้ำมัน' : '')
                  : 'น้ำหนักสินค้าเป็นข้อมูลเชิงปริมาณและเงื่อนไขก่อนออกใบวางบิล'}
              </p>
            </div>
            <div className={styles.quickBarContent}>
              {!selectedTruck ? (
                <div className={styles.segmentChips} role="group" aria-label="กรองรถตามสถานะการบรรทุก">
                  {(
                    [
                      ['all', 'รถทุกคัน'],
                      ['high_volume', 'บรรทุกเด่น'],
                      ['low_or_idle', 'วิ่งน้อย / จอดว่าง'],
                      ['unpriced', 'ค้างราคา/น้ำหนัก']
                    ] as Array<[TruckSegmentFilter, string]>
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={`${styles.segmentChip} ${segmentFilter === key ? styles.segmentChipActive : ''}`}
                      aria-pressed={segmentFilter === key}
                      onClick={() => {
                        setSegmentFilter(key);
                        scrollToSection(fleetSectionRef);
                      }}
                    >
                      <span>{label}</span>
                      <span className={styles.segmentCount}>{insights.segmentCounts[key]}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className={styles.segmentChips}>
                  <button
                    type="button"
                    className={styles.segmentChip}
                    onClick={() => scrollToSection(tableSectionRef)}
                  >
                    <span>ดูตารางสรุป{PERIOD_LABELS[period]}</span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                </div>
              )}

              <div className={styles.actions}>
                {insights.summary.unbilledReadyTripCount > 0 && (
                  <a href="/truck/billing" className="btn btn-primary btn-sm">
                    <ReceiptText size={16} aria-hidden="true" />
                    <span>ไปหน้าวางบิล ({insights.summary.unbilledReadyTripCount})</span>
                  </a>
                )}
                {selectedTruck ? (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setTruckId('');
                      setSegmentFilter('all');
                    }}
                  >
                    ดูภาพรวมรถทุกคัน
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => scrollToSection(tableSectionRef)}
                  >
                    ดูตารางตัวเลขทั้งหมด
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Row 5: Dual Strategic Management Cards */}
          <div className={styles.insightsRow}>
            <section className={styles.card} aria-label="สัญญาณที่ควรบริหารจัดการต่อ">
              <div className={styles.splitCardHead}>
                <div className={styles.cardTitleRow}>
                  <ShieldAlert size={18} className={styles.cardTitleIcon} aria-hidden="true" />
                  <h3>สัญญาณที่ควรนำไปบริหารจัดการต่อ</h3>
                </div>
                <p className={styles.cardSub}>
                  จับจุดค้างน้ำหนัก ค้างราคา เงินรอวางบิล อัตรารถเปล่า และความเสี่ยงการกระจุกตัว
                </p>
              </div>

              {insights.alerts.length === 0 ? (
                <p className={styles.emptyCardNote}>
                  ยังไม่พบจุดเสี่ยงในช่วงเวลานี้ การบรรทุก น้ำหนัก ราคา และยอดวางบิลอยู่ในเกณฑ์เรียบร้อย
                </p>
              ) : (
                <div className={styles.alertList}>
                  {insights.alerts.map(alert => {
                    const iconCls =
                      alert.severity === 'danger'
                        ? styles.alertDanger
                        : alert.severity === 'warning'
                          ? styles.alertWarning
                          : alert.severity === 'positive'
                            ? styles.alertPositive
                            : styles.alertInfo;
                    const Icon =
                      alert.severity === 'danger' || alert.severity === 'warning'
                        ? AlertTriangle
                        : alert.severity === 'positive'
                          ? CheckCircle2
                          : Info;

                    const inner = (
                      <>
                        <div className={styles.alertItemMain}>
                          <span className={`${styles.alertIconWrap} ${iconCls}`} aria-hidden="true">
                            <Icon size={16} />
                          </span>
                          <div className={styles.alertBody}>
                            <p className={styles.alertTitle}>{alert.title}</p>
                            <p className={styles.alertDesc}>{alert.detail}</p>
                          </div>
                        </div>
                        <span className={styles.alertTrail}>
                          <span>{alert.metricText}</span>
                          {(alert.truckId || alert.href) && <ChevronRight size={16} aria-hidden="true" />}
                        </span>
                      </>
                    );

                    if (alert.href) {
                      return (
                        <a key={alert.id} href={alert.href} className={styles.alertItem} style={{ textDecoration: 'none' }}>
                          {inner}
                        </a>
                      );
                    }
                    return alert.truckId ? (
                      <button
                        key={alert.id}
                        type="button"
                        className={styles.alertItem}
                        onClick={() => setTruckId(alert.truckId!)}
                      >
                        {inner}
                      </button>
                    ) : (
                      <div key={alert.id} className={styles.alertItem}>
                        {inner}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className={styles.card} aria-label="วิเคราะห์เส้นทาง ลูกค้า และต้นทางสินค้า">
              <div className={styles.cardHead} style={{ marginBottom: '0.75rem' }}>
                <div className={styles.cardHeadText}>
                  <div className={styles.cardTitleRow}>
                    <Route size={18} className={styles.cardTitleIcon} aria-hidden="true" />
                    <h3>เส้นทาง ลูกค้า และต้นทางสินค้า</h3>
                  </div>
                  <p className={styles.cardSub}>ปริมาณตัน รายได้ต่อตัน ส่วนต่าง และยอดสรุปการบรรทุก</p>
                </div>

                <div className={styles.pillSwitch} role="group" aria-label="สลับมุมมองเส้นทาง ลูกค้า และต้นทาง">
                  <button
                    type="button"
                    className={`${styles.pillSwitchBtn} ${effectiveRightTab === 'routes' ? styles.pillSwitchBtnActive : ''}`}
                    aria-pressed={effectiveRightTab === 'routes'}
                    onClick={() => setRightTab('routes')}
                  >
                    เส้นทาง
                  </button>
                  {insights.customers.length > 0 && (
                    <button
                      type="button"
                      className={`${styles.pillSwitchBtn} ${effectiveRightTab === 'customers' ? styles.pillSwitchBtnActive : ''}`}
                      aria-pressed={effectiveRightTab === 'customers'}
                      onClick={() => setRightTab('customers')}
                    >
                      ลูกค้า
                    </button>
                  )}
                  {insights.origins.length > 0 && (
                    <button
                      type="button"
                      className={`${styles.pillSwitchBtn} ${effectiveRightTab === 'origins' ? styles.pillSwitchBtnActive : ''}`}
                      aria-pressed={effectiveRightTab === 'origins'}
                      onClick={() => setRightTab('origins')}
                    >
                      ต้นทาง
                    </button>
                  )}
                </div>
              </div>

              {effectiveRightTab === 'routes' ? (
                insights.routes.length > 0 ? (
                  <div className={styles.positionList}>
                    {insights.routes.slice(0, 4).map(route => {
                      const share =
                        insights.summary.weightKg > 0 && route.weightKg > 0
                          ? Math.round((route.weightKg / insights.summary.weightKg) * 1000) / 10
                          : insights.summary.tripCount > 0
                            ? Math.round((route.tripCount / insights.summary.tripCount) * 1000) / 10
                            : 0;
                      const perTon = satangPerTon(route.billingSatang, route.weightKg);
                      const spreadPct =
                        route.billingSatang > 0
                          ? Math.round(((route.billingSatang - route.driverPaySatang) / route.billingSatang) * 1000) / 10
                          : 0;
                      return (
                        <div key={route.routeKey} className={styles.positionItem}>
                          <div className={styles.positionTop}>
                            <span className={styles.positionName}>{route.routeKey}</span>
                            <span className={styles.positionMoney}>
                              {route.weightKg > 0 ? `${formatTons(route.weightKg)} ตัน` : `${route.tripCount} เที่ยว`}
                            </span>
                          </div>
                          <div className={styles.posBarTrack}>
                            <div
                              className={styles.posBarFill}
                              style={{ width: `${Math.max(4, Math.min(100, share))}%` }}
                            />
                          </div>
                          <div className={styles.positionMeta}>
                            <span>
                              {route.tripCount} เที่ยว ({share}%) · ค่าเที่ยว ฿{formatMoney(route.driverPaySatang)}
                            </span>
                            <span>
                              {route.billingSatang > 0
                                ? `ส่วนต่าง ${spreadPct}%${perTon > 0 ? ` · ฿${formatMoney(perTon)}/ตัน` : ''}`
                                : `เฉลี่ย ฿${formatMoney(Math.round(route.driverPaySatang / Math.max(1, route.tripCount)))}/เที่ยว`}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className={styles.emptyCardNote}>ยังไม่มีรายละเอียดเส้นทางในช่วงที่เลือก</p>
                )
              ) : effectiveRightTab === 'customers' ? (
                <div className={styles.positionList}>
                  {insights.customers.slice(0, 4).map(customer => {
                    const share =
                      insights.summary.billingSatang > 0
                        ? Math.round((customer.billingSatang / insights.summary.billingSatang) * 1000) / 10
                        : insights.summary.tripCount > 0
                          ? Math.round((customer.tripCount / insights.summary.tripCount) * 1000) / 10
                          : 0;
                    const perTon = satangPerTon(customer.billingSatang, customer.weightKg);
                    return (
                      <div key={customer.customerKey} className={styles.positionItem}>
                        <div className={styles.positionTop}>
                          <span className={styles.positionName}>{customer.customerName}</span>
                          <span className={styles.positionMoney}>
                            {customer.billingSatang > 0
                              ? `฿${formatMoney(customer.billingSatang)}`
                              : `${customer.tripCount} เที่ยว`}
                          </span>
                        </div>
                        <div className={styles.posBarTrack}>
                          <div
                            className={styles.posBarFill}
                            style={{ width: `${Math.max(4, Math.min(100, share))}%` }}
                          />
                        </div>
                        <div className={styles.positionMeta}>
                          <span>
                            {customer.tripCount} เที่ยว{customer.weightKg > 0 ? ` · ${formatTons(customer.weightKg)} ตัน` : ''}
                          </span>
                          <span>
                            {perTon > 0
                              ? `฿${formatMoney(perTon)}/ตัน`
                              : `ค่าเที่ยว ฿${formatMoney(customer.driverPaySatang)}`}
                            {(customer.unbilledReadySatang || 0) > 0
                              ? ` · รอบิล ฿${formatMoney(customer.unbilledReadySatang || 0)}`
                              : ''}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className={styles.positionList}>
                  {insights.origins.slice(0, 4).map(origin => {
                    const share =
                      insights.summary.weightKg > 0 && origin.weightKg > 0
                        ? Math.round((origin.weightKg / insights.summary.weightKg) * 1000) / 10
                        : insights.summary.tripCount > 0
                          ? Math.round((origin.tripCount / insights.summary.tripCount) * 1000) / 10
                          : 0;
                    return (
                      <div key={origin.originName} className={styles.positionItem}>
                        <div className={styles.positionTop}>
                          <span className={styles.positionName}>{origin.originName}</span>
                          <span className={styles.positionMoney}>
                            {origin.weightKg > 0 ? `${formatTons(origin.weightKg)} ตัน` : `${origin.tripCount} เที่ยว`}
                          </span>
                        </div>
                        <div className={styles.posBarTrack}>
                          <div
                            className={styles.posBarFill}
                            style={{ width: `${Math.max(4, Math.min(100, share))}%` }}
                          />
                        </div>
                        <div className={styles.positionMeta}>
                          <span>สัดส่วน {share}% · {origin.tripCount} เที่ยว</span>
                          <span>
                            {origin.billingSatang > 0
                              ? `เรียกเก็บ ฿${formatMoney(origin.billingSatang)}`
                              : `ค่าเที่ยว ฿${formatMoney(origin.driverPaySatang)}`}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className={styles.ledgerGrid} aria-label="สรุปตัวเลขการบรรทุกทั้งหมด">
                <div className={styles.ledgerCell}>
                  <span>น้ำหนักบรรทุกรวม</span>
                  <strong>{formatTons(insights.summary.weightKg)} ตัน</strong>
                </div>
                <div className={styles.ledgerCell}>
                  <span>เฉลี่ยต่อเที่ยวบรรทุก</span>
                  <strong>{formatTons(insights.summary.avgWeightKgPerLoadedTrip)} ตัน</strong>
                </div>
                <div className={styles.ledgerCell}>
                  <span>รายได้เฉลี่ย/ตัน</span>
                  <strong>฿{formatMoney(insights.summary.revenuePerTonSatang)}</strong>
                </div>
                <div className={styles.ledgerCell}>
                  <span>ค่าเที่ยวคนขับรวม</span>
                  <strong>฿{formatMoney(insights.summary.driverPaySatang)}</strong>
                </div>
                <div className={styles.ledgerCell}>
                  <span>ยอดเรียกเก็บลูกค้า</span>
                  <strong>฿{formatMoney(insights.summary.billingSatang)}</strong>
                </div>
                <div className={styles.ledgerCell}>
                  <span>พร้อมออกบิลเพิ่ม</span>
                  <strong>฿{formatMoney(insights.summary.unbilledReadySatang)}</strong>
                </div>
              </div>
            </section>
          </div>

          {/* Row 6: Fleet Cards Directory */}
          <section className={styles.card} ref={fleetSectionRef} aria-label="สรุปการบรรทุกรายคัน">
            <div className={styles.cardHead}>
              <div className={styles.cardHeadText}>
                <h3>
                  สรุปการบรรทุกรายคัน
                  {!selectedTruck && segmentFilter !== 'all'
                    ? ` (แสดง ${filteredTrucks.length} จาก ${insights.trucks.length} คัน)`
                    : ''}
                </h3>
                <p className={styles.cardSub}>
                  กดเลือกรถเพื่อเจาะดูปริมาณตัน กราฟแนวโน้ม เส้นทาง และลูกค้าของคันนั้น
                </p>
              </div>
              {!selectedTruck && segmentFilter !== 'all' && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setSegmentFilter('all')}
                >
                  ล้างตัวกรองกลุ่ม
                </button>
              )}
            </div>

            {filteredTrucks.length === 0 ? (
              <p className={styles.emptyCardNote}>ไม่มีรถสิบล้อในกลุ่มที่เลือก</p>
            ) : (
              <div className={styles.people}>
                {filteredTrucks.map(truck => {
                  const badgeCls =
                    truck.primaryBadge.tone === 'good'
                      ? styles.badgeGood
                      : truck.primaryBadge.tone === 'warn'
                        ? styles.badgeWarn
                        : truck.primaryBadge.tone === 'danger'
                          ? styles.badgeDanger
                          : '';

                  return (
                    <article className={styles.person} key={truck.truckId}>
                      <div>
                        <div className={styles.personHead}>
                          <div>
                            <h4>ทะเบียน {truck.plateNumber}</h4>
                            <p className={styles.personPos}>คนขับ: {truck.driverName}</p>
                          </div>
                          <span className={`${styles.badge} ${badgeCls}`}>{truck.primaryBadge.label}</span>
                        </div>

                        <div className={styles.personMetrics} style={{ marginTop: '0.75rem' }}>
                          <div className={styles.personMiniBox}>
                            <span>น้ำหนักรวม</span>
                            <strong>
                              {truck.weightKg > 0 ? `${formatTons(truck.weightKg)} ตัน` : `${truck.totals.tripCount} เที่ยว`}
                            </strong>
                          </div>
                          <div className={styles.personMiniBox}>
                            <span>เฉลี่ยต่อเที่ยว</span>
                            <strong>
                              {truck.avgWeightKgPerLoadedTrip > 0
                                ? `${formatTons(truck.avgWeightKgPerLoadedTrip)} ตัน`
                                : `${truck.avgTripsPerActiveDay} เที่ยว/วัน`}
                            </strong>
                          </div>
                        </div>

                        <dl style={{ marginTop: '0.65rem' }}>
                          <div>
                            <dt>จำนวนเที่ยว / วันวิ่ง</dt>
                            <dd>
                              {truck.totals.tripCount} เที่ยว ({truck.activeDays} วัน)
                            </dd>
                          </div>
                          <div>
                            <dt>ค่าเที่ยวคนขับรวม</dt>
                            <dd>{formatMoney(truck.totals.driverPaySatang)} บาท</dd>
                          </div>
                          {truck.billingSatang > 0 && (
                            <div>
                              <dt>เรียกเก็บ / ส่วนต่าง</dt>
                              <dd>
                                {formatMoney(truck.billingSatang)} / {formatMoney(truck.marginSatang)}
                              </dd>
                            </div>
                          )}
                          {truck.revenuePerTonSatang > 0 && (
                            <div>
                              <dt>รายได้เฉลี่ยต่อตัน</dt>
                              <dd>{formatMoney(truck.revenuePerTonSatang)} บาท/ตัน</dd>
                            </div>
                          )}
                          {truck.unbilledReadySatang > 0 && (
                            <div>
                              <dt>ยอดพร้อมวางบิล</dt>
                              <dd>{formatMoney(truck.unbilledReadySatang)} บาท</dd>
                            </div>
                          )}
                        </dl>
                      </div>

                      {!selectedTruck && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm btn-block"
                          onClick={() => setTruckId(truck.truckId)}
                        >
                          ดูกราฟและรายการของคันนี้
                        </button>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Row 7: Detailed Period Table */}
          <section className={styles.card} ref={tableSectionRef} aria-label={`ตารางรายละเอียด${PERIOD_LABELS[period]}`}>
            <div className={styles.cardHead}>
              <div className={styles.cardHeadText}>
                <h3>รายละเอียดการบรรทุก {PERIOD_LABELS[period]}</h3>
                <p className={styles.cardSub}>ตัวเลขตรวจสอบย้อนหลังครบทั้งปริมาณตัน เที่ยววิ่ง ค่าเที่ยว และยอดเรียกเก็บ</p>
              </div>
            </div>

            {rows.length === 0 ? (
              <p className={styles.emptyCardNote}>ไม่มีข้อมูลในช่วงที่เลือก</p>
            ) : (
              <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="ตารางข้อมูลการบรรทุกสินค้า">
                <table className={styles.dataTable}>
                  <thead>
                    <tr>
                      <th scope="col">ช่วงเวลา</th>
                      <th scope="col">เที่ยววิ่ง</th>
                      <th scope="col">มีรายได้ / เปล่า</th>
                      {insights.summary.hasWeightData && <th scope="col">น้ำหนัก (ตัน)</th>}
                      {insights.summary.hasWeightData && <th scope="col">เฉลี่ย ต./เที่ยว</th>}
                      <th scope="col">ค่าเที่ยว (บาท)</th>
                      {insights.summary.hasFuelData && <th scope="col">ค่าน้ำมัน (บาท)</th>}
                      {insights.summary.hasBillingData && <th scope="col">เรียกเก็บ (บาท)</th>}
                      {insights.summary.hasBillingData && <th scope="col">ส่วนต่าง (บาท)</th>}
                      {insights.summary.hasBillingData && insights.summary.hasWeightData && <th scope="col">บาท/ตัน</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(row => {
                      const billing = row.billingSatang || 0;
                      const margin = billing - row.totalCostSatang;
                      const weight = row.weightKg || 0;
                      const weightedCount = row.weightedTripCount || 0;
                      const avgTonKg = weightedCount > 0 ? Math.round(weight / weightedCount) : 0;
                      const perTon = satangPerTon(billing, weight);
                      return (
                        <tr key={row.key}>
                          <th scope="row">{formatTruckBucketLabel(row.key, period)}</th>
                          <td>{row.tripCount}</td>
                          <td>
                            {row.billableTripCount || 0} / {row.emptyTripCount || 0}
                          </td>
                          {insights.summary.hasWeightData && <td>{weight > 0 ? formatTons(weight) : '—'}</td>}
                          {insights.summary.hasWeightData && <td>{avgTonKg > 0 ? formatTons(avgTonKg) : '—'}</td>}
                          <td>
                            <strong>{formatMoney(row.driverPaySatang)}</strong>
                          </td>
                          {insights.summary.hasFuelData && <td>{formatMoney(row.fuelCostSatang)}</td>}
                          {insights.summary.hasBillingData && <td>{formatMoney(billing)}</td>}
                          {insights.summary.hasBillingData && (
                            <td>{billing > 0 ? formatMoney(margin) : '—'}</td>
                          )}
                          {insights.summary.hasBillingData && insights.summary.hasWeightData && (
                            <td>{perTon > 0 ? formatMoney(perTon) : '—'}</td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
