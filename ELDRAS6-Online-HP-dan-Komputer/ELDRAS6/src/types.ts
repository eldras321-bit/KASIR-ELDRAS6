export type RoomType = 'AC' | 'NON_AC';
export type DurationType = 'harian' | 'mingguan' | 'bulanan';
export type OccupancyType = '1 Orang' | '>1 Orang';
export type NavTab = 'kasir' | 'kamar' | 'laporan' | 'pengaturan';
export type ReportPeriodFilter = 'all' | 'today' | 'week' | 'month';
export type RoomStatusFilter = 'all' | 'active' | 'overdue' | 'done';
export type WaDeliveryStatus = 'pending' | 'sent' | 'failed' | 'no_phone' | 'queued_app';

export interface Transaction {
  id: string;
  ownerId: string;
  date: string; // YYYY-MM-DD
  checkInTime: string; // HH:MM
  checkInText: string;
  checkOutText: string;
  checkOutTimestamp: number;
  checkedOutDone: boolean;
  guestName: string;
  guestPhone?: string;
  roomNumber: string;
  roomType: RoomType;
  occupancy: OccupancyType;
  durationType: DurationType;
  durationQty: number;
  durationText: string;
  normalTotal: number;
  total: number;
  isNego: boolean;
  notes?: string;
  checkInWaStatus?: WaDeliveryStatus;
  checkOutWaStatus?: WaDeliveryStatus;
  checkOutWaSentAtMs?: number;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface WorkspaceSettings {
  kosName: string;
  adminPhone: string;
  sheetWebAppUrl: string;
  waGatewayUrl: string;
  hasWaGatewayToken: boolean;
  autoWaOnCheckIn: boolean;
  autoWaOnCheckOut: boolean;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}
