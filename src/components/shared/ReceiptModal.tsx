import React from 'react';
import { Download, Receipt, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/src/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { downloadReceiptPdf, shareReceipt } from '@/src/lib/receipt';
import { formatCurrency, formatDateTime } from '@/src/lib/utils';
import type { Sale, SaleItem, ShopSettings } from '@/src/types';

interface ReceiptModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sale: Sale | null;
  items: SaleItem[];
  shop: ShopSettings | null;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  open,
  onOpenChange,
  sale,
  items,
  shop,
}) => {
  if (!sale) return null;

  const currency = shop?.currency || 'NGN';
  const locale = shop?.locale || 'en-NG';
  const paymentLabel =
    sale.paymentMethod === 'cash'
      ? 'Cash'
      : sale.paymentMethod === 'transfer'
        ? 'Bank Transfer'
        : 'POS Terminal';

  const handleDownload = () => {
    downloadReceiptPdf(sale, items, shop);
    toast.success(`Receipt ${sale.receiptNumber}.pdf downloaded`);
  };

  const handleShare = async () => {
    const shared = await shareReceipt(sale, items, shop);
    if (!shared) {
      downloadReceiptPdf(sale, items, shop);
      toast.info('Sharing is unavailable on this browser — downloaded PDF instead.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-violet-600 dark:text-violet-400" />
            Digital Receipt
          </DialogTitle>
          <DialogDescription>
            Transaction {sale.receiptNumber}
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-slate-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100">
          <div className="text-center border-b border-dashed border-slate-300 dark:border-zinc-700 pb-4">
            {shop?.shopLogo && (
              <img
                src={shop.shopLogo}
                alt={shop.shopName}
                referrerPolicy="no-referrer"
                className="mx-auto mb-2 h-12 w-12 rounded-lg object-cover border border-slate-200 dark:border-zinc-800"
              />
            )}
            <p className="text-base font-bold">{shop?.shopName || 'ShopFlow Provision Store'}</p>
            {shop?.address && (
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">{shop.address}</p>
            )}
            {(shop?.phone || shop?.email) && (
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                {[shop.phone, shop.email].filter(Boolean).join(' · ')}
              </p>
            )}
            {shop?.businessInfo && (
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">{shop.businessInfo}</p>
            )}
          </div>

          <div className="py-3 text-xs space-y-1 border-b border-dashed border-slate-300 dark:border-zinc-700">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-zinc-400">Receipt No</span>
              <span className="font-mono font-medium">{sale.receiptNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-zinc-400">Date</span>
              <span>{formatDateTime(sale.soldAt)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-zinc-400">Terminal</span>
              <span>{sale.deviceName}</span>
            </div>
          </div>

          <div className="py-3 space-y-2.5 border-b border-dashed border-slate-300 dark:border-zinc-700">
            {items.map((item) => (
              <div key={item.id} className="flex items-start justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium leading-tight truncate">{item.productName}</p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 font-mono mt-0.5">
                    {item.quantity} × {formatCurrency(item.unitSellingPrice, currency, locale)}
                  </p>
                </div>
                <p className="font-mono font-semibold shrink-0">
                  {formatCurrency(item.lineTotal, currency, locale)}
                </p>
              </div>
            ))}
          </div>

          <div className="pt-3 space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-600 dark:text-zinc-400">
              <span>Subtotal</span>
              <span className="font-mono">{formatCurrency(sale.subtotal, currency, locale)}</span>
            </div>
            {sale.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                <span>Discount</span>
                <span className="font-mono">
                  -{formatCurrency(sale.discountAmount, currency, locale)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold pt-1 border-t border-slate-200 dark:border-zinc-800">
              <span>Total</span>
              <span className="font-mono">{formatCurrency(sale.totalAmount, currency, locale)}</span>
            </div>
            <div className="flex justify-between text-xs text-slate-500 dark:text-zinc-400 pt-1">
              <span>Payment ({paymentLabel})</span>
              <span className="font-mono">{formatCurrency(sale.amountPaid, currency, locale)}</span>
            </div>
            {sale.changeAmount > 0 && (
              <div className="flex justify-between text-xs text-slate-500 dark:text-zinc-400">
                <span>Change</span>
                <span className="font-mono">{formatCurrency(sale.changeAmount, currency, locale)}</span>
              </div>
            )}
          </div>

          <p className="mt-4 pt-3 border-t border-dashed border-slate-300 dark:border-zinc-700 text-center text-xs text-slate-500 dark:text-zinc-400">
            {shop?.receiptFooter || 'Thank you for shopping with us!'}
          </p>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={() => void handleShare()}>
            <Share2 className="h-4 w-4" />
            Share
          </Button>
          <Button onClick={handleDownload}>
            <Download className="h-4 w-4" />
            Download PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
