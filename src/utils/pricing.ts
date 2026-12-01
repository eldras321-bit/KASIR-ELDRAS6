import type { DurationType, OccupancyType, RoomType } from '../types';

export interface RateInfo {
  base: number;
  extra: number;
  label: string;
  hint: string;
}

export const PRICING: Record<RoomType, Record<DurationType, RateInfo>> = {
  AC: {
    harian: { base: 100000, extra: 50000, label: 'Hari', hint: 'Per 24 Jam' },
    mingguan: { base: 450000, extra: 250000, label: 'Minggu', hint: '7 Hari' },
    bulanan: { base: 1000000, extra: 300000, label: 'Bulan', hint: '1 Bulan' },
  },
  NON_AC: {
    harian: { base: 65000, extra: 35000, label: 'Hari', hint: 'Per 24 Jam' },
    mingguan: { base: 300000, extra: 125000, label: 'Minggu', hint: '7 Hari' },
    bulanan: { base: 750000, extra: 250000, label: 'Bulan', hint: '1 Bulan' },
  },
};

export function formatRp(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateShort(dateObj: Date): string {
  const d = String(dateObj.getDate()).padStart(2, '0');
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const y = dateObj.getFullYear();
  return `${d}/${m}/${y}`;
}

export function formatTimeShort(dateObj: Date): string {
  const h = String(dateObj.getHours()).padStart(2, '0');
  const min = String(dateObj.getMinutes()).padStart(2, '0');
  return `${h}:${min}`;
}

export function getDefaultDateTime(): { date: string; time: string } {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return {
    date: `${year}-${month}-${day}`,
    time: `${hours}:${minutes}`,
  };
}

export interface RentalCalculation {
  basePrice: number;
  extraPrice: number;
  normalTotal: number;
  finalTotal: number;
  negoDiff: number;
  isNego: boolean;
  unitLabel: string;
  checkInFormatted: string;
  checkOutFormatted: string;
  checkOutTimestamp: number;
}

export function calculateRentalSummary(params: {
  roomType: RoomType;
  occupancy: OccupancyType;
  durationType: DurationType;
  durationQty: number;
  checkInDate: string;
  checkInTime: string;
  negoPriceInput: string;
}): RentalCalculation {
  const qty = Math.max(1, Math.min(365, Math.floor(params.durationQty || 1)));
  const rate = PRICING[params.roomType][params.durationType];
  const basePrice = rate.base;
  const extraPrice = params.occupancy === '>1 Orang' ? rate.extra : 0;
  const subTotal = basePrice + extraPrice;
  const normalTotal = subTotal * qty;

  const trimmedNego = params.negoPriceInput.trim();
  const parsedNego = trimmedNego !== '' ? Number(trimmedNego) : NaN;
  const isNego = trimmedNego !== '' && !Number.isNaN(parsedNego) && parsedNego >= 0;
  const finalTotal = isNego ? Math.round(parsedNego) : normalTotal;
  const negoDiff = normalTotal - finalTotal;

  let checkInFormatted = '-';
  let checkOutFormatted = '-';
  let checkOutTimestamp = Date.now() + 24 * 3600 * 1000;

  if (/^\d{4}-\d{2}-\d{2}$/.test(params.checkInDate)) {
    const safeTime = /^\d{2}:\d{2}$/.test(params.checkInTime) ? params.checkInTime : '12:00';
    const startDate = new Date(`${params.checkInDate}T${safeTime}:00`);
    if (!Number.isNaN(startDate.getTime())) {
      const endDate = new Date(startDate.getTime());
      if (params.durationType === 'harian') {
        endDate.setHours(endDate.getHours() + 24 * qty);
      } else if (params.durationType === 'mingguan') {
        endDate.setDate(endDate.getDate() + 7 * qty);
      } else if (params.durationType === 'bulanan') {
        endDate.setMonth(endDate.getMonth() + qty);
      }
      checkInFormatted = `${formatDateShort(startDate)} ${formatTimeShort(startDate)}`;
      checkOutFormatted = `${formatDateShort(endDate)} ${formatTimeShort(endDate)}`;
      checkOutTimestamp = endDate.getTime();
    }
  }

  return {
    basePrice,
    extraPrice,
    normalTotal,
    finalTotal,
    negoDiff,
    isNego,
    unitLabel: rate.label,
    checkInFormatted,
    checkOutFormatted,
    checkOutTimestamp,
  };
}

export function formatRemainingDuration(checkOutTimestamp: number, nowMs: number): {
  isOverdue: boolean;
  label: string;
} {
  const diffMs = checkOutTimestamp - nowMs;
  const absMinutes = Math.floor(Math.abs(diffMs) / 60000);
  const days = Math.floor(absMinutes / (60 * 24));
  const hours = Math.floor((absMinutes % (60 * 24)) / 60);
  const minutes = absMinutes % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days} hr`);
  if (hours > 0) parts.push(`${hours} jam`);
  if (days === 0 && (minutes > 0 || parts.length === 0)) parts.push(`${minutes} mnt`);

  const text = parts.join(' ');
  if (diffMs <= 0) {
    return {
      isOverdue: true,
      label: absMinutes < 1 ? 'Tepat waktu' : `Lewat ${text}`,
    };
  }
  return {
    isOverdue: false,
    label: `Sisa ${text}`,
  };
}
