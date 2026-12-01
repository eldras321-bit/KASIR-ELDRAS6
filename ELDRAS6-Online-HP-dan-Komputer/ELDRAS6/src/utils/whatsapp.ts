import { formatRp } from './pricing';

export const DEFAULT_ADMIN_PHONE = '+6281211109277';

export function normalizeWhatsAppPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('8')) {
    return `62${digits}`;
  }
  return digits;
}

export function buildWhatsAppProtocolUrl(phone: string, message: string): string {
  const normalized = normalizeWhatsAppPhone(phone);
  return `whatsapp://send?phone=${normalized}&text=${encodeURIComponent(message)}`;
}

/**
 * Membuka chat langsung di aplikasi WhatsApp yang sudah terpasang pada perangkat
 * menggunakan skema whatsapp:// tanpa membuka tab browser atau aplikasi baru.
 */
export function openExistingWhatsAppApp(phone: string, message: string): boolean {
  const normalized = normalizeWhatsAppPhone(phone);
  if (!normalized || normalized.length < 9) return false;

  const uri = buildWhatsAppProtocolUrl(normalized, message);
  const anchor = document.createElement('a');
  anchor.href = uri;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  return true;
}

export function buildWhatsAppBillMessage(params: {
  kosName: string;
  adminPhone?: string;
  guestName: string;
  roomNumber: string;
  roomType: 'AC' | 'NON_AC';
  occupancy: string;
  durationText: string;
  checkInText: string;
  checkOutText: string;
  normalTotal: number;
  total: number;
  isNego: boolean;
  notes?: string;
}): string {
  const adminContact = params.adminPhone || DEFAULT_ADMIN_PHONE;
  const lines = [
    `*RINCIAN SEWA KAMAR - KOS ${params.kosName.toUpperCase()}*`,
    ``,
    `Halo *${params.guestName}*, berikut rincian sewa kamar Anda:`,
    `• Kamar: *${params.roomNumber}* (${params.roomType === 'AC' ? 'Ber-AC' : 'Non-AC'})`,
    `• Penghuni: ${params.occupancy}`,
    `• Durasi: ${params.durationText}`,
    `• Check-In: ${params.checkInText}`,
    `• Batas Check-Out: ${params.checkOutText}`,
  ];

  if (params.isNego && params.normalTotal !== params.total) {
    lines.push(`• Tarif Normal: ${formatRp(params.normalTotal)}`);
    lines.push(`• *Total Tagihan (Nego): ${formatRp(params.total)}*`);
  } else {
    lines.push(`• *Total Tagihan: ${formatRp(params.total)}*`);
  }

  if (params.notes) {
    lines.push(`• Catatan: ${params.notes}`);
  }

  lines.push(``);
  lines.push(`Jika memerlukan bantuan, hubungi Admin: ${adminContact}`);
  lines.push(`Terima kasih telah menginap di Kos ${params.kosName}.`);
  return lines.join('\n');
}

export function buildWhatsAppCheckOutMessage(params: {
  kosName: string;
  adminPhone?: string;
  guestName: string;
  roomNumber: string;
  checkOutText: string;
}): string {
  const adminContact = params.adminPhone || DEFAULT_ADMIN_PHONE;
  return [
    `*PEMBERITAHUAN CHECK-OUT - KOS ${params.kosName.toUpperCase()}*`,
    ``,
    `Halo *${params.guestName}*,`,
    `Waktu menginap Anda di *${params.roomNumber}* (batas waktu: ${params.checkOutText}) sudah selesai.`,
    ``,
    `Silakan melakukan konfirmasi check-out atau hubungi Admin jika ingin memperpanjang masa sewa di nomor: *${adminContact}*.`,
    ``,
    `Terima kasih telah menginap di Kos ${params.kosName}.`,
  ].join('\n');
}
