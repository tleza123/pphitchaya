'use client';

import React, { useMemo, useState } from 'react';
import { Info, TrendingUp, Truck } from 'lucide-react';
import {
  TruckAnalyticsBucket,
  TruckAnalyticsTruck,
  TruckCustomerSummary,
  TruckOriginSummary,
  TruckReportPeriod,
  TruckRouteSummary
} from '@/lib/truck/types';
import {
  FleetHeatmapCell,
  FleetWeekdayPattern,
  formatTons,
  formatTruckBucketLabel,
  satangPerTon,
  TruckInsight
} from '@/lib/truck/fleet-insights';
import { formatMoney } from '@/lib/payroll/money';
import styles from '@/components/reports/detailed-reports.module.css';

function shortTagOf(text: string, maxGraphemes = 7): string {
  const trimmed = text.trim();
  if (!trimmed) return '?';
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter('th', { granularity: 'grapheme' });
    const segments = Array.from(segmenter.segment(trimmed), s => s.segment);
    if (segments.length <= maxGraphemes) return trimmed;
    return segments.slice(0, maxGraphemes).join('');
  }
  return trimmed.length <= maxGraphemes ? trimmed : trimmed.slice(0, maxGraphemes);
}

function shortPlaceTag(place: string, maxGraphemes = 7): string {
  const stripped = place
    .trim()
    .replace(/^(แพล้นปูน|ไซต์งาน|โกดัง|บ่อดิน|บ่อหิน|ท่าทราย|คลังสินค้า|คลัง|โรงงาน|ร้าน|บจก\.|หจก\.)\s*/u, '');
  return shortTagOf(stripped || place, maxGraphemes);
}

function formatCompactBaht(satang: number): string {
  const baht = satang / 100;
  const abs = Math.abs(baht);
  if (abs >= 1_000_000) return `${(baht / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(baht / 1_000).toFixed(1)}K`;
  return new Intl.NumberFormat('th-TH', { maximumFractionDigits: 0 }).format(baht);
}

function smoothSplinePath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;

  const n = points.length;
  const dx: number[] = [];
  const dy: number[] = [];
  const m: number[] = [];

  for (let i = 0; i < n - 1; i++) {
    dx.push(points[i + 1].x - points[i].x);
    dy.push(points[i + 1].y - points[i].y);
    m.push(dx[i] === 0 ? 0 : dy[i] / dx[i]);
  }

  const tangents: number[] = [m[0]];
  for (let i = 1; i < n - 1; i++) {
    tangents.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2);
  }
  tangents.push(m[n - 2]);

  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / m[i];
      const b = tangents[i + 1] / m[i];
      const hypot = Math.hypot(a, b);
      if (hypot > 3) {
        const scale = 3 / hypot;
        tangents[i] = scale * a * m[i];
        tangents[i + 1] = scale * b * m[i];
      }
    }
  }

  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const seg = dx[i] / 3;
    const cp1x = points[i].x + seg;
    const cp1y = points[i].y + tangents[i] * seg;
    const cp2x = points[i + 1].x - seg;
    const cp2y = points[i + 1].y - tangents[i + 1] * seg;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${points[i + 1].x.toFixed(2)} ${points[i + 1].y.toFixed(2)}`;
  }
  return d;
}

export function FleetActivityHeatmapCard({
  period,
  cells,
  weekdays,
  trucks,
  selectedTruckId,
  hasWeightData,
  peakLabel,
  lowestLabel,
  onSelectTruck
}: {
  period: TruckReportPeriod;
  cells: FleetHeatmapCell[];
  weekdays: FleetWeekdayPattern[];
  trucks: TruckAnalyticsTruck[];
  selectedTruckId: string;
  hasWeightData: boolean;
  peakLabel: string | null;
  lowestLabel: string | null;
  onSelectTruck: (truckId: string) => void;
}) {
  const [viewMode, setViewMode] = useState<'overview' | 'matrix'>('overview');
  const [heatMetric, setHeatMetric] = useState<'trips' | 'weight'>('trips');
  const [showInfo, setShowInfo] = useState(false);
  const [activeKey, setActiveKey] = useState<string | null>(null);

  const canShowMatrix = !selectedTruckId && trucks.length > 0 && cells.length > 0;
  const effectiveView = canShowMatrix ? viewMode : 'overview';
  const effectiveMetric = hasWeightData ? heatMetric : 'trips';

  const activeCell = useMemo(() => {
    if (!cells.length) return null;
    if (activeKey) {
      const found = cells.find(c => c.key === activeKey);
      if (found) return found;
    }
    const lastActive = [...cells].reverse().find(c => c.tripCount > 0);
    return lastActive || cells[cells.length - 1];
  }, [cells, activeKey]);

  const activeWeekdays = useMemo(() => weekdays.filter(w => w.tripCount > 0), [weekdays]);
  const maxWeekdayValue = Math.max(
    1,
    ...activeWeekdays.map(w => (effectiveMetric === 'weight' ? w.weightKg : w.tripCount))
  );

  const calendarWeeks = useMemo(() => {
    if (period !== 'day' || !cells.length) return [];
    const maxWeek = Math.max(...cells.map(c => c.weekIndex));
    const grid: Array<Array<FleetHeatmapCell | null>> = Array.from({ length: maxWeek + 1 }, () =>
      Array.from({ length: 7 }, () => null)
    );
    for (const cell of cells) {
      if (cell.weekday === null) continue;
      const row = cell.weekday === 0 ? 6 : cell.weekday - 1;
      grid[cell.weekIndex][row] = cell;
    }
    return grid;
  }, [period, cells]);

  const matrixKeys = useMemo(() => cells.map(c => c.key), [cells]);
  const maxTruckCellVal = useMemo(() => {
    let max = 1;
    for (const t of trucks) {
      for (const b of t.buckets) {
        const val = effectiveMetric === 'weight' ? b.weightKg || 0 : b.tripCount;
        if (val > max) max = val;
      }
    }
    return max;
  }, [trucks, effectiveMetric]);

  const levelClass = (level: 0 | 1 | 2 | 3 | 4) => {
    switch (level) {
      case 4:
        return styles.heatCellL4;
      case 3:
        return styles.heatCellL3;
      case 2:
        return styles.heatCellL2;
      case 1:
        return styles.heatCellL1;
      default:
        return styles.heatCellL0;
    }
  };

  return (
    <section className={styles.card} aria-label="ความถี่การบรรทุกและเที่ยววิ่ง">
      <div className={styles.cardHead}>
        <div className={styles.cardHeadText}>
          <div className={styles.cardTitleRow}>
            <h3>ความถี่การบรรทุกและเที่ยววิ่ง</h3>
            <button
              type="button"
              className={styles.infoIconBtn}
              aria-label="อธิบายแผนที่ความถี่การบรรทุก"
              aria-expanded={showInfo}
              onClick={() => setShowInfo(v => !v)}
            >
              <Info size={16} aria-hidden="true" />
            </button>
          </div>
          <p className={styles.cardSub}>
            {peakLabel ? (
              <>
                <span>สูงสุด: {peakLabel}</span>
                {lowestLabel && <span className={styles.subDivider}>·</span>}
                {lowestLabel && <span>น้อยสุดในวันวิ่ง: {lowestLabel}</span>}
              </>
            ) : (
              'ยังไม่มีบันทึกเที่ยวบรรทุกในช่วงเวลาที่เลือก'
            )}
          </p>
        </div>

        <div className={styles.actions}>
          {hasWeightData && (
            <div className={styles.pillSwitch} role="group" aria-label="หน่วยความหนาแน่น">
              <button
                type="button"
                className={`${styles.pillSwitchBtn} ${effectiveMetric === 'trips' ? styles.pillSwitchBtnActive : ''}`}
                aria-pressed={effectiveMetric === 'trips'}
                onClick={() => setHeatMetric('trips')}
              >
                เที่ยววิ่ง
              </button>
              <button
                type="button"
                className={`${styles.pillSwitchBtn} ${effectiveMetric === 'weight' ? styles.pillSwitchBtnActive : ''}`}
                aria-pressed={effectiveMetric === 'weight'}
                onClick={() => setHeatMetric('weight')}
              >
                น้ำหนัก (ตัน)
              </button>
            </div>
          )}

          {canShowMatrix && (
            <div className={styles.pillSwitch} role="group" aria-label="มุมมองแผนที่การบรรทุก">
              <button
                type="button"
                className={`${styles.pillSwitchBtn} ${effectiveView === 'overview' ? styles.pillSwitchBtnActive : ''}`}
                aria-pressed={effectiveView === 'overview'}
                onClick={() => setViewMode('overview')}
              >
                {period === 'day' ? 'ปฏิทินกองรถ' : 'ภาพรวมช่วงเวลา'}
              </button>
              <button
                type="button"
                className={`${styles.pillSwitchBtn} ${effectiveView === 'matrix' ? styles.pillSwitchBtnActive : ''}`}
                aria-pressed={effectiveView === 'matrix'}
                onClick={() => setViewMode('matrix')}
              >
                แยกรายคัน
              </button>
            </div>
          )}
        </div>
      </div>

      {showInfo && (
        <p className={styles.inlineHint}>
          ความเข้มของสีสะท้อนความหนาแน่นของ{effectiveMetric === 'weight' ? 'น้ำหนักสินค้าที่บรรทุก (ตัน)' : 'จำนวนเที่ยววิ่ง'}เทียบกับวันที่สูงสุดในช่วงที่เลือก แตะหรือเลื่อนเมาส์ที่แต่ละช่องเพื่อดูปริมาณตัน ค่าเที่ยว และยอดเรียกเก็บของช่วงนั้น
        </p>
      )}

      {cells.length === 0 ? (
        <p className={styles.emptyCardNote}>ไม่มีข้อมูลการบรรทุกในช่วงที่เลือก</p>
      ) : effectiveView === 'matrix' ? (
        <div className={styles.matrixScroll} tabIndex={0} role="region" aria-label="ตารางความถี่การบรรทุกรายคัน">
          <table className={styles.matrixTable}>
            <thead>
              <tr>
                <th scope="col" className={styles.matrixNameCol}>ทะเบียนรถ</th>
                {cells.map(cell => (
                  <th key={cell.key} scope="col" className={styles.matrixDateCol} title={cell.label}>
                    {cell.shortLabel}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {trucks.map(truck => {
                const byKey = new Map(truck.buckets.map(b => [b.key, b]));
                return (
                  <tr key={truck.truckId}>
                    <th scope="row" className={styles.matrixNameCol}>
                      <button
                        type="button"
                        className={styles.matrixPersonLink}
                        onClick={() => onSelectTruck(truck.truckId)}
                      >
                        {truck.plateNumber}
                      </button>
                    </th>
                    {matrixKeys.map(key => {
                      const b = byKey.get(key);
                      const trips = b?.tripCount || 0;
                      const weightKg = b?.weightKg || 0;
                      const val = effectiveMetric === 'weight' ? weightKg : trips;
                      const ratio = val / maxTruckCellVal;
                      const lvl: 0 | 1 | 2 | 3 | 4 =
                        val <= 0 ? 0 : ratio >= 0.8 ? 4 : ratio >= 0.55 ? 3 : ratio >= 0.3 ? 2 : 1;
                      const tip = `${truck.plateNumber} · ${formatTruckBucketLabel(key, period)}: ${trips} เที่ยว${weightKg > 0 ? ` · ${formatTons(weightKg)} ตัน` : ''}${b?.billingSatang ? ` · เรียกเก็บ ${formatMoney(b.billingSatang)} บาท` : ''}`;
                      return (
                        <td key={key} className={styles.matrixCellTd}>
                          <button
                            type="button"
                            className={`${styles.matrixDot} ${levelClass(lvl)}`}
                            aria-label={tip}
                            title={tip}
                            onMouseEnter={() => setActiveKey(key)}
                            onFocus={() => setActiveKey(key)}
                            onClick={() => setActiveKey(key)}
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : period === 'day' ? (
        <div className={styles.dayHeatLayout}>
          <div className={styles.calendarWrap}>
            <div className={styles.calendarGrid} role="grid" aria-label="ปฏิทินการบรรทุกรายวัน">
              <div className={styles.calendarDayLabels} aria-hidden="true">
                {['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.'].map(label => (
                  <span key={label}>{label}</span>
                ))}
              </div>
              <div className={styles.calendarWeeks}>
                {calendarWeeks.map((week, wIdx) => (
                  <div key={wIdx} className={styles.calendarWeekCol}>
                    {week.map((cell, dIdx) =>
                      cell ? (
                        <button
                          key={cell.key}
                          type="button"
                          className={`${styles.heatSquare} ${levelClass(effectiveMetric === 'weight' ? cell.weightLevel : cell.level)} ${activeCell?.key === cell.key ? styles.heatSquareSelected : ''}`}
                          onMouseEnter={() => setActiveKey(cell.key)}
                          onFocus={() => setActiveKey(cell.key)}
                          onClick={() => setActiveKey(cell.key)}
                          aria-label={`${cell.label}: ${cell.tripCount} เที่ยว ${cell.weightKg > 0 ? `${formatTons(cell.weightKg)} ตัน` : ''}`}
                        >
                          <span>{cell.shortLabel}</span>
                        </button>
                      ) : (
                        <span key={`empty-${wIdx}-${dIdx}`} className={styles.heatSquareSpacer} aria-hidden="true" />
                      )
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {activeWeekdays.length > 0 && (
            <div className={styles.weekdayRail} aria-label="ปริมาณการบรรทุกตามวันในสัปดาห์">
              <div className={styles.weekdayRailTitle}>
                {effectiveMetric === 'weight' ? 'ปริมาณบรรทุก (ตัน) ตามวันในสัปดาห์' : 'จำนวนเที่ยววิ่งตามวันในสัปดาห์'}
              </div>
              <div className={styles.weekdayBars}>
                {activeWeekdays.map(wd => {
                  const raw = effectiveMetric === 'weight' ? wd.weightKg : wd.tripCount;
                  return (
                    <div key={wd.weekday} className={styles.weekdayRow}>
                      <span className={styles.weekdayName}>{wd.shortLabel}</span>
                      <div className={styles.weekdayTrack}>
                        <div
                          className={`${styles.weekdayFill} ${styles.weekdayFillGood}`}
                          style={{ width: `${Math.max(8, (raw / maxWeekdayValue) * 100)}%` }}
                        />
                      </div>
                      <span className={styles.weekdayVal}>
                        {effectiveMetric === 'weight' ? `${formatTons(wd.weightKg)} ต.` : `${wd.tripCount} เที่ยว`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className={styles.periodStrip} role="list" aria-label="ความถี่การบรรทุกตามช่วงเวลา">
          {cells.map(cell => (
            <button
              key={cell.key}
              type="button"
              role="listitem"
              className={`${styles.periodTile} ${levelClass(effectiveMetric === 'weight' ? cell.weightLevel : cell.level)} ${activeCell?.key === cell.key ? styles.heatSquareSelected : ''}`}
              onMouseEnter={() => setActiveKey(cell.key)}
              onFocus={() => setActiveKey(cell.key)}
              onClick={() => setActiveKey(cell.key)}
            >
              <span className={styles.periodTileLabel}>{cell.shortLabel}</span>
              <strong className={styles.periodTileRate}>
                {cell.tripCount > 0
                  ? effectiveMetric === 'weight'
                    ? `${formatTons(cell.weightKg)} ต.`
                    : `${cell.tripCount} เที่ยว`
                  : '—'}
              </strong>
            </button>
          ))}
        </div>
      )}

      <div className={styles.heatFooter}>
        <div className={styles.heatLegend} aria-label="คำอธิบายระดับความหนาแน่น">
          <span>ว่าง</span>
          <span className={`${styles.legendDot} ${styles.heatCellL0}`} />
          <span className={`${styles.legendDot} ${styles.heatCellL1}`} />
          <span className={`${styles.legendDot} ${styles.heatCellL2}`} />
          <span className={`${styles.legendDot} ${styles.heatCellL3}`} />
          <span className={`${styles.legendDot} ${styles.heatCellL4}`} />
          <span>หนาแน่น</span>
        </div>

        {activeCell && (
          <div className={styles.heatReadout} aria-live="polite">
            <strong>{activeCell.label}</strong>
            {activeCell.tripCount > 0 ? (
              <span>
                {activeCell.tripCount} เที่ยว
                {activeCell.weightKg > 0 ? ` · ${formatTons(activeCell.weightKg)} ตัน` : ''}
                {` · ค่าเที่ยว ฿${formatMoney(activeCell.driverPaySatang)}`}
                {activeCell.billingSatang > 0 ? ` · เรียกเก็บ ฿${formatMoney(activeCell.billingSatang)}` : ''}
              </span>
            ) : (
              <span>ไม่มีรายการบรรทุก</span>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export type FleetTrendMetric =
  | 'weightKg'
  | 'billingSatang'
  | 'marginSatang'
  | 'driverPaySatang'
  | 'tripCount'
  | 'fuelCostSatang';

export function FleetTrendChartCard({
  rows,
  period,
  hasBillingData,
  hasFuelData,
  hasWeightData
}: {
  rows: TruckAnalyticsBucket[];
  period: TruckReportPeriod;
  hasBillingData: boolean;
  hasFuelData: boolean;
  hasWeightData: boolean;
}) {
  const options = useMemo(() => {
    const list: Array<{ key: FleetTrendMetric; label: string; kind: 'money' | 'tons' | 'trips' }> = [];
    if (hasWeightData) {
      list.push({ key: 'weightKg', label: 'น้ำหนักบรรทุก (ตัน)', kind: 'tons' });
    }
    if (hasBillingData) {
      list.push({ key: 'billingSatang', label: 'ยอดเรียกเก็บลูกค้า', kind: 'money' });
      list.push({ key: 'marginSatang', label: 'ส่วนต่างหลังค่าเที่ยว', kind: 'money' });
    }
    list.push({ key: 'driverPaySatang', label: 'ค่าเที่ยวคนขับ', kind: 'money' });
    list.push({ key: 'tripCount', label: 'จำนวนเที่ยววิ่ง', kind: 'trips' });
    if (hasFuelData) {
      list.push({ key: 'fuelCostSatang', label: 'ค่าน้ำมัน', kind: 'money' });
    }
    return list;
  }, [hasBillingData, hasFuelData, hasWeightData]);

  const [metric, setMetric] = useState<FleetTrendMetric>(hasWeightData ? 'weightKg' : hasBillingData ? 'billingSatang' : 'driverPaySatang');
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const effectiveMetric = options.some(o => o.key === metric) ? metric : options[0].key;
  const meta = options.find(o => o.key === effectiveMetric) || options[0];

  const series = useMemo(() => {
    return rows.map(row => {
      const billing = row.billingSatang || 0;
      const value =
        effectiveMetric === 'weightKg'
          ? row.weightKg || 0
          : effectiveMetric === 'tripCount'
            ? row.tripCount
            : effectiveMetric === 'billingSatang'
              ? billing
              : effectiveMetric === 'marginSatang'
                ? billing - row.totalCostSatang
                : effectiveMetric === 'fuelCostSatang'
                  ? row.fuelCostSatang
                  : row.driverPaySatang;
      return {
        key: row.key,
        label: formatTruckBucketLabel(row.key, period),
        shortLabel: formatTruckBucketLabel(row.key, period, true),
        value,
        hasActivity: row.tripCount > 0 || row.totalCostSatang > 0 || billing > 0 || (row.weightKg || 0) > 0
      };
    });
  }, [rows, period, effectiveMetric]);

  const activeValues = useMemo(() => {
    const active = series.filter(s => s.hasActivity);
    return active.length > 0 ? active.map(s => s.value) : series.map(s => s.value);
  }, [series]);

  const avgValue = useMemo(() => {
    if (!activeValues.length) return 0;
    return activeValues.reduce((s, v) => s + v, 0) / activeValues.length;
  }, [activeValues]);

  const width = 540;
  const height = 248;
  const padLeft = 58;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const rawMax = Math.max(1, ...series.map(s => s.value));
  const rawMin = Math.min(0, ...series.map(s => s.value));
  const yMax = rawMax * 1.14;
  const yMin = rawMin < 0 ? rawMin * 1.14 : 0;
  const range = Math.max(1, yMax - yMin);

  const xAt = (idx: number) =>
    series.length <= 1 ? padLeft + plotW / 2 : padLeft + (idx / (series.length - 1)) * plotW;
  const yAt = (v: number) => padTop + ((yMax - v) / range) * plotH;

  const points = series.map((item, idx) => ({ x: xAt(idx), y: yAt(item.value) }));
  const lineD = smoothSplinePath(points);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(f => yMin + range * f);
  const labelEvery = series.length > 16 ? Math.ceil(series.length / 7) : series.length > 9 ? 2 : 1;

  const focusedIdx = hoverIndex !== null && hoverIndex < series.length ? hoverIndex : series.length - 1;
  const focusedPoint = series[focusedIdx];

  const strokeColor =
    effectiveMetric === 'billingSatang' || effectiveMetric === 'marginSatang'
      ? '#15803d'
      : effectiveMetric === 'fuelCostSatang'
        ? '#b45309'
        : '#0f2942';

  const formatMetricVal = (v: number) => {
    if (meta.kind === 'money') return `${formatMoney(Math.round(v))} บาท`;
    if (meta.kind === 'tons') return `${formatTons(Math.round(v))} ตัน`;
    return `${new Intl.NumberFormat('th-TH', { maximumFractionDigits: 1 }).format(v)} เที่ยว`;
  };

  const formatAxisVal = (v: number) => {
    if (meta.kind === 'money') return formatCompactBaht(v);
    if (meta.kind === 'tons') return `${new Intl.NumberFormat('th-TH', { maximumFractionDigits: 1 }).format(v / 1000)} ต.`;
    return new Intl.NumberFormat('th-TH', { maximumFractionDigits: 0 }).format(v);
  };

  return (
    <section className={`${styles.card} ${styles.chartCard}`} aria-label="กราฟเส้นแนวโน้มการบรรทุก">
      <div className={styles.cardHead}>
        <div className={styles.cardHeadText}>
          <div className={styles.cardTitleRow}>
            <TrendingUp size={18} className={styles.cardTitleIcon} aria-hidden="true" />
            <h3>แนวโน้มรายช่วงเวลา</h3>
          </div>
          <p className={styles.cardSub}>
            เฉลี่ย {formatMetricVal(avgValue)} / {period === 'day' ? 'วันวิ่ง' : period === 'month' ? 'เดือน' : 'ปี'}
          </p>
        </div>

        <select
          className={styles.compactSelect}
          aria-label="เลือกตัวชี้วัดกราฟแนวโน้ม"
          value={effectiveMetric}
          onChange={e => {
            setMetric(e.target.value as FleetTrendMetric);
            setHoverIndex(null);
          }}
        >
          {options.map(opt => (
            <option key={opt.key} value={opt.key}>{opt.label}</option>
          ))}
        </select>
      </div>

      {series.length === 0 ? (
        <p className={styles.emptyCardNote}>ยังไม่มีข้อมูลสำหรับแสดงกราฟแนวโน้ม</p>
      ) : (
        <>
          <div className={styles.svgChartBox}>
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className={styles.responsiveSvg}
              role="img"
              aria-label={`กราฟเส้นแนวโน้ม${meta.label}`}
              onMouseLeave={() => setHoverIndex(null)}
            >
              {yTicks.map((tick, idx) => (
                <g key={idx}>
                  <line x1={padLeft} x2={width - padRight} y1={yAt(tick)} y2={yAt(tick)} stroke="#e2e8f0" strokeWidth="1" />
                  <text x={padLeft - 8} y={yAt(tick) + 4} textAnchor="end" fontSize="11.5" fill="#475569">
                    {formatAxisVal(tick)}
                  </text>
                </g>
              ))}

              {avgValue !== 0 && (
                <line
                  x1={padLeft}
                  x2={width - padRight}
                  y1={yAt(avgValue)}
                  y2={yAt(avgValue)}
                  stroke={strokeColor}
                  strokeOpacity="0.32"
                  strokeDasharray="4 4"
                  strokeWidth="1.25"
                />
              )}

              <path
                d={lineD}
                fill="none"
                stroke={strokeColor}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {focusedPoint && points[focusedIdx] && (
                <g>
                  <line
                    x1={points[focusedIdx].x}
                    x2={points[focusedIdx].x}
                    y1={padTop}
                    y2={height - padBottom}
                    stroke="#94a8be"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                  <circle cx={points[focusedIdx].x} cy={points[focusedIdx].y} r="6.5" fill={strokeColor} fillOpacity="0.18" />
                  <circle
                    cx={points[focusedIdx].x}
                    cy={points[focusedIdx].y}
                    r="3.8"
                    fill="#ffffff"
                    stroke={strokeColor}
                    strokeWidth="2.2"
                  />
                </g>
              )}

              {series.map((item, idx) => {
                const show = idx === 0 || idx === series.length - 1 || idx % labelEvery === 0;
                if (!show) return null;
                return (
                  <text
                    key={item.key}
                    x={xAt(idx)}
                    y={height - 10}
                    textAnchor="middle"
                    fontSize="11.5"
                    fill={idx === focusedIdx ? '#081827' : '#475569'}
                    fontWeight={idx === focusedIdx ? '700' : '400'}
                  >
                    {item.shortLabel}
                  </text>
                );
              })}

              {series.map((item, idx) => {
                const stepW = series.length <= 1 ? plotW : plotW / Math.max(1, series.length - 1);
                const left = Math.max(padLeft, xAt(idx) - stepW / 2);
                const right = Math.min(width - padRight, xAt(idx) + stepW / 2);
                return (
                  <rect
                    key={`hit-${item.key}`}
                    x={left}
                    y={padTop}
                    width={Math.max(8, right - left)}
                    height={plotH}
                    fill="transparent"
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={() => setHoverIndex(idx)}
                    onClick={() => setHoverIndex(idx)}
                  >
                    <title>{`${item.label}: ${formatMetricVal(item.value)}`}</title>
                  </rect>
                );
              })}
            </svg>
          </div>

          {focusedPoint && (
            <div className={styles.chartFooterReadout} aria-live="polite">
              <span className={styles.readoutSwatch} style={{ backgroundColor: strokeColor }} />
              <strong>{focusedPoint.label}</strong>
              <span className={styles.readoutSep}>:</span>
              <span className={styles.readoutVal}>{formatMetricVal(focusedPoint.value)}</span>
              {avgValue > 0 && (
                <span className={styles.readoutMuted}>
                  ({focusedPoint.value >= avgValue ? '+' : ''}
                  {Math.round(((focusedPoint.value - avgValue) / avgValue) * 100)}% เทียบค่าเฉลี่ย)
                </span>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

type FleetBarMode = 'truck_weight' | 'truck_trips' | 'truck_billing' | 'truck_pay' | 'routes' | 'customers' | 'origins';

interface FleetBarItem {
  id: string;
  label: string;
  marker: string;
  value: number;
  displayValue: string;
  shareText: string;
  color?: string;
  truckId?: string;
}

export function FleetComparisonBarCard({
  trucks,
  routes,
  customers,
  origins,
  singleTruck,
  hasBillingData,
  hasWeightData,
  onSelectTruck
}: {
  trucks: TruckInsight[];
  routes: TruckRouteSummary[];
  customers: TruckCustomerSummary[];
  origins: TruckOriginSummary[];
  singleTruck: TruckInsight | null;
  hasBillingData: boolean;
  hasWeightData: boolean;
  onSelectTruck: (truckId: string) => void;
}) {
  const [teamMode, setTeamMode] = useState<FleetBarMode>(hasWeightData ? 'truck_weight' : 'truck_trips');
  const [soloMode, setSoloMode] = useState<'finance' | 'routes' | 'customers'>('finance');
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const effectiveTeamMode: FleetBarMode =
    teamMode === 'truck_weight' && !hasWeightData
      ? 'truck_trips'
      : teamMode === 'truck_billing' && !hasBillingData
        ? 'truck_pay'
        : teamMode === 'customers' && customers.length === 0
          ? 'routes'
          : teamMode === 'origins' && origins.length === 0
            ? 'routes'
            : teamMode;

  const effectiveSoloMode =
    soloMode === 'customers' && customers.length === 0
      ? 'routes'
      : soloMode;

  const items: FleetBarItem[] = useMemo(() => {
    if (singleTruck) {
      if (effectiveSoloMode === 'routes' && routes.length > 0) {
        const totalTrips = Math.max(1, singleTruck.totals.tripCount);
        return routes.slice(0, 8).map(r => ({
          id: r.routeKey,
          label: r.routeKey,
          marker: shortPlaceTag(r.destination, 7),
          value: hasWeightData && r.weightKg > 0 ? r.weightKg : r.tripCount,
          displayValue: hasWeightData && r.weightKg > 0 ? `${formatTons(r.weightKg)} ตัน` : `${r.tripCount} เที่ยว`,
          shareText: `${r.tripCount} เที่ยว (${Math.round((r.tripCount / totalTrips) * 100)}%) · เรียกเก็บ ฿${formatMoney(r.billingSatang)}`
        }));
      }
      if (effectiveSoloMode === 'customers' && customers.length > 0) {
        return customers.slice(0, 8).map(c => ({
          id: c.customerKey,
          label: c.customerName,
          marker: shortPlaceTag(c.customerName, 7),
          value: c.billingSatang > 0 ? c.billingSatang : c.tripCount,
          displayValue: c.billingSatang > 0 ? `${formatMoney(c.billingSatang)} บาท` : `${c.tripCount} เที่ยว`,
          shareText: `${c.tripCount} เที่ยว${c.weightKg > 0 ? ` · ${formatTons(c.weightKg)} ตัน` : ''}`
        }));
      }

      const list: FleetBarItem[] = [];
      if (singleTruck.billingSatang > 0) {
        list.push({
          id: 'billing',
          label: 'ยอดเรียกเก็บลูกค้า',
          marker: 'เรียกเก็บ',
          value: singleTruck.billingSatang,
          displayValue: `${formatMoney(singleTruck.billingSatang)} บาท`,
          shareText: singleTruck.revenuePerTonSatang > 0
            ? `เฉลี่ย ฿${formatMoney(singleTruck.revenuePerTonSatang)}/ตัน`
            : `เฉลี่ย ฿${formatMoney(singleTruck.avgBillingPerTripSatang)}/เที่ยว`,
          color: '#15803d'
        });
      }
      list.push({
        id: 'driver',
        label: 'ค่าเที่ยวคนขับ',
        marker: 'ค่าเที่ยว',
        value: singleTruck.totals.driverPaySatang,
        displayValue: `${formatMoney(singleTruck.totals.driverPaySatang)} บาท`,
        shareText: `เฉลี่ย ฿${formatMoney(singleTruck.avgDriverPayPerTripSatang)}/เที่ยว`,
        color: '#0f2942'
      });
      if (singleTruck.totals.fuelCostSatang > 0) {
        list.push({
          id: 'fuel',
          label: 'ค่าน้ำมัน',
          marker: 'น้ำมัน',
          value: singleTruck.totals.fuelCostSatang,
          displayValue: `${formatMoney(singleTruck.totals.fuelCostSatang)} บาท`,
          shareText: `เฉลี่ย ฿${formatMoney(singleTruck.avgFuelPerTripSatang)}/เที่ยว`,
          color: '#b45309'
        });
      }
      if (singleTruck.billingSatang > 0) {
        list.push({
          id: 'margin',
          label: 'ส่วนต่างหลังค่าเที่ยว',
          marker: 'ส่วนต่าง',
          value: Math.max(0, singleTruck.marginSatang),
          displayValue: `${formatMoney(singleTruck.marginSatang)} บาท`,
          shareText: singleTruck.marginSatang < 0 ? 'ต้นทุนสูงกว่ายอดเรียกเก็บ' : `อัตรากำไร ${singleTruck.marginRate}%`,
          color: singleTruck.marginSatang < 0 ? '#b91c1c' : '#0369a1'
        });
      }
      return list;
    }

    if (effectiveTeamMode === 'routes') {
      const totalTons = Math.max(1, routes.reduce((s, r) => s + r.weightKg, 0));
      const totalTrips = Math.max(1, routes.reduce((s, r) => s + r.tripCount, 0));
      return routes.slice(0, 8).map(r => {
        const useTons = hasWeightData && r.weightKg > 0;
        const perTon = satangPerTon(r.billingSatang, r.weightKg);
        return {
          id: r.routeKey,
          label: r.routeKey,
          marker: shortPlaceTag(r.destination, 7),
          value: useTons ? r.weightKg : r.tripCount,
          displayValue: useTons ? `${formatTons(r.weightKg)} ตัน` : `${r.tripCount} เที่ยว`,
          shareText: useTons
            ? `${Math.round((r.weightKg / totalTons) * 100)}% ของตันรวม · ${r.tripCount} เที่ยว${perTon > 0 ? ` · ฿${formatMoney(perTon)}/ตัน` : ''}`
            : `${Math.round((r.tripCount / totalTrips) * 100)}% ของเที่ยว · ค่าเที่ยว ฿${formatMoney(r.driverPaySatang)}`
        };
      });
    }

    if (effectiveTeamMode === 'origins') {
      const totalTons = Math.max(1, origins.reduce((s, o) => s + o.weightKg, 0));
      return origins.slice(0, 8).map(o => {
        const useTons = hasWeightData && o.weightKg > 0;
        return {
          id: o.originName,
          label: `ต้นทาง: ${o.originName}`,
          marker: shortPlaceTag(o.originName, 7),
          value: useTons ? o.weightKg : o.tripCount,
          displayValue: useTons ? `${formatTons(o.weightKg)} ตัน` : `${o.tripCount} เที่ยว`,
          shareText: `${o.tripCount} เที่ยว${useTons ? ` · ${Math.round((o.weightKg / totalTons) * 100)}% ของน้ำหนักรวม` : ''}${o.billingSatang > 0 ? ` · เรียกเก็บ ฿${formatMoney(o.billingSatang)}` : ''}`
        };
      });
    }

    if (effectiveTeamMode === 'customers') {
      const totalRev = Math.max(1, customers.reduce((s, c) => s + c.billingSatang, 0));
      return customers.slice(0, 8).map(c => ({
        id: c.customerKey,
        label: c.customerName,
        marker: shortPlaceTag(c.customerName, 7),
        value: c.billingSatang > 0 ? c.billingSatang : c.tripCount,
        displayValue: c.billingSatang > 0 ? `${formatMoney(c.billingSatang)} บาท` : `${c.tripCount} เที่ยว`,
        shareText: c.billingSatang > 0
          ? `${Math.round((c.billingSatang / totalRev) * 100)}% ของรายได้ · ${c.tripCount} เที่ยว${c.weightKg > 0 ? ` · ${formatTons(c.weightKg)} ตัน` : ''}`
          : `${c.tripCount} เที่ยว`
      }));
    }

    if (effectiveTeamMode === 'truck_pay') {
      const totalPay = Math.max(1, trucks.reduce((s, t) => s + t.totals.driverPaySatang, 0));
      return [...trucks]
        .sort((a, b) => b.totals.driverPaySatang - a.totals.driverPaySatang)
        .slice(0, 10)
        .map(t => ({
          id: t.truckId,
          label: `${t.plateNumber} (${t.driverName})`,
          marker: shortTagOf(t.plateNumber, 7),
          value: t.totals.driverPaySatang,
          displayValue: `${formatMoney(t.totals.driverPaySatang)} บาท`,
          shareText: `${Math.round((t.totals.driverPaySatang / totalPay) * 100)}% ของค่าเที่ยว · ${t.totals.tripCount} เที่ยว`,
          truckId: t.truckId
        }));
    }

    if (effectiveTeamMode === 'truck_billing') {
      const totalRev = Math.max(1, trucks.reduce((s, t) => s + t.billingSatang, 0));
      return [...trucks]
        .sort((a, b) => b.billingSatang - a.billingSatang)
        .slice(0, 10)
        .map(t => ({
          id: t.truckId,
          label: `${t.plateNumber} (${t.driverName})`,
          marker: shortTagOf(t.plateNumber, 7),
          value: t.billingSatang,
          displayValue: `${formatMoney(t.billingSatang)} บาท`,
          shareText: `${Math.round((t.billingSatang / totalRev) * 100)}% ของรายได้ · ส่วนต่าง ${t.marginRate}%`,
          color: t.billingSatang > 0 && t.marginSatang < 0 ? '#b91c1c' : undefined,
          truckId: t.truckId
        }));
    }

    if (effectiveTeamMode === 'truck_weight') {
      return [...trucks]
        .sort((a, b) => b.weightKg - a.weightKg || b.totals.tripCount - a.totals.tripCount)
        .slice(0, 10)
        .map(t => ({
          id: t.truckId,
          label: `${t.plateNumber} (${t.driverName})`,
          marker: shortTagOf(t.plateNumber, 7),
          value: t.weightKg,
          displayValue: `${formatTons(t.weightKg)} ตัน`,
          shareText: `${t.tonnageShare}% ของน้ำหนักรวม · ${t.totals.tripCount} เที่ยว (เฉลี่ย ${formatTons(t.avgWeightKgPerLoadedTrip)} ต./เที่ยว)`,
          truckId: t.truckId
        }));
    }

    return trucks.slice(0, 10).map(t => ({
      id: t.truckId,
      label: `${t.plateNumber} (${t.driverName})`,
      marker: shortTagOf(t.plateNumber, 7),
      value: t.totals.tripCount,
      displayValue: `${t.totals.tripCount} เที่ยว`,
      shareText: `${t.tripShare}% ของกองรถ${t.weightKg > 0 ? ` · ${formatTons(t.weightKg)} ตัน` : ''}`,
      truckId: t.truckId
    }));
  }, [trucks, routes, customers, origins, singleTruck, effectiveTeamMode, effectiveSoloMode, hasWeightData]);

  const axisKind: 'money' | 'tons' | 'trips' = singleTruck
    ? effectiveSoloMode === 'finance' || (effectiveSoloMode === 'customers' && customers.some(c => c.billingSatang > 0))
      ? 'money'
      : hasWeightData
        ? 'tons'
        : 'trips'
    : effectiveTeamMode === 'truck_pay' ||
        effectiveTeamMode === 'truck_billing' ||
        (effectiveTeamMode === 'customers' && customers.some(c => c.billingSatang > 0))
      ? 'money'
      : effectiveTeamMode === 'truck_weight' ||
          ((effectiveTeamMode === 'routes' || effectiveTeamMode === 'origins') && hasWeightData)
        ? 'tons'
        : 'trips';

  const maxVal = Math.max(1, ...items.map(i => i.value));
  const leaderId = useMemo(() => {
    if (!items.length) return null;
    return items.reduce((best, cur) => (cur.value > best.value ? cur : best), items[0]).id;
  }, [items]);

  const activeItem = useMemo(() => {
    if (!items.length) return null;
    if (hoveredId) {
      const found = items.find(i => i.id === hoveredId);
      if (found) return found;
    }
    return items.find(i => i.id === leaderId) || items[0];
  }, [items, hoveredId, leaderId]);

  const avgVal = items.length ? items.reduce((s, i) => s + i.value, 0) / items.length : 0;
  const sumVal = items.reduce((s, i) => s + i.value, 0);

  const width = 540;
  const height = 248;
  const padLeft = 56;
  const padRight = 18;
  const padTop = 36;
  const padBottom = 22;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const yMax = maxVal * 1.15;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(f => yMax * f);
  const slotW = plotW / Math.max(1, items.length);
  const barW = Math.min(34, Math.max(16, slotW * 0.46));

  const formatAxis = (v: number) => {
    if (axisKind === 'money') return formatCompactBaht(v);
    if (axisKind === 'tons') return `${new Intl.NumberFormat('th-TH', { maximumFractionDigits: 1 }).format(v / 1000)} ต.`;
    return new Intl.NumberFormat('th-TH', { maximumFractionDigits: 0 }).format(v);
  };

  const subtitle =
    axisKind === 'money'
      ? `เฉลี่ย ${formatMoney(Math.round(avgVal))} บาท`
      : axisKind === 'tons'
        ? `รวม ${formatTons(sumVal)} ตัน`
        : `รวม ${new Intl.NumberFormat('th-TH').format(sumVal)} เที่ยว`;

  return (
    <section className={`${styles.card} ${styles.chartCard}`} aria-label="กราฟแท่งเปรียบเทียบการบรรทุก">
      <div className={styles.cardHead}>
        <div className={styles.cardHeadText}>
          <div className={styles.cardTitleRow}>
            <Truck size={18} className={styles.cardTitleIcon} aria-hidden="true" />
            <h3>{singleTruck ? 'โครงสร้างการเงินและงานบรรทุก' : 'เปรียบเทียบการบรรทุกและรายได้'}</h3>
          </div>
          <p className={styles.cardSub}>{subtitle}</p>
        </div>

        {singleTruck ? (
          <div className={styles.pillSwitch} role="group" aria-label="มุมมองรายคัน">
            <button
              type="button"
              className={`${styles.pillSwitchBtn} ${effectiveSoloMode === 'finance' ? styles.pillSwitchBtnActive : ''}`}
              aria-pressed={effectiveSoloMode === 'finance'}
              onClick={() => { setSoloMode('finance'); setHoveredId(null); }}
            >
              การเงิน
            </button>
            <button
              type="button"
              className={`${styles.pillSwitchBtn} ${effectiveSoloMode === 'routes' ? styles.pillSwitchBtnActive : ''}`}
              aria-pressed={effectiveSoloMode === 'routes'}
              onClick={() => { setSoloMode('routes'); setHoveredId(null); }}
            >
              เส้นทาง
            </button>
            {customers.length > 0 && (
              <button
                type="button"
                className={`${styles.pillSwitchBtn} ${effectiveSoloMode === 'customers' ? styles.pillSwitchBtnActive : ''}`}
                aria-pressed={effectiveSoloMode === 'customers'}
                onClick={() => { setSoloMode('customers'); setHoveredId(null); }}
              >
                ลูกค้า
              </button>
            )}
          </div>
        ) : (
          <select
            className={styles.compactSelect}
            aria-label="เลือกมุมมองเปรียบเทียบการบรรทุก"
            value={effectiveTeamMode}
            onChange={e => { setTeamMode(e.target.value as FleetBarMode); setHoveredId(null); }}
          >
            {hasWeightData && <option value="truck_weight">รายคัน · น้ำหนัก (ตัน)</option>}
            <option value="truck_trips">รายคัน · เที่ยววิ่ง</option>
            {hasBillingData && <option value="truck_billing">รายคัน · ยอดเรียกเก็บ</option>}
            <option value="truck_pay">รายคัน · ค่าเที่ยวคนขับ</option>
            {routes.length > 0 && <option value="routes">เส้นทางยอดนิยม</option>}
            {customers.length > 0 && <option value="customers">ลูกค้ารายสำคัญ</option>}
            {origins.length > 0 && <option value="origins">แหล่งต้นทางสินค้า</option>}
          </select>
        )}
      </div>

      {items.length === 0 ? (
        <p className={styles.emptyCardNote}>ยังไม่มีข้อมูลสำหรับเปรียบเทียบ</p>
      ) : (
        <>
          <div className={styles.svgChartBox}>
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className={styles.responsiveSvg}
              role="img"
              aria-label="กราฟแท่งเปรียบเทียบการบรรทุกสินค้า"
              onMouseLeave={() => setHoveredId(null)}
            >
              {yTicks.map((tick, idx) => {
                const yPos = padTop + plotH - (tick / Math.max(1, yMax)) * plotH;
                return (
                  <g key={idx}>
                    <line x1={padLeft} x2={width - padRight} y1={yPos} y2={yPos} stroke="#e2e8f0" strokeWidth="1" />
                    <text x={padLeft - 8} y={yPos + 4} textAnchor="end" fontSize="11.5" fill="#475569">
                      {formatAxis(tick)}
                    </text>
                  </g>
                );
              })}

              {items.map((item, idx) => {
                const cx = padLeft + idx * slotW + slotW / 2;
                const barH = Math.max(item.value > 0 ? 4 : 0, (item.value / Math.max(1, yMax)) * plotH);
                const yTop = padTop + plotH - barH;
                const isHighlighted = activeItem?.id === item.id;
                const isLeader = item.id === leaderId;
                const fill = item.color
                  ? isHighlighted
                    ? item.color
                    : `${item.color}cc`
                  : isHighlighted || (hoveredId === null && isLeader)
                    ? '#0f2942'
                    : '#94a8be';
                const pillW = Math.min(Math.max(42, item.marker.length * 6.8 + 14), Math.max(44, slotW - 6));
                const pillY = Math.max(4, yTop - 27);

                return (
                  <g
                    key={item.id}
                    style={{ cursor: item.truckId ? 'pointer' : 'default' }}
                    onMouseEnter={() => setHoveredId(item.id)}
                    onClick={() => {
                      setHoveredId(item.id);
                      if (item.truckId) onSelectTruck(item.truckId);
                    }}
                  >
                    <rect
                      x={cx - pillW / 2}
                      y={pillY}
                      width={pillW}
                      height="21"
                      rx="10.5"
                      fill={isHighlighted ? '#0f2942' : '#e6eef5'}
                      stroke={isHighlighted ? '#0f2942' : '#b6c6d8'}
                      strokeWidth="1"
                    />
                    <text
                      x={cx}
                      y={pillY + 14.5}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill={isHighlighted ? '#ffffff' : '#0f2942'}
                    >
                      {item.marker}
                    </text>

                    <rect x={cx - barW / 2} y={yTop} width={barW} height={barH} rx="6" fill={fill}>
                      <title>{`${item.label}: ${item.displayValue} (${item.shareText})`}</title>
                    </rect>
                  </g>
                );
              })}
            </svg>
          </div>

          {activeItem && (
            <div className={styles.chartFooterReadout} aria-live="polite">
              <span className={styles.readoutBadge}>{activeItem.marker}</span>
              <strong>{activeItem.label}</strong>
              <span className={styles.readoutSep}>:</span>
              <span className={styles.readoutVal}>{activeItem.displayValue}</span>
              <span className={styles.readoutMuted}>({activeItem.shareText})</span>
            </div>
          )}
        </>
      )}
    </section>
  );
}
