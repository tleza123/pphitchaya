'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  CheckCircle2,
  ChevronRight,
  Info,
  Printer,
  RefreshCw,
  Route,
  ShieldAlert,
  TrendingUp,
  Truck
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
  const [rightTab, setRightTab] = useState<'routes' | 'customers'>('routes');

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
    return insights.trucks.filter(t => t.hasUnpriced);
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
    rightTab === 'customers' && (!insights || insights.customers.length === 0) ? 'routes' : rightTab;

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
                  ? `วิเคราะห์รายคัน: ทะเบียน ${selectedTruck.plateNumber}`
                  : 'ภาพรวมวิเคราะห์รถสิบล้อ'}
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

      <section className={`${styles.card} ${styles.filterBar}`} aria-label="ตัวกรองรายงานรถสิบล้อ">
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
          กำลังโหลดรายงานวิเคราะห์รถสิบล้อ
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
        <div aria-busy="true" aria-label="กำลังโหลดรายงานวิเคราะห์รถสิบล้อ">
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
          {/* Row 1: 3 Executive KPI Cards with 36-Segment Tick Meters */}
          <section className={styles.kpiRow} aria-label="ตัวชี้วัดหลักบริหารกองรถ">
            <article className={styles.kpiCard}>
              <div className={styles.kpiHead}>
                <span className={styles.kpiTitle}>
                  <Truck size={16} aria-hidden="true" />
                  <span>เที่ยววิ่งและอัตราเที่ยวมีรายได้</span>
                </span>
                <button
                  type="button"
                  className={styles.kpiActionBtn}
                  aria-label="ดูสรุปรายคัน"
                  onClick={() => scrollToSection(fleetSectionRef)}
                >
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
              <div className={styles.kpiValueLine}>
                <strong className={styles.kpiMainVal}>
                  {insights.summary.tripCount.toLocaleString('th-TH')} เที่ยว
                </strong>
                <span className={styles.kpiDenom}>
                  / มีรายได้ {insights.summary.billableRate}%
                  {insights.summary.weightKg > 0 ? ` · ${formatTons(insights.summary.weightKg)} ตัน` : ''}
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
                รถวิ่งงาน {insights.summary.activeTruckCount}/{insights.summary.totalFleetCount} คัน · เฉลี่ย {insights.summary.avgTripsPerActiveDay} เที่ยว/วันวิ่ง · รถเปล่า {insights.summary.emptyTripCount}
              </p>
            </article>

            <article className={styles.kpiCard}>
              <div className={styles.kpiHead}>
                <span className={styles.kpiTitle}>
                  <Banknote size={16} aria-hidden="true" />
                  <span>ค่าเที่ยวคนขับและต้นทุนเดินรถ</span>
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
              <div className={styles.kpiValueLine}>
                <strong className={styles.kpiMainVal}>
                  ฿{formatMoney(insights.summary.driverPaySatang)}
                </strong>
                <span className={styles.kpiDenom}>
                  {insights.summary.hasFuelData
                    ? `/ ต้นทุนรวม ฿${formatMoney(insights.summary.totalCostSatang)}`
                    : `/ เฉลี่ย ฿${formatMoney(insights.summary.avgDriverPayPerTripSatang)}/เที่ยว`}
                </span>
              </div>
              <SegmentedMeter
                percent={
                  insights.summary.hasFuelData
                    ? insights.summary.driverPayShare
                    : insights.summary.tripCount > 0
                      ? 100
                      : 0
                }
                tone="primary"
                ariaLabel={`สัดส่วนค่าเที่ยวคนขับ ${insights.summary.driverPayShare} เปอร์เซ็นต์ของต้นทุนเดินรถ`}
              />
              <p className={styles.kpiFoot}>
                ค่าเที่ยวเฉลี่ย ฿{formatMoney(insights.summary.avgDriverPayPerTripSatang)}/เที่ยว
                {insights.summary.hasFuelData
                  ? ` · ค่าน้ำมัน ฿${formatMoney(insights.summary.fuelCostSatang)} (${insights.summary.fuelCostShare}%)`
                  : ` · วิ่งทั้งหมด ${insights.summary.activeDays} วัน`}
              </p>
            </article>

            <article className={styles.kpiCard}>
              <div className={styles.kpiHead}>
                <span className={styles.kpiTitle}>
                  <TrendingUp size={16} aria-hidden="true" />
                  <span>
                    {insights.summary.hasBillingData
                      ? 'รายได้เรียกเก็บและกำไรขั้นต้น'
                      : 'ความพร้อมราคาและการใช้งานรถ'}
                  </span>
                </span>
                <button
                  type="button"
                  className={styles.kpiActionBtn}
                  aria-label="กรองรถที่มีรายการรอตั้งราคา"
                  onClick={() => {
                    if (!selectedTruck && insights.summary.unpricedTotalCount > 0) {
                      setSegmentFilter('unpriced');
                    }
                    scrollToSection(fleetSectionRef);
                  }}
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
                        : insights.summary.marginRate >= 35
                          ? 'good'
                          : 'warn'
                    }
                    ariaLabel={`อัตรากำไรขั้นต้น ${insights.summary.marginRate} เปอร์เซ็นต์`}
                  />
                  <p className={styles.kpiFoot}>
                    เฉลี่ย ฿{formatMoney(insights.summary.avgBillingPerTripSatang)}/เที่ยว · รอตั้งราคา {insights.summary.unpricedTotalCount} รายการ
                  </p>
                </>
              ) : (
                <>
                  <div className={styles.kpiValueLine}>
                    <strong
                      className={`${styles.kpiMainVal} ${
                        insights.summary.unpricedTotalCount > 0 ? styles.kpiMainValDanger : ''
                      }`}
                    >
                      {insights.summary.pricingReadyRate}%
                    </strong>
                    <span className={styles.kpiDenom}>
                      / ใช้งานรถ {insights.summary.fleetUtilizationRate}%
                    </span>
                  </div>
                  <SegmentedMeter
                    percent={insights.summary.pricingReadyRate}
                    tone={
                      insights.summary.unpricedTotalCount === 0
                        ? 'good'
                        : insights.summary.unpricedTotalCount >= 3
                          ? 'danger'
                          : 'warn'
                    }
                    ariaLabel={`ความพร้อมตั้งราคา ${insights.summary.pricingReadyRate} เปอร์เซ็นต์`}
                  />
                  <p className={styles.kpiFoot}>
                    รอตั้งค่าเที่ยว {insights.summary.unpricedDriverTripCount} · รอตั้งราคาลูกค้า {insights.summary.unpricedBillingTripCount} เที่ยว
                  </p>
                </>
              )}
            </article>
          </section>

          {insights.summary.unpricedTotalCount > 0 && (
            <div className={styles.notice} role="status">
              <span>
                พบเที่ยววิ่งที่ยังไม่ได้ตั้งราคา {insights.summary.unpricedTotalCount} รายการ
                (ค่าเที่ยวคนขับ {insights.summary.unpricedDriverTripCount} · ราคาลูกค้า {insights.summary.unpricedBillingTripCount}) ยอดเงินด้านบนคำนวณเฉพาะเที่ยวที่ตั้งราคาแล้ว
              </span>
            </div>
          )}

          {/* Row 2: Full-Width Fleet Activity Heatmap */}
          <FleetActivityHeatmapCard
            period={period}
            cells={insights.heatmapCells}
            weekdays={insights.weekdays}
            trucks={data.trucks}
            selectedTruckId={truckId}
            peakLabel={
              insights.summary.peakBucket
                ? `${insights.summary.peakBucket.tripCount} เที่ยว · ฿${formatMoney(
                    insights.summary.peakBucket.billingSatang || insights.summary.peakBucket.driverPaySatang
                  )} (${insights.summary.peakBucket.label})`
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
            />
            <FleetComparisonBarCard
              trucks={insights.trucks}
              routes={insights.routes}
              customers={insights.customers}
              singleTruck={singleTruckInsight}
              hasBillingData={insights.summary.hasBillingData}
              onSelectTruck={id => {
                setTruckId(id);
                setSegmentFilter('all');
              }}
            />
          </div>

          {/* Row 4: Quick Actions & Fleet Segmentation Bar */}
          <section className={`${styles.card} ${styles.quickBar}`} aria-label="ตัวกรองกลุ่มรถและการดำเนินการด่วน">
            <div className={styles.quickBarHead}>
              <h3>กลุ่มวิเคราะห์กองรถและการดำเนินการ</h3>
              <p className={styles.contextNote}>
                {insights.summary.hasBillingData
                  ? 'กำไรขั้นต้น = ยอดเรียกเก็บลูกค้า − ค่าเที่ยวคนขับ − ค่าน้ำมัน'
                  : 'ต้นทุนเดินรถรวม = ค่าเที่ยวคนขับ + ค่าน้ำมัน'}
              </p>
            </div>
            <div className={styles.quickBarContent}>
              {!selectedTruck ? (
                <div className={styles.segmentChips} role="group" aria-label="กรองรถตามสถานะการวิ่งงาน">
                  {(
                    [
                      ['all', 'รถทุกคัน'],
                      ['high_volume', 'วิ่งงานเด่น'],
                      ['low_or_idle', 'วิ่งน้อย / จอดว่าง'],
                      ['unpriced', 'รอตั้งราคา']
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
                {selectedTruck ? (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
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
                  สรุปจุดเสี่ยงรายได้รั่วไหล รถจอดว่าง สัดส่วนรถเปล่า และความเสี่ยงการกระจุกตัว
                </p>
              </div>

              {insights.alerts.length === 0 ? (
                <p className={styles.emptyCardNote}>
                  ยังไม่พบจุดเสี่ยงในช่วงเวลานี้ การกระจายงานและราคาค่าขนส่งอยู่ในเกณฑ์ปกติ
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
                          {alert.truckId && <ChevronRight size={16} aria-hidden="true" />}
                        </span>
                      </>
                    );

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

            <section className={styles.card} aria-label="เส้นทางหลัก ลูกค้า และสรุปบัญชีเดินรถ">
              <div className={styles.cardHead} style={{ marginBottom: '0.75rem' }}>
                <div className={styles.cardHeadText}>
                  <div className={styles.cardTitleRow}>
                    <Route size={18} className={styles.cardTitleIcon} aria-hidden="true" />
                    <h3>เส้นทางทำเงินและลูกค้าหลัก</h3>
                  </div>
                  <p className={styles.cardSub}>สัดส่วนปริมาณงาน รายได้ และยอดสรุปต้นทุนเดินรถ</p>
                </div>

                {insights.customers.length > 0 && (
                  <div className={styles.pillSwitch} role="group" aria-label="สลับมุมมองเส้นทางและลูกค้า">
                    <button
                      type="button"
                      className={`${styles.pillSwitchBtn} ${effectiveRightTab === 'routes' ? styles.pillSwitchBtnActive : ''}`}
                      aria-pressed={effectiveRightTab === 'routes'}
                      onClick={() => setRightTab('routes')}
                    >
                      เส้นทาง
                    </button>
                    <button
                      type="button"
                      className={`${styles.pillSwitchBtn} ${effectiveRightTab === 'customers' ? styles.pillSwitchBtnActive : ''}`}
                      aria-pressed={effectiveRightTab === 'customers'}
                      onClick={() => setRightTab('customers')}
                    >
                      ลูกค้า
                    </button>
                  </div>
                )}
              </div>

              {effectiveRightTab === 'routes' ? (
                insights.routes.length > 0 ? (
                  <div className={styles.positionList}>
                    {insights.routes.slice(0, 4).map(route => {
                      const share =
                        insights.summary.tripCount > 0
                          ? Math.round((route.tripCount / insights.summary.tripCount) * 1000) / 10
                          : 0;
                      return (
                        <div key={route.routeKey} className={styles.positionItem}>
                          <div className={styles.positionTop}>
                            <span className={styles.positionName}>{route.routeKey}</span>
                            <span className={styles.positionMoney}>{route.tripCount} เที่ยว</span>
                          </div>
                          <div className={styles.posBarTrack}>
                            <div
                              className={styles.posBarFill}
                              style={{ width: `${Math.max(4, Math.min(100, share))}%` }}
                            />
                          </div>
                          <div className={styles.positionMeta}>
                            <span>
                              สัดส่วน {share}% · ค่าเที่ยว ฿{formatMoney(route.driverPaySatang)}
                            </span>
                            <span>
                              {route.billingSatang > 0
                                ? `เรียกเก็บ ฿${formatMoney(route.billingSatang)}`
                                : route.weightKg > 0
                                  ? `${formatTons(route.weightKg)} ตัน`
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
              ) : (
                <div className={styles.positionList}>
                  {insights.customers.slice(0, 4).map(customer => {
                    const share =
                      insights.summary.billingSatang > 0
                        ? Math.round((customer.billingSatang / insights.summary.billingSatang) * 1000) / 10
                        : insights.summary.tripCount > 0
                          ? Math.round((customer.tripCount / insights.summary.tripCount) * 1000) / 10
                          : 0;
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
                          <span>สัดส่วน {share}% · {customer.tripCount} เที่ยว</span>
                          <span>ค่าเที่ยว ฿{formatMoney(customer.driverPaySatang)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className={styles.ledgerGrid} aria-label="สรุปตัวเลขเดินรถทั้งหมด">
                <div className={styles.ledgerCell}>
                  <span>เที่ยววิ่งรวม</span>
                  <strong>{insights.summary.tripCount} เที่ยว</strong>
                </div>
                <div className={styles.ledgerCell}>
                  <span>ค่าเที่ยวคนขับรวม</span>
                  <strong>฿{formatMoney(insights.summary.driverPaySatang)}</strong>
                </div>
                <div className={styles.ledgerCell}>
                  <span>ค่าน้ำมันรวม</span>
                  <strong>฿{formatMoney(insights.summary.fuelCostSatang)}</strong>
                </div>
                <div className={styles.ledgerCell}>
                  <span>ต้นทุนเดินรถรวม</span>
                  <strong>฿{formatMoney(insights.summary.totalCostSatang)}</strong>
                </div>
                <div className={styles.ledgerCell}>
                  <span>ยอดเรียกเก็บลูกค้า</span>
                  <strong>฿{formatMoney(insights.summary.billingSatang)}</strong>
                </div>
                <div className={styles.ledgerCell}>
                  <span>น้ำหนักบรรทุกรวม</span>
                  <strong>{formatTons(insights.summary.weightKg)} ตัน</strong>
                </div>
              </div>
            </section>
          </div>

          {/* Row 6: Fleet Cards Directory */}
          <section className={styles.card} ref={fleetSectionRef} aria-label="สรุปผลงานรายคัน">
            <div className={styles.cardHead}>
              <div className={styles.cardHeadText}>
                <h3>
                  สรุปรายคัน
                  {!selectedTruck && segmentFilter !== 'all'
                    ? ` (แสดง ${filteredTrucks.length} จาก ${insights.trucks.length} คัน)`
                    : ''}
                </h3>
                <p className={styles.cardSub}>
                  กดเลือกรถเพื่อดูกราฟแนวโน้ม โครงสร้างต้นทุน และเส้นทางเฉพาะคัน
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
                            <span>จำนวนเที่ยว</span>
                            <strong>{truck.totals.tripCount} เที่ยว</strong>
                          </div>
                          <div className={styles.personMiniBox}>
                            <span>สัดส่วนงานกองรถ</span>
                            <strong>{truck.tripShare}%</strong>
                          </div>
                        </div>

                        <dl style={{ marginTop: '0.65rem' }}>
                          <div>
                            <dt>วันที่ออกวิ่ง / เฉลี่ยต่อวัน</dt>
                            <dd>
                              {truck.activeDays} วัน ({truck.avgTripsPerActiveDay} เที่ยว/วัน)
                            </dd>
                          </div>
                          <div>
                            <dt>ค่าเที่ยวคนขับรวม</dt>
                            <dd>{formatMoney(truck.totals.driverPaySatang)} บาท</dd>
                          </div>
                          {truck.totals.fuelCostSatang > 0 && (
                            <div>
                              <dt>ค่าน้ำมันรวม</dt>
                              <dd>{formatMoney(truck.totals.fuelCostSatang)} บาท</dd>
                            </div>
                          )}
                          {truck.billingSatang > 0 && (
                            <div>
                              <dt>เรียกเก็บ / กำไรขั้นต้น</dt>
                              <dd>
                                {formatMoney(truck.billingSatang)} / {formatMoney(truck.marginSatang)}
                              </dd>
                            </div>
                          )}
                          <div>
                            <dt>ค่าเที่ยวเฉลี่ยต่อเที่ยว</dt>
                            <dd>{formatMoney(truck.avgDriverPayPerTripSatang)} บาท</dd>
                          </div>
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
                <h3>รายละเอียด {PERIOD_LABELS[period]}</h3>
                <p className={styles.cardSub}>ตัวเลขตรวจสอบย้อนหลังครบทุกช่วงเวลาและรายการต้นทุน</p>
              </div>
            </div>

            {rows.length === 0 ? (
              <p className={styles.emptyCardNote}>ไม่มีข้อมูลในช่วงที่เลือก</p>
            ) : (
              <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="ตารางข้อมูลรถสิบล้อ">
                <table className={styles.dataTable}>
                  <thead>
                    <tr>
                      <th scope="col">ช่วงเวลา</th>
                      <th scope="col">เที่ยววิ่ง</th>
                      <th scope="col">มีรายได้ / เปล่า</th>
                      {insights.summary.weightKg > 0 && <th scope="col">น้ำหนัก (ตัน)</th>}
                      <th scope="col">ค่าเที่ยว (บาท)</th>
                      {insights.summary.hasFuelData && <th scope="col">ค่าน้ำมัน (บาท)</th>}
                      {insights.summary.hasBillingData && <th scope="col">เรียกเก็บ (บาท)</th>}
                      {insights.summary.hasBillingData && <th scope="col">กำไรขั้นต้น (บาท)</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(row => {
                      const billing = row.billingSatang || 0;
                      const margin = billing - row.totalCostSatang;
                      return (
                        <tr key={row.key}>
                          <th scope="row">{formatTruckBucketLabel(row.key, period)}</th>
                          <td>{row.tripCount}</td>
                          <td>
                            {row.billableTripCount || 0} / {row.emptyTripCount || 0}
                          </td>
                          {insights.summary.weightKg > 0 && <td>{formatTons(row.weightKg || 0)}</td>}
                          <td>
                            <strong>{formatMoney(row.driverPaySatang)}</strong>
                          </td>
                          {insights.summary.hasFuelData && <td>{formatMoney(row.fuelCostSatang)}</td>}
                          {insights.summary.hasBillingData && <td>{formatMoney(billing)}</td>}
                          {insights.summary.hasBillingData && (
                            <td>{billing > 0 ? formatMoney(margin) : '—'}</td>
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
