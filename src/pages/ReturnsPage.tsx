import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/src/components/ui/badge';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/src/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/src/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/src/components/ui/tabs';
import { useShop } from '@/src/contexts/ShopContext';
import { formatCurrency, formatDateTime } from '@/src/lib/utils';
import { processReturnTransaction } from '@/src/services/shopService';
import type { PaymentMethod, ReturnCondition, Sale } from '@/src/types';

interface ReturnDraftMap {
  [saleItemId: string]: {
    quantity: number;
    condition: ReturnCondition;
    reason: string;
  };
}

export const ReturnsPage: React.FC = () => {
  const {
    user,
    deviceId,
    deviceName,
    shop,
    sales,
    saleItems,
    products,
    returns,
    returnItems,
    returnTargetSaleId,
    refreshLocalCache,
  } = useShop();

  const [receiptSearch, setReceiptSearch] = useState('');
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const [drafts, setDrafts] = useState<ReturnDraftMap>({});
  const [refundMethod, setRefundMethod] = useState<PaymentMethod>('cash');
  const [overallReason, setOverallReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const productsMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  useEffect(() => {
    if (returnTargetSaleId) {
      const target = sales.find((s) => s.id === returnTargetSaleId);
      if (target) {
        setSelectedSale(target);
        setReceiptSearch(target.receiptNumber);
      }
    }
  }, [returnTargetSaleId, sales]);

  const matchingSales = useMemo(() => {
    const q = receiptSearch.trim().toLowerCase();
    return sales
      .filter((s) => s.status !== 'fully_returned')
      .filter((s) => !q || s.receiptNumber.toLowerCase().includes(q))
      .slice(0, 8);
  }, [sales, receiptSearch]);

  const selectedSaleItems = useMemo(
    () =>
      selectedSale
        ? saleItems.filter((si) => si.saleId === selectedSale.id)
        : [],
    [selectedSale, saleItems]
  );

  const discountRatio =
    selectedSale && selectedSale.subtotal > 0
      ? selectedSale.totalAmount / selectedSale.subtotal
      : 1;

  const estimatedRefund = useMemo(() => {
    return selectedSaleItems.reduce((sum, si) => {
      const d = drafts[si.id];
      if (!d || d.quantity <= 0) return sum;
      return sum + si.unitSellingPrice * d.quantity * discountRatio;
    }, 0);
  }, [selectedSaleItems, drafts, discountRatio]);

  const handleSelectSale = (sale: Sale) => {
    setSelectedSale(sale);
    setDrafts({});
    setOverallReason('');
    setRefundMethod(sale.paymentMethod);
  };

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedSale) return;

    const lines = selectedSaleItems
      .map((si) => {
        const d = drafts[si.id];
        return {
          saleItem: si,
          quantity: d?.quantity || 0,
          condition: d?.condition || 'resalable',
          reason: d?.reason || overallReason || 'Customer return',
        };
      })
      .filter((l) => l.quantity > 0);

    if (lines.length === 0) {
      toast.error('Enter at least 1 quantity to return.');
      return;
    }

    setSubmitting(true);
    try {
      const { returnRecord } = await processReturnTransaction(
        user.uid,
        deviceId,
        deviceName,
        selectedSale,
        selectedSaleItems,
        lines,
        refundMethod,
        overallReason || 'Customer return',
        productsMap
      );
      await refreshLocalCache();
      setDrafts({});
      setOverallReason('');
      setSelectedSale(null);
      toast.success(
        `Processed return ${returnRecord.returnNumber} — Refund ${formatCurrency(
          returnRecord.refundAmount,
          shop?.currency,
          shop?.locale
        )}`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Return processing failed');
    } finally {
      setSubmitting(false);
    }
  };

  const currency = shop?.currency || 'NGN';
  const locale = shop?.locale || 'en-NG';

  return (
    <Tabs defaultValue="process" className="space-y-5">
      <TabsList>
        <TabsTrigger value="process">Process Customer Return</TabsTrigger>
        <TabsTrigger value="history">Return History ({returns.length})</TabsTrigger>
      </TabsList>

      <TabsContent value="process" className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Find Original Sale Receipt</CardTitle>
            <CardDescription>
              Every return must reference its original receipt to prevent over-returning units.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="relative max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={receiptSearch}
                onChange={(e) => setReceiptSearch(e.target.value)}
                placeholder="Search by receipt number (e.g. SF-261117-...)"
                className="pl-9 font-mono"
              />
            </div>

            {matchingSales.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-zinc-400">
                No eligible receipts found.
              </p>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {matchingSales.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelectSale(s)}
                    className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      selectedSale?.id === s.id
                        ? 'border-violet-600 bg-violet-50/60 dark:border-violet-500 dark:bg-violet-950/40'
                        : 'border-slate-200 hover:border-violet-300 dark:border-zinc-800'
                    }`}
                  >
                    <p className="font-mono text-sm font-semibold">{s.receiptNumber}</p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                      {formatDateTime(s.soldAt)}
                    </p>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="font-mono text-xs font-bold">
                        {formatCurrency(s.totalAmount, currency, locale)}
                      </span>
                      <Badge variant={s.status === 'partially_returned' ? 'warning' : 'success'}>
                        {s.status === 'partially_returned' ? 'Partial' : 'Eligible'}
                      </Badge>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {selectedSale && (
          <form onSubmit={(e) => void handleSubmitReturn(e)}>
            <Card>
              <CardHeader>
                <CardTitle>
                  Return Items from {selectedSale.receiptNumber}
                </CardTitle>
                <CardDescription>
                  Resalable items are restored to inventory; damaged or expired items are logged separately without inflating sellable stock.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Product</TableHead>
                      <TableHead className="text-right">Sold</TableHead>
                      <TableHead className="text-right">Prev. Returned</TableHead>
                      <TableHead className="text-right">Max Returnable</TableHead>
                      <TableHead className="w-28">Return Qty</TableHead>
                      <TableHead className="w-44">Condition</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {selectedSaleItems.map((si) => {
                      const remaining = Math.max(0, si.quantity - si.returnedQuantity);
                      const d = drafts[si.id] || {
                        quantity: 0,
                        condition: 'resalable' as ReturnCondition,
                        reason: '',
                      };
                      return (
                        <TableRow key={si.id}>
                          <TableCell>
                            <p className="font-medium">{si.productName}</p>
                            <p className="text-xs font-mono text-slate-500">
                              {formatCurrency(si.unitSellingPrice, currency, locale)} / unit
                            </p>
                          </TableCell>
                          <TableCell className="text-right font-mono">{si.quantity}</TableCell>
                          <TableCell className="text-right font-mono text-amber-600">
                            {si.returnedQuantity}
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold">
                            {remaining}
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              min="0"
                              max={remaining}
                              disabled={remaining === 0}
                              value={d.quantity}
                              onChange={(e) => {
                                const val = Math.min(
                                  remaining,
                                  Math.max(0, Number(e.target.value) || 0)
                                );
                                setDrafts((prev) => ({
                                  ...prev,
                                  [si.id]: { ...d, quantity: val },
                                }));
                              }}
                              className="h-8 font-mono"
                            />
                          </TableCell>
                          <TableCell>
                            <Select
                              value={d.condition}
                              disabled={remaining === 0}
                              onValueChange={(v) =>
                                setDrafts((prev) => ({
                                  ...prev,
                                  [si.id]: { ...d, condition: v as ReturnCondition },
                                }))
                              }
                            >
                              <SelectTrigger className="h-8">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="resalable">Resalable (Restock)</SelectItem>
                                <SelectItem value="damaged">Damaged (Write-off)</SelectItem>
                                <SelectItem value="expired">Expired (Write-off)</SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>

                <div className="grid gap-4 sm:grid-cols-2 pt-2 border-t border-slate-100 dark:border-zinc-800">
                  <div className="space-y-1.5">
                    <Label>Refund Payment Method</Label>
                    <Select
                      value={refundMethod}
                      onValueChange={(v) => setRefundMethod(v as PaymentMethod)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="cash">Cash Refund</SelectItem>
                        <SelectItem value="transfer">Bank Transfer</SelectItem>
                        <SelectItem value="pos">POS Reversal</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="ret-reason">Return Reason *</Label>
                    <Input
                      id="ret-reason"
                      value={overallReason}
                      onChange={(e) => setOverallReason(e.target.value)}
                      placeholder="e.g. Wrong item bought, damaged seal..."
                      required
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-slate-100 dark:border-zinc-800">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      Calculated Refund Amount
                    </p>
                    <p className="text-2xl font-bold font-mono text-rose-600 dark:text-rose-400">
                      {formatCurrency(estimatedRefund, currency, locale)}
                    </p>
                  </div>

                  <Button type="submit" variant="destructive" disabled={submitting}>
                    <RotateCcw className="h-4 w-4" />
                    {submitting ? 'Processing Return...' : 'Confirm Return & Refund'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </form>
        )}
      </TabsContent>

      <TabsContent value="history">
        <Card>
          <CardContent className="p-0">
            {returns.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500 dark:text-zinc-400">
                No returns have been processed yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Return No</TableHead>
                    <TableHead>Original Receipt</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Units</TableHead>
                    <TableHead>Condition Breakdown</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead className="text-right">Refund</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {returns.map((r) => {
                    const rItems = returnItems.filter((ri) => ri.returnId === r.id);
                    return (
                      <TableRow key={r.id}>
                        <TableCell className="font-mono font-semibold">
                          {r.returnNumber}
                        </TableCell>
                        <TableCell className="font-mono text-xs">{r.receiptNumber}</TableCell>
                        <TableCell className="text-xs whitespace-nowrap">
                          {formatDateTime(r.returnedAt)}
                        </TableCell>
                        <TableCell className="text-right font-mono">{r.itemCount}</TableCell>
                        <TableCell className="text-xs">
                          {rItems
                            .map((ri) => `${ri.productName} (${ri.quantity} ${ri.condition})`)
                            .join(', ')}
                        </TableCell>
                        <TableCell className="text-xs uppercase">{r.refundMethod}</TableCell>
                        <TableCell className="text-right font-mono font-semibold text-rose-600 dark:text-rose-400">
                          {formatCurrency(r.refundAmount, currency, locale)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  );
};
