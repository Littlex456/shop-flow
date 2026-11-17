import { jsPDF } from 'jspdf';
import { formatDateTime } from '@/src/lib/utils';
import type { Sale, SaleItem, ShopSettings } from '@/src/types';

function formatPdfMoney(amount: number, currency = 'NGN'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${currency} ${safe.toLocaleString('en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function buildReceiptPdf(
  sale: Sale,
  items: SaleItem[],
  shop: ShopSettings | null
): jsPDF {
  const pageHeight = Math.max(180, 125 + items.length * 14);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [80, pageHeight],
  });

  const shopName = shop?.shopName || 'ShopFlow Provision Store';
  const currency = shop?.currency || 'NGN';
  let y = 10;

  // Optional embedded shop logo (JPEG/PNG data URL)
  if (shop?.shopLogo && shop.shopLogo.startsWith('data:image/')) {
    try {
      const format = shop.shopLogo.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(shop.shopLogo, format, 32, y, 16, 16);
      y += 19;
    } catch {
      // Fallback cleanly if image format isn't supported
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(shopName, 40, y, { align: 'center', maxWidth: 70 });
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  if (shop?.address) {
    const lines = doc.splitTextToSize(shop.address, 68) as string[];
    doc.text(lines, 40, y, { align: 'center' });
    y += lines.length * 3.5;
  }
  const contactParts = [shop?.phone, shop?.email].filter(Boolean).join(' | ');
  if (contactParts) {
    doc.text(contactParts, 40, y, { align: 'center', maxWidth: 70 });
    y += 4;
  }
  if (shop?.businessInfo) {
    doc.text(shop.businessInfo, 40, y, { align: 'center', maxWidth: 70 });
    y += 4;
  }

  y += 1;
  doc.setDrawColor(180);
  doc.line(5, y, 75, y);
  y += 4.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(`Receipt: ${sale.receiptNumber}`, 5, y);
  y += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(`Date: ${formatDateTime(sale.soldAt)}`, 5, y);
  y += 3.8;
  doc.text(`Terminal: ${sale.deviceName}`, 5, y);
  y += 3.5;

  doc.line(5, y, 75, y);
  y += 4.5;

  // Table header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('ITEM', 5, y);
  doc.text('QTY', 44, y, { align: 'right' });
  doc.text('TOTAL', 75, y, { align: 'right' });
  y += 3;
  doc.line(5, y, 75, y);
  y += 4;

  doc.setFont('helvetica', 'normal');
  for (const item of items) {
    const nameLines = doc.splitTextToSize(item.productName, 42) as string[];
    doc.text(nameLines, 5, y);
    doc.text(String(item.quantity), 44, y, { align: 'right' });
    doc.text(formatPdfMoney(item.lineTotal, currency), 75, y, { align: 'right' });
    y += Math.max(nameLines.length * 3.5, 4);
    doc.setFontSize(6.8);
    doc.setTextColor(110);
    doc.text(`@ ${formatPdfMoney(item.unitSellingPrice, currency)}`, 6, y);
    doc.setTextColor(0);
    doc.setFontSize(7.5);
    y += 4;
  }

  doc.line(5, y, 75, y);
  y += 4.5;

  doc.text('Subtotal:', 5, y);
  doc.text(formatPdfMoney(sale.subtotal, currency), 75, y, { align: 'right' });
  y += 4;

  if (sale.discountAmount > 0) {
    doc.text('Discount:', 5, y);
    doc.text(`-${formatPdfMoney(sale.discountAmount, currency)}`, 75, y, { align: 'right' });
    y += 4;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('TOTAL:', 5, y);
  doc.text(formatPdfMoney(sale.totalAmount, currency), 75, y, { align: 'right' });
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  const methodLabel =
    sale.paymentMethod === 'cash'
      ? 'Cash'
      : sale.paymentMethod === 'transfer'
        ? 'Bank Transfer'
        : 'POS Terminal';
  doc.text(`Payment Method: ${methodLabel}`, 5, y);
  y += 4;
  doc.text('Amount Paid:', 5, y);
  doc.text(formatPdfMoney(sale.amountPaid, currency), 75, y, { align: 'right' });
  y += 4;
  if (sale.changeAmount > 0) {
    doc.text('Change:', 5, y);
    doc.text(formatPdfMoney(sale.changeAmount, currency), 75, y, { align: 'right' });
    y += 4;
  }

  y += 2;
  doc.line(5, y, 75, y);
  y += 5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  const footer = shop?.receiptFooter || 'Thank you for shopping with us!';
  doc.text(footer, 40, y, { align: 'center', maxWidth: 68 });
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(120);
  doc.text('Powered by ShopFlow Retail', 40, y, { align: 'center' });

  return doc;
}

export function downloadReceiptPdf(
  sale: Sale,
  items: SaleItem[],
  shop: ShopSettings | null
): void {
  const pdf = buildReceiptPdf(sale, items, shop);
  pdf.save(`${sale.receiptNumber}.pdf`);
}

export async function shareReceipt(
  sale: Sale,
  items: SaleItem[],
  shop: ShopSettings | null
): Promise<boolean> {
  const pdf = buildReceiptPdf(sale, items, shop);
  const blob = pdf.output('blob');
  const file = new File([blob], `${sale.receiptNumber}.pdf`, { type: 'application/pdf' });

  if (navigator.share) {
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `Receipt ${sale.receiptNumber}`,
          text: `${shop?.shopName || 'ShopFlow'} Receipt ${sale.receiptNumber}`,
          files: [file],
        });
        return true;
      }
      await navigator.share({
        title: `Receipt ${sale.receiptNumber}`,
        text: `${shop?.shopName || 'ShopFlow'} Receipt ${sale.receiptNumber} — Total: ${sale.totalAmount.toLocaleString()}`,
      });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
