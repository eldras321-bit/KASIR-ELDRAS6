import type { Transaction } from '../types';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportTransactionsToXls(transactions: Transaction[], kosName = 'ELDRAS6'): boolean {
  if (transactions.length === 0) return false;

  let tableRows = '';
  let grandTotal = 0;

  transactions.forEach((tx, index) => {
    grandTotal += tx.total;
    const statusHarga = tx.isNego ? 'Nego' : 'Normal';
    const normal = tx.normalTotal ?? tx.total;
    const statusKamar = tx.checkedOutDone ? 'Sudah Check-Out' : 'Aktif';

    tableRows += `
      <tr>
        <td style="border:1px solid #999; text-align:center;">${index + 1}</td>
        <td style="border:1px solid #999;">${escapeHtml(tx.checkInText || tx.date)}</td>
        <td style="border:1px solid #999;">${escapeHtml(tx.checkOutText || '-')}</td>
        <td style="border:1px solid #999;">${escapeHtml(tx.guestName)}</td>
        <td style="border:1px solid #999;">${escapeHtml(tx.guestPhone || '-')}</td>
        <td style="border:1px solid #999;">${escapeHtml(tx.roomNumber)}</td>
        <td style="border:1px solid #999;">${tx.roomType === 'AC' ? 'Kamar AC' : 'Kamar Non-AC'}</td>
        <td style="border:1px solid #999;">${escapeHtml(tx.occupancy)}</td>
        <td style="border:1px solid #999;">${escapeHtml(tx.durationText)}</td>
        <td style="border:1px solid #999;">${statusHarga}</td>
        <td style="border:1px solid #999;">${normal}</td>
        <td style="border:1px solid #999; font-weight:bold;">${tx.total}</td>
        <td style="border:1px solid #999;">${statusKamar}</td>
      </tr>
    `;
  });

  const excelHtml = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
    <head><meta charset="utf-8" /></head>
    <body>
      <h3>LAPORAN PENDAPATAN KOS ${escapeHtml(kosName.toUpperCase())}</h3>
      <p>Tanggal Unduh: ${new Date().toLocaleString('id-ID')}</p>
      <table style="border-collapse:collapse;">
        <thead>
          <tr style="background-color:#3730a3; color:#ffffff; font-weight:bold;">
            <th style="border:1px solid #999;">No</th>
            <th style="border:1px solid #999;">Waktu Check-In</th>
            <th style="border:1px solid #999;">Waktu Check-Out</th>
            <th style="border:1px solid #999;">Nama Penghuni</th>
            <th style="border:1px solid #999;">No HP / WA</th>
            <th style="border:1px solid #999;">Kamar</th>
            <th style="border:1px solid #999;">Tipe Kamar</th>
            <th style="border:1px solid #999;">Penghuni</th>
            <th style="border:1px solid #999;">Durasi</th>
            <th style="border:1px solid #999;">Status Tarif</th>
            <th style="border:1px solid #999;">Tarif Normal (Rp)</th>
            <th style="border:1px solid #999;">Total Akhir (Rp)</th>
            <th style="border:1px solid #999;">Status</th>
          </tr>
        </thead>
        <tbody>
          ${tableRows}
          <tr style="background-color:#e0e7ff; font-weight:bold;">
            <td colspan="11" style="border:1px solid #999; text-align:right;">TOTAL PENDAPATAN:</td>
            <td style="border:1px solid #999;">${grandTotal}</td>
            <td style="border:1px solid #999;"></td>
          </tr>
        </tbody>
      </table>
    </body>
    </html>
  `;

  const blob = new Blob([excelHtml], { type: 'application/vnd.ms-excel' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Laporan_${kosName.replace(/[^a-zA-Z0-9_-]/g, '_')}_${new Date().toISOString().split('T')[0]}.xls`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

export async function syncTransactionToGoogleSheet(
  sheetWebAppUrl: string,
  txData: Transaction
): Promise<boolean> {
  if (!sheetWebAppUrl || !sheetWebAppUrl.startsWith('https://')) return false;
  try {
    await fetch(sheetWebAppUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(txData),
    });
    return true;
  } catch (err) {
    console.error('Gagal mengirim ke Google Sheets:', err);
    return false;
  }
}
