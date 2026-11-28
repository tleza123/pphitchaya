/**
 * Data contracts and TypeScript interfaces for the Truck App domain.
 */

export interface TruckDoc {
  truckId: string;
  plateNumber: string;
  driverName: string;
  driverId?: string;
  baseWageSatang?: number;
  notes?: string;
  status: 'ACTIVE' | 'SUSPENDED';
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export interface TruckOriginDoc {
  originId: string;
  name: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export interface TruckDestinationDoc {
  destinationId: string;
  name: string;
  driverPaySatang: number; // Integer satang
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export interface TruckTripItem {
  tripId?: string;
  pricingVersion?: 3;
  originId?: string | null;
  departureDate?: string;
  arrivalDate?: string | null;
  weightKg?: number | null;
  billingPricingMode?: 'PER_TRIP';
  departureTime?: string | null;
  arrivalTime?: string | null;
  billable?: boolean;
  driverExtraNote?: string;
  billingExtraNote?: string;
  overrideReason?: string | null;
  tripIndex: number;
  fromLocation: string;
  destinationMode: string; // 'DEST_<id>' | '__OTHER__'
  destinationId?: string | null;
  destinationName: string;
  manualDriverPaySatang?: number; // Explicit per-trip pay for __OTHER__ destinations only.
  driverPaySatang?: number | null; // null means price pending; client writes omit this field
  legacyDriverExtraSatang?: number;
  note: string;
  departedAt?: string;
  arrivedAt?: string | null;
  status?: 'OPEN' | 'COMPLETED' | 'CANCELLED';
  customerName?: string;
  customerId?: string | null;
  invoiceId?: string | null;
  billingSatang?: number | null;
  billingExtraSatang?: number;
  driverExtraSatang?: number;
  driverTariffId?: string | null;
  driverTariffRevision?: number | null;
  driverRateSource?: 'STANDARD' | 'OVERRIDE' | 'PENDING';
  billingTariffId?: string | null;
  billingTariffRevision?: number | null;
  billingRateSource?: 'STANDARD' | 'MANUAL' | 'OVERRIDE' | 'PENDING' | 'NON_BILLABLE';
  accountingMonth?: string;
}

export interface TruckPhotoMeta {
  photoId: string;
  sizeKb: number;
  width: number;
  height: number;
  contentType: 'image/webp';
  createdAt: string;
}

export interface TruckDailyRecordDoc {
  driverId?: string | null;
  recordId: string; // `${dateKey}_${truckId}`
  sourceDateKey?: string; // Source record date for edits
  dateKey: string;  // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  truckId: string;
  plateNumberSnapshot: string;
  driverNameSnapshot: string;
  fuelCostSatang: number; // Integer satang
  totalDriverPaySatang: number; // Sum of trips[i].driverPaySatang
  tripCount: number;
  trips: TruckTripItem[];
  photos: TruckPhotoMeta[];
  revision: number;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

export interface TruckPhotoDoc {
  photoId: string;
  data: string; // Base64 WebP string
  contentType: 'image/webp';
  sizeKb: number;
  width: number;
  height: number;
  createdAt: string;
  updatedBy: string;
}

export interface TruckProfileDoc {
  companyName: string;
  revision: number;
  updatedAt: string;
}

export interface LineSettingsDoc {
  channelAccessToken: string;
  defaultTargetId: string;
  attendanceTargetId?: string;
  truckTargetId?: string;
  dailySummaryEnabled: boolean;
  dailySummaryHour: number;
  revision: number;
  updatedAt: string;
}

export interface TruckMonthDoc {
  monthKey: string;
  recordCount: number;
  totalTrips: number;
  totalDriverPaySatang: number;
  totalFuelCostSatang: number;
  updatedAt: string;
}

export interface TruckMonthlyRow {
  truckId: string;
  plateNumber: string;
  driverName: string;
  tripCount: number;
  totalDriverPaySatang: number;
  totalFuelCostSatang: number;
}

export interface TruckMonthlyTotals {
  totalTrips: number;
  totalDriverPaySatang: number;
  totalFuelCostSatang: number;
  totalCostSatang: number;
  activeTruckCount: number;
}

export interface TruckMonthlyReport {
  unpricedTripCount?: number;
  savedRecords?: TruckDailyRecordDoc[];
  monthKey: string;
  totals: TruckMonthlyTotals;
  perTruck: TruckMonthlyRow[];
  records: TruckDailyRecordDoc[];
}

export type TruckReportPeriod = 'day' | 'month' | 'year';

export interface TruckAnalyticsBucket {
  key: string; // 'YYYY-MM-DD' | 'YYYY-MM' | 'YYYY'
  tripCount: number;
  driverPaySatang: number;
  fuelCostSatang: number;
  totalCostSatang: number;
  billingSatang?: number;
  billableTripCount?: number;
  emptyTripCount?: number;
  unpricedDriverTripCount?: number;
  unpricedBillingTripCount?: number;
  missingWeightTripCount?: number;
  weightedTripCount?: number;
  invoicedTripCount?: number;
  invoicedSatang?: number;
  unbilledReadyTripCount?: number;
  unbilledReadySatang?: number;
  completedTripCount?: number;
  openTripCount?: number;
  weightKg?: number;
  activeDays?: number;
}

export interface TruckAnalyticsTotals {
  tripCount: number;
  driverPaySatang: number;
  fuelCostSatang: number;
  totalCostSatang: number;
  billingSatang?: number;
  billableTripCount?: number;
  emptyTripCount?: number;
  unpricedDriverTripCount?: number;
  unpricedBillingTripCount?: number;
  missingWeightTripCount?: number;
  weightedTripCount?: number;
  invoicedTripCount?: number;
  invoicedSatang?: number;
  unbilledReadyTripCount?: number;
  unbilledReadySatang?: number;
  completedTripCount?: number;
  openTripCount?: number;
  weightKg?: number;
  activeDays?: number;
}

export interface TruckRouteSummary {
  routeKey: string;
  origin: string;
  destination: string;
  tripCount: number;
  driverPaySatang: number;
  billingSatang: number;
  weightKg: number;
  weightedTripCount?: number;
}

export interface TruckCustomerSummary {
  customerKey: string;
  customerName: string;
  tripCount: number;
  driverPaySatang: number;
  billingSatang: number;
  weightKg: number;
  weightedTripCount?: number;
  invoicedSatang?: number;
  unbilledReadySatang?: number;
}

export interface TruckOriginSummary {
  originName: string;
  tripCount: number;
  driverPaySatang: number;
  billingSatang: number;
  weightKg: number;
  weightedTripCount: number;
}

export interface TruckAnalyticsTruck {
  truckId: string;
  plateNumber: string;
  driverName: string;
  status?: 'ACTIVE' | 'SUSPENDED';
  totals: TruckAnalyticsTotals;
  buckets: TruckAnalyticsBucket[];
  routes?: TruckRouteSummary[];
  customers?: TruckCustomerSummary[];
  origins?: TruckOriginSummary[];
}

export interface TruckAnalyticsResult {
  period: TruckReportPeriod;
  today: string;
  months: string[];
  totals: TruckAnalyticsTotals;
  buckets: TruckAnalyticsBucket[];
  trucks: TruckAnalyticsTruck[];
  routes?: TruckRouteSummary[];
  customers?: TruckCustomerSummary[];
  origins?: TruckOriginSummary[];
}
