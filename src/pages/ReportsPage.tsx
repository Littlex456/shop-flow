import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/src/components/ui/badge';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/src/components/ui/dialog';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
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
import { exportToCsv, exportToExcel } from '@/src/lib/export';
import { formatCurrency, formatDateTime } from '@/src/lib/utils';
import { createExpense, deleteExpense } from '@/src/services/shopService';

type RangePreset = 'daily' | 'weekly' | 'monthly' | 'all' | 'custom';

export const ReportsPage: React.FC = () => {
  const {
    user,
    shop,
    products,
    sales,
    saleItems,
    purchases,
    returns,
    expenses,
    refreshLocalCache,
  } = useShop();

  const [preset, setPreset] = useState<RangePreset>('monthly');
  const [customFrom, setCustomFrom] = useState(() =>
    new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)
  );
  const [customTo, setCustomTo] = useState(() => new Date().toISOString().slice(0, 10));

  const [expenseOpen, setExpenseOpen] = useState(false);
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState('Utilities & Fuel');
  const [expAmount, setExpAmount] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expNotes, setExpNotes] = useState('');
  const [savingExpense, setSavingExpense] = useState(false);

  const dateBounds = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    if (preset === 'daily') return { from: todayStr, to: todayStr };
    if (preset === 'weekly') {
      const d = new Date(now);
      d.setDate(now.getDate() - 6);
      return { from: d.toISOString().slice(0, 10), to: todayStr };
    }
    if (preset === 'monthly') {
      const d = new Date(now);
      d.setDate(now.getDate() - 29);
      return { from: d.toISOString().slice(0, 10), to: todayStr };
    }
    if (preset === 'custom') return { from: customFrom, to: customTo };
    return { from: '', to: '' };
  }, [preset, customFrom, customTo]);

  const inRange = (iso: string) => {
    const day = iso.slice(0, 10);
    if (dateBounds.from && day < dateBounds.from) return false;
    if (dateBounds.to && day > dateBounds.to) return false;
    return true;
  };

  const filteredSales = useMemo(() => sales.filter((s) => inRange(s.soldAt)), [sales, dateBounds]);
  const filteredSaleItems = useMemo(
    () => saleItems.filter((si) => inRange(si.soldAt)),
    [saleItems, dateBounds]
  );
  const filteredPurchases = useMemo(
    () => purchases.filter((p) => inRange(p.purchasedAt)),
    [purchases, dateBounds]
  );
  const filteredReturns = useMemo(
    () => returns.filter((r) => inRange(r.returnedAt)),
    [returns, dateBounds]
  );
  const filteredExpenses = useMemo(
    () => expenses.filter((e) => inRange(e.incurredAt)),
    [expenses, dateBounds]
  );

  const summary = useMemo(() => {
    const grossRevenue = filteredSales.reduce((s, x) => s + x.totalAmount, 0);
    const totalRefunds = filteredReturns.reduce((s, x) => s + x.refundAmount, 0);
    const netRevenue = grossRevenue - totalRefunds;
    const totalCost = filteredSales.reduce((s, x) => s + x.totalCost, 0);
    const grossProfit = filteredSales.reduce((s, x) => s + x.grossProfit, 0) - totalRefunds;
    const totalExpenses = filteredExpenses.reduce((s, x) => s + x.amount, 0);
    // Net profit explicitly accounts for recorded operating expenses
    const netProfit = grossProfit - totalExpenses;
    const purchaseTotal = filteredPurchases
      .filter((p) => p.status !== 'cancelled')
      .reduce((s, p) => s + p.totalAmount, 0);

    return {
      grossRevenue,
      totalRefunds,
      netRevenue,
      totalCost,
      grossProfit,
      totalExpenses,
      netProfit,
      purchaseTotal,
    };
  }, [filteredSales, filteredReturns, filteredExpenses, filteredPurchases]);

  const productPerformance = useMemo(() => {
    const map = new Map<
      string,
      {
        productId: string;
        name: string;
        unitsSold: number;
        revenue: number;
        cost: number;
        profit: number;
      }
    >();
    for (const p of products.filter((x) => !x.archived)) {
      map.set(p.id, {
        productId: p.id,
        name: p.name,
        unitsSold: 0,
        revenue: 0,
        cost: 0,
        profit: 0,
      });
    }
    for (const si of filteredSaleItems) {
      const netQty = Math.max(0, si.quantity - si.returnedQuantity);
      const entry = map.get(si.productId) || {
        productId: si.productId,
        name: si.productName,
        unitsSold: 0,
        revenue: 0,
        cost: 0,
        profit: 0,
      };
      entry.unitsSold += netQty;
      entry.revenue += netQty * si.unitSellingPrice;
      entry.cost += netQty * si.unitPurchasePrice;
      entry.profit += netQty * (si.unitSellingPrice - si.unitPurchasePrice);
      map.set(si.productId, entry);
    }
    const all = Array.from(map.values());
    return {
      bestSelling: [...all].filter((x) => x.unitsSold > 0).sort((a, b) => b.unitsSold - a.unitsSold),
      slowMoving: [...all].sort((a, b) => a.unitsSold - b.unitsSold).slice(0, 10),
    };
  }, [products, filteredSaleItems]);

  const stockValuation = useMemo(() => {
    const active = products.filter((p) => !p.archived);
    return {
      rows: active.map((p) => ({
        id: p.id,
        name: p.name,
        stock: p.stock,
        unit: p.unit,
        costValue: p.stock * p.purchasePrice,
        retailValue: p.stock * p.sellingPrice,
      })),
      totalCostValue: active.reduce((s, p) => s + p.stock * p.purchasePrice, 0),
      totalRetailValue: active.reduce((s, p) => s + p.stock * p.sellingPrice, 0),
    };
  }, [products]);

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const amt = Number(expAmount);
    if (!expTitle.trim() || Number.isNaN(amt) || amt < 0) {
      toast.error('Enter a valid title and non-negative expense amount.');
      return;
    }
    setSavingExpense(true);
    try {
      await createExpense(user.uid, {
        title: expTitle,
        category: expCategory,
        amount: amt,
        notes: expNotes,
        incurredAt: new Date(`${expDate}T12:00:00`).toISOString(),
      });
      await refreshLocalCache();
      setExpTitle('');
      setExpAmount('');
      setExpNotes('');
      setExpenseOpen(false);
      toast.success('Operating expense recorded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save expense');
    } finally {
      setSavingExpense(false);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    if (!user) return;
    try {
      await deleteExpense(user.uid, id);
      await refreshLocalCache();
      toast.success('Expense deleted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleExportCsv = () => {
    exportToCsv(
      `shopflow-sales-${preset}`,
      filteredSales.map((s) => ({
        ReceiptNumber: s.receiptNumber,
        Date: s.soldAt,
        PaymentMethod: s.paymentMethod,
        Subtotal: s.subtotal,
        Discount: s.discountAmount,
        Total: s.totalAmount,
        CostOfGoods: s.totalCost,
        GrossProfit: s.grossProfit,
        Status: s.status,
        Terminal: s.deviceName,
      }))
    );
    toast.success('Sales CSV exported');
  };

  const handleExportExcel = () => {
    exportToExcel(`shopflow-business-report-${preset}.xlsx`, [
      {
        name: 'Summary',
        rows: [
          {
            Period: preset,
            GrossSales: summary.grossRevenue,
            Refunds: summary.totalRefunds,
            NetRevenue: summary.netRevenue,
            CostOfGoodsSold: summary.totalCost,
            GrossProfit: summary.grossProfit,
            OperatingExpenses: summary.totalExpenses,
            NetProfit: summary.netProfit,
            PurchasesTotal: summary.purchaseTotal,
          },
        ],
      },
      {
        name: 'Sales',
        rows: filteredSales.map((s) => ({
          Receipt: s.receiptNumber,
          Date: s.soldAt,
          Method: s.paymentMethod,
          Total: s.totalAmount,
          GrossProfit: s.grossProfit,
          Status: s.status,
        })),
      },
      {
        name: 'Product Sales',
        rows: productPerformance.bestSelling.map((p) => ({
          Product: p.name,
          UnitsSold: p.unitsSold,
          Revenue: p.revenue,
          Cost: p.cost,
          Profit: p.profit,
        })),
      },
      {
        name: 'Stock Valuation',
        rows: stockValuation.rows.map((r) => ({
          Product: r.name,
          Stock: r.stock,
          Unit: r.unit,
          CostValue: r.costValue,
          RetailValue: r.retailValue,
        })),
      },
      {
        name: 'Expenses',
        rows: filteredExpenses.map((e) => ({
          Title: e.title,
          Category: e.category,
          Amount: e.amount,
          Date: e.incurredAt,
        })),
      },
    ]);
    toast.success('Excel workbook exported');
  };

  const currency = shop?.currency || 'NGN';
  const locale = shop?.locale || 'en-NG';

  return (
    <div className="space-y-6">
      {/* Range Filters & Export Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-zinc-800">
            {[
              { id: 'daily' as const, label: 'Today' },
              { id: 'weekly' as const, label: '7 Days' },
              { id: 'monthly' as const, label: '30 Days' },
              { id: 'all' as const, label: 'All Time' },
              { id: 'custom' as const, label: 'Custom' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setPreset(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  preset === tab.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="w-38 h-9"
              />
              <span className="text-xs text-slate-400">to</span>
              <Input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="w-38 h-9"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
          <Button size="sm" onClick={handleExportExcel}>
            <FileSpreadsheet className="h-4 w-4" />
            Export Excel (.xlsx)
          </Button>
        </div>
      </div>

      {/* Profit & Expense KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500 dark:text-zinc-400">Net Sales Revenue</p>
            <p className="mt-1 text-2xl font-bold font-mono">
              {formatCurrency(summary.netRevenue, currency, locale)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {filteredSales.length} sales · Refunds:{' '}
              {formatCurrency(summary.totalRefunds, currency, locale)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500 dark:text-zinc-400">Gross Profit</p>
            <p className="mt-1 text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
              {formatCurrency(summary.grossProfit, currency, locale)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              COGS: {formatCurrency(summary.totalCost, currency, locale)}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500 dark:text-zinc-400">Operating Expenses</p>
            <p className="mt-1 text-2xl font-bold font-mono text-amber-600 dark:text-amber-400">
              {formatCurrency(summary.totalExpenses, currency, locale)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {filteredExpenses.length} expense record(s)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Net Profit (After Expenses)
            </p>
            <p
              className={`mt-1 text-2xl font-bold font-mono ${
                summary.netProfit >= 0
                  ? 'text-violet-700 dark:text-violet-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatCurrency(summary.netProfit, currency, locale)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Gross Profit minus Expenses
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Detailed Report Tabs */}
      <Tabs defaultValue="products">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="products">Sales by Product</TabsTrigger>
          <TabsTrigger value="valuation">Stock Valuation</TabsTrigger>
          <TabsTrigger value="purchases">Purchases ({filteredPurchases.length})</TabsTrigger>
          <TabsTrigger value="returns">Returns ({filteredReturns.length})</TabsTrigger>
          <TabsTrigger value="expenses">Expenses ({filteredExpenses.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="products" className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Best-Selling Products</CardTitle>
              <CardDescription>Ranked by units sold in selected period</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead className="text-right">Units</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                    <TableHead className="text-right">Profit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {productPerformance.bestSelling.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-slate-500 py-6">
                        No product sales in selected range.
                      </TableCell>
                    </TableRow>
                  ) : (
                    productPerformance.bestSelling.map((r) => (
                      <TableRow key={r.productId}>
                        <TableCell className="font-medium">{r.name}</TableCell>
                        <TableCell className="text-right font-mono">{r.unitsSold}</TableCell>
                        <TableCell className="text-right font-mono">
                          {formatCurrency(r.revenue, currency, locale)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(r.profit, currency, locale)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Slow-Moving Products</CardTitle>
              <CardDescription>Lowest unit turnover in selected period</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead className="text-right">Units Sold</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {productPerformance.slowMoving.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center text-slate-500 py-6">
                        No active products in catalog.
                      </TableCell>
                    </TableRow>
                  ) : (
                    productPerformance.slowMoving.map((r) => (
                      <TableRow key={r.productId}>
                        <TableCell className="font-medium">{r.name}</TableCell>
                        <TableCell className="text-right font-mono">{r.unitsSold}</TableCell>
                        <TableCell className="text-right font-mono">
                          {formatCurrency(r.revenue, currency, locale)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="valuation">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Current Stock Valuation</CardTitle>
                <CardDescription>
                  Total Cost:{' '}
                  <span className="font-mono font-semibold">
                    {formatCurrency(stockValuation.totalCostValue, currency, locale)}
                  </span>{' '}
                  · Retail Value:{' '}
                  <span className="font-mono font-semibold">
                    {formatCurrency(stockValuation.totalRetailValue, currency, locale)}
                  </span>
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead className="text-right">Stock</TableHead>
                    <TableHead className="text-right">Cost Value</TableHead>
                    <TableHead className="text-right">Retail Value</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stockValuation.rows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.name}</TableCell>
                      <TableCell className="text-right font-mono">
                        {r.stock} {r.unit}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {formatCurrency(r.costValue, currency, locale)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold">
                        {formatCurrency(r.retailValue, currency, locale)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="purchases">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>PO Number</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPurchases.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-slate-500 py-6">
                        No purchases in selected period.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredPurchases.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell className="font-mono font-semibold">{p.purchaseNumber}</TableCell>
                        <TableCell>{p.supplierName}</TableCell>
                        <TableCell className="text-xs">{formatDateTime(p.purchasedAt)}</TableCell>
                        <TableCell>
                          <Badge variant={p.status === 'received' ? 'success' : 'warning'}>
                            {p.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {formatCurrency(p.totalAmount, currency, locale)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="returns">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Return No</TableHead>
                    <TableHead>Receipt</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead className="text-right">Refund</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredReturns.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-slate-500 py-6">
                        No returns in selected period.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredReturns.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-mono font-semibold">{r.returnNumber}</TableCell>
                        <TableCell className="font-mono text-xs">{r.receiptNumber}</TableCell>
                        <TableCell className="text-xs">{formatDateTime(r.returnedAt)}</TableCell>
                        <TableCell className="text-xs">{r.reason}</TableCell>
                        <TableCell className="text-right font-mono text-rose-600">
                          {formatCurrency(r.refundAmount, currency, locale)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="expenses" className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-sm text-slate-500 dark:text-zinc-400">
              Record generator fuel, rent, staff wages, transport, and shop expenses for accurate net profit.
            </p>
            <Button size="sm" onClick={() => setExpenseOpen(true)}>
              <Plus className="h-4 w-4" />
              Add Expense
            </Button>
          </div>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Expense</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="w-14" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredExpenses.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-slate-500 py-6">
                        No operating expenses recorded in selected period.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredExpenses.map((exp) => (
                      <TableRow key={exp.id}>
                        <TableCell>
                          <p className="font-medium">{exp.title}</p>
                          {exp.notes && (
                            <p className="text-xs text-slate-500 dark:text-zinc-400">{exp.notes}</p>
                          )}
                        </TableCell>
                        <TableCell className="text-xs">{exp.category}</TableCell>
                        <TableCell className="text-xs">{formatDateTime(exp.incurredAt)}</TableCell>
                        <TableCell className="text-right font-mono font-semibold">
                          {formatCurrency(exp.amount, currency, locale)}
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-rose-600"
                            onClick={() => void handleDeleteExpense(exp.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Add Operating Expense Modal */}
      <Dialog open={expenseOpen} onOpenChange={setExpenseOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Record Operating Expense</DialogTitle>
            <DialogDescription>
              Expenses are deducted from gross profit to calculate Net Profit.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleAddExpense(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Expense Title *</Label>
              <Input
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="e.g. Generator Petrol / Shop Rent"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Input
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value)}
                  placeholder="Utilities"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Amount ({currency}) *</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  className="font-mono"
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Date</Label>
              <Input
                type="date"
                value={expDate}
                onChange={(e) => setExpDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Input
                value={expNotes}
                onChange={(e) => setExpNotes(e.target.value)}
                placeholder="Optional reference..."
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setExpenseOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingExpense}>
                {savingExpense ? 'Saving...' : 'Save Expense'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
