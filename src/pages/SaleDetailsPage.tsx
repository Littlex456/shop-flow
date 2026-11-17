import React, { useMemo, useState } from 'react';
import { ArrowLeft, Download, Receipt, RotateCcw } from 'lucide-react';
import { ReceiptModal } from '@/src/components/shared/ReceiptModal';
import { Badge } from '@/src/components/ui/badge';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/src/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/src/components/ui/table';
import { useShop } from '@/src/contexts/ShopContext';
import { downloadReceiptPdf } from '@/src/lib/receipt';
import { formatCurrency, formatDateTime } from '@/src/lib/utils';

export const SaleDetailsPage: React.FC = () => {
  const { shop, sales, saleItems, returns, selectedSaleId, navigate } = useShop();
  const [receiptOpen, setReceiptOpen] = useState(false);

  const sale = useMemo(
    () => sales.find((s) => s.id === selectedSaleId) || sales[0] || null,
    [sales, selectedSaleId]
  );

  const items = useMemo(
    () => (sale ? saleItems.filter((si) => si.saleId === sale.id) : []),
    [sale, saleItems]
  );

  const saleReturns = useMemo(
    () => (sale ? returns.filter((r) => r.saleId === sale.id) : []),
    [sale, returns]
  );

  if (!sale) {
    return (
      <Card>
        <CardContent className="py-12 text-center space-y-3">
          <p className="font-semibold">No sale selected</p>
          <Button variant="outline" onClick={() => navigate('sales-history')}>
            <ArrowLeft className="h-4 w-4" />
            Back to Sales History
          </Button>
        </CardContent>
      </Card>
    );
  }

  const currency = shop?.currency || 'NGN';
  const locale = shop?.locale || 'en-NG';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('sales-history')}>
          <ArrowLeft className="h-4 w-4" />
          Back to Sales History
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setReceiptOpen(true)}>
            <Receipt className="h-4 w-4" />
            Preview Receipt
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => downloadReceiptPdf(sale, items, shop)}
          >
            <Download className="h-4 w-4" />
            Download PDF
          </Button>
          {sale.status !== 'fully_returned' && (
            <Button
              size="sm"
              onClick={() => navigate('returns', { returnSaleId: sale.id })}
            >
              <RotateCcw className="h-4 w-4" />
              Process Return
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="font-mono">{sale.receiptNumber}</CardTitle>
              <Badge
                variant={
                  sale.status === 'fully_returned'
                    ? 'destructive'
                    : sale.status === 'partially_returned'
                      ? 'warning'
                      : 'success'
                }
              >
                {sale.status.replace('_', ' ')}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Returned</TableHead>
                  <TableHead className="text-right">Sold Price</TableHead>
                  <TableHead className="text-right">Cost Price</TableHead>
                  <TableHead className="text-right">Line Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <button
                        onClick={() =>
                          navigate('product-details', { productId: item.productId })
                        }
                        className="font-medium hover:text-violet-600 text-left cursor-pointer"
                      >
                        {item.productName}
                      </button>
                      <p className="text-xs font-mono text-slate-500">{item.barcode}</p>
                    </TableCell>
                    <TableCell className="text-right font-mono">{item.quantity}</TableCell>
                    <TableCell className="text-right font-mono text-amber-600">
                      {item.returnedQuantity}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {formatCurrency(item.unitSellingPrice, currency, locale)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-slate-500">
                      {formatCurrency(item.unitPurchasePrice, currency, locale)}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold">
                      {formatCurrency(item.lineTotal, currency, locale)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Transaction Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-zinc-400">Date &amp; Time</span>
              <span>{formatDateTime(sale.soldAt)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-zinc-400">Terminal</span>
              <span>{sale.deviceName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-zinc-400">Payment Method</span>
              <span className="uppercase font-medium">{sale.paymentMethod}</span>
            </div>
            <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 flex justify-between">
              <span className="text-slate-500 dark:text-zinc-400">Subtotal</span>
              <span className="font-mono">{formatCurrency(sale.subtotal, currency, locale)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-zinc-400">Discount</span>
              <span className="font-mono">
                {formatCurrency(sale.discountAmount, currency, locale)}
              </span>
            </div>
            <div className="flex justify-between text-base font-bold">
              <span>Final Total</span>
              <span className="font-mono">{formatCurrency(sale.totalAmount, currency, locale)}</span>
            </div>
            <div className="flex justify-between text-xs text-slate-500 dark:text-zinc-400">
              <span>Amount Paid</span>
              <span className="font-mono">{formatCurrency(sale.amountPaid, currency, locale)}</span>
            </div>
            <div className="flex justify-between text-xs text-slate-500 dark:text-zinc-400">
              <span>Change Given</span>
              <span className="font-mono">
                {formatCurrency(sale.changeAmount, currency, locale)}
              </span>
            </div>
            <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 flex justify-between text-emerald-600 dark:text-emerald-400 font-medium">
              <span>Historical Gross Profit</span>
              <span className="font-mono">{formatCurrency(sale.grossProfit, currency, locale)}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {saleReturns.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Associated Returns ({saleReturns.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {saleReturns.map((ret) => (
              <div
                key={ret.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm dark:border-zinc-800"
              >
                <div>
                  <p className="font-mono font-semibold">{ret.returnNumber}</p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    {formatDateTime(ret.returnedAt)} · {ret.reason}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono font-semibold text-rose-600 dark:text-rose-400">
                    -{formatCurrency(ret.refundAmount, currency, locale)}
                  </p>
                  <p className="text-xs text-slate-500 uppercase">{ret.refundMethod}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <ReceiptModal
        open={receiptOpen}
        onOpenChange={setReceiptOpen}
        sale={sale}
        items={items}
        shop={shop}
      />
    </div>
  );
};
