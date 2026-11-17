import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  PackagePlus,
  ReceiptText,
  ScanBarcode,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '@/src/components/ui/badge';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/src/components/ui/card';
import { useShop } from '@/src/contexts/ShopContext';
import { formatCurrency, formatDateTime, isTodayIso } from '@/src/lib/utils';

type ChartWindow = 'weekly' | 'monthly';

export const DashboardPage: React.FC = () => {
  const { shop, products, sales, saleItems, returns, navigate } = useShop();
  const [chartWindow, setChartWindow] = useState<ChartWindow>('weekly');

  const currency = shop?.currency || 'NGN';
  const locale = shop?.locale || 'en-NG';

  const metrics = useMemo(() => {
    const activeProducts = products.filter((p) => !p.archived);
    const todaySalesList = sales.filter((s) => isTodayIso(s.soldAt));
    const todayReturnsList = returns.filter((r) => isTodayIso(r.returnedAt));

    const todayRevenueGross = todaySalesList.reduce((sum, s) => sum + s.totalAmount, 0);
    const todayRefunds = todayReturnsList.reduce((sum, r) => sum + r.refundAmount, 0);
    const todayTotalSales = Math.max(0, todayRevenueGross - todayRefunds);
    const todayTransactions = todaySalesList.length;
    const todayGrossProfit = todaySalesList.reduce((sum, s) => sum + s.grossProfit, 0);

    const totalInventoryQty = activeProducts.reduce((sum, p) => sum + p.stock, 0);
    const totalInventoryPurchaseValue = activeProducts.reduce(
      (sum, p) => sum + p.stock * p.purchasePrice,
      0
    );
    const totalEstimatedRetailProfit = activeProducts.reduce(
      (sum, p) => sum + p.stock * Math.max(0, p.sellingPrice - p.purchasePrice),
      0
    );

    const lowStockProducts = activeProducts.filter(
      (p) => p.stock > 0 && p.stock <= p.minStockThreshold
    );
    const outOfStockProducts = activeProducts.filter((p) => p.stock <= 0);

    return {
      todayTotalSales,
      todayTransactions,
      todayGrossProfit,
      totalInventoryQty,
      totalInventoryPurchaseValue,
      totalEstimatedRetailProfit,
      lowStockProducts,
      outOfStockProducts,
    };
  }, [products, sales, returns]);

  const chartData = useMemo(() => {
    const days = chartWindow === 'weekly' ? 7 : 30;
    const buckets: Array<{
      key: string;
      label: string;
      sales: number;
      profit: number;
    }> = [];

    const now = new Date();
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = new Intl.DateTimeFormat('en-NG', {
        month: 'short',
        day: 'numeric',
      }).format(d);
      buckets.push({ key, label, sales: 0, profit: 0 });
    }

    const bucketMap = new Map(buckets.map((b) => [b.key, b]));
    for (const sale of sales) {
      const key = sale.soldAt.slice(0, 10);
      const b = bucketMap.get(key);
      if (b) {
        b.sales += sale.totalAmount;
        b.profit += sale.grossProfit;
      }
    }
    for (const ret of returns) {
      const key = ret.returnedAt.slice(0, 10);
      const b = bucketMap.get(key);
      if (b) {
        b.sales = Math.max(0, b.sales - ret.refundAmount);
      }
    }
    return buckets;
  }, [sales, returns, chartWindow]);

  const bestSellingProducts = useMemo(() => {
    const agg = new Map<
      string,
      { productId: string; name: string; units: number; revenue: number }
    >();
    for (const item of saleItems) {
      const netUnits = Math.max(0, item.quantity - item.returnedQuantity);
      if (netUnits === 0) continue;
      const cur = agg.get(item.productId) || {
        productId: item.productId,
        name: item.productName,
        units: 0,
        revenue: 0,
      };
      cur.units += netUnits;
      cur.revenue += netUnits * item.unitSellingPrice;
      agg.set(item.productId, cur);
    }
    return Array.from(agg.values())
      .sort((a, b) => b.units - a.units)
      .slice(0, 5);
  }, [saleItems]);

  const recentSales = sales.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Quick Shortcuts Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">
            {shop?.shopName || 'ShopFlow'} Overview
          </h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            Live store performance calculated from your recorded inventory and transactions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => navigate('pos')}>
            <ScanBarcode className="h-4 w-4" />
            New Checkout
          </Button>
          <Button variant="outline" onClick={() => navigate('add-product')}>
            <PackagePlus className="h-4 w-4" />
            Add Product
          </Button>
          <Button variant="outline" onClick={() => navigate('purchases')}>
            <ShoppingBag className="h-4 w-4" />
            Restock
          </Button>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              Today&apos;s Sales
            </p>
            <p className="mt-1.5 text-2xl font-bold font-mono">
              {formatCurrency(metrics.todayTotalSales, currency, locale)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
              {metrics.todayTransactions} transaction(s) today
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              Today&apos;s Gross Profit
            </p>
            <p className="mt-1.5 text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
              {formatCurrency(metrics.todayGrossProfit, currency, locale)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
              Based on historical item costs
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              Inventory Quantity
            </p>
            <p className="mt-1.5 text-2xl font-bold font-mono">
              {metrics.totalInventoryQty.toLocaleString('en-NG')}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
              Across {products.filter((p) => !p.archived).length} active SKUs
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              Inventory Cost Value
            </p>
            <p className="mt-1.5 text-2xl font-bold font-mono">
              {formatCurrency(metrics.totalInventoryPurchaseValue, currency, locale)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
              Est. shelf margin:{' '}
              <span className="font-mono">
                {formatCurrency(metrics.totalEstimatedRetailProfit, currency, locale)}
              </span>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              Stock Alerts
            </p>
            <div className="mt-1.5 flex items-baseline gap-3">
              <span className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400">
                {metrics.lowStockProducts.length}
              </span>
              <span className="text-xs text-slate-500">low</span>
              <span className="text-2xl font-bold font-mono text-rose-600 dark:text-rose-400">
                {metrics.outOfStockProducts.length}
              </span>
              <span className="text-xs text-slate-500">out</span>
            </div>
            <button
              onClick={() => navigate('inventory')}
              className="mt-1 text-xs font-medium text-violet-600 hover:underline dark:text-violet-400 cursor-pointer"
            >
              Manage inventory
            </button>
          </CardContent>
        </Card>
      </div>

      {/* Sales Performance Chart & Best Sellers */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                Sales &amp; Gross Profit Performance
              </CardTitle>
              <CardDescription>
                {chartWindow === 'weekly' ? 'Last 7 days' : 'Last 30 days'} revenue vs profit
              </CardDescription>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-zinc-800">
              <button
                onClick={() => setChartWindow('weekly')}
                className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  chartWindow === 'weekly'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                Weekly
              </button>
              <button
                onClick={() => setChartWindow('monthly')}
                className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                  chartWindow === 'monthly'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                Monthly
              </button>
            </div>
          </CardHeader>
          <CardContent className="h-[290px] pt-2">
            {sales.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-sm text-slate-500 dark:text-zinc-400 space-y-2">
                <ReceiptText className="h-8 w-8 text-slate-300 dark:text-zinc-700" />
                <p>Complete your first POS checkout to view daily sales trends.</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    width={64}
                    tickFormatter={(v: number) =>
                      v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)
                    }
                  />
                  <Tooltip
                    formatter={(val) => formatCurrency(Number(val ?? 0), currency, locale)}
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid rgba(148,163,184,0.25)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="sales"
                    name="Sales"
                    fill="#7c3aed"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="profit"
                    name="Gross Profit"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Best-Selling Products */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle>Best-Selling Products</CardTitle>
              <button
                onClick={() => navigate('reports')}
                className="text-xs font-medium text-violet-600 hover:underline dark:text-violet-400 cursor-pointer"
              >
                Reports
              </button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {bestSellingProducts.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-zinc-400 py-8 text-center">
                No product sales recorded yet.
              </p>
            ) : (
              bestSellingProducts.map((item, idx) => (
                <button
                  key={item.productId}
                  onClick={() =>
                    navigate('product-details', { productId: item.productId })
                  }
                  className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-100 p-2.5 text-left hover:bg-slate-50 dark:border-zinc-800 dark:hover:bg-zinc-800/50 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">
                      {idx + 1}. {item.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 font-mono">
                      {item.units} units sold
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold shrink-0">
                    {formatCurrency(item.revenue, currency, locale)}
                  </span>
                </button>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Split: Recent Transactions & Low/Out-of-Stock Watchlist */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle>Recent Transactions</CardTitle>
            <button
              onClick={() => navigate('sales-history')}
              className="inline-flex items-center gap-1 text-xs font-medium text-violet-600 hover:underline dark:text-violet-400 cursor-pointer"
            >
              View all <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {recentSales.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-zinc-400 py-6 text-center">
                No transactions yet.
              </p>
            ) : (
              recentSales.map((s) => (
                <button
                  key={s.id}
                  onClick={() => navigate('sale-details', { saleId: s.id })}
                  className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-100 p-3 text-left hover:bg-slate-50 dark:border-zinc-800 dark:hover:bg-zinc-800/50 cursor-pointer"
                >
                  <div>
                    <p className="font-mono text-sm font-semibold">{s.receiptNumber}</p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      {formatDateTime(s.soldAt)} · {s.itemCount} item(s) ·{' '}
                      <span className="uppercase">{s.paymentMethod}</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono font-bold text-sm">
                      {formatCurrency(s.totalAmount, currency, locale)}
                    </p>
                    <Badge
                      variant={
                        s.offlinePending
                          ? 'warning'
                          : s.status === 'fully_returned'
                            ? 'destructive'
                            : 'success'
                      }
                    >
                      {s.offlinePending ? 'Pending Sync' : s.status.replace('_', ' ')}
                    </Badge>
                  </div>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Low &amp; Out-of-Stock Watchlist
            </CardTitle>
            <button
              onClick={() => navigate('inventory')}
              className="inline-flex items-center gap-1 text-xs font-medium text-violet-600 hover:underline dark:text-violet-400 cursor-pointer"
            >
              Restock <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {metrics.outOfStockProducts.length === 0 &&
            metrics.lowStockProducts.length === 0 ? (
              <div className="py-6 text-center space-y-2 text-sm text-slate-500 dark:text-zinc-400">
                <Boxes className="mx-auto h-7 w-7 text-emerald-500" />
                <p>All active products are above their minimum stock threshold.</p>
              </div>
            ) : (
              [...metrics.outOfStockProducts, ...metrics.lowStockProducts]
                .slice(0, 6)
                .map((p) => (
                  <button
                    key={p.id}
                    onClick={() => navigate('product-details', { productId: p.id })}
                    className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-100 p-3 text-left hover:bg-slate-50 dark:border-zinc-800 dark:hover:bg-zinc-800/50 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{p.name}</p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400 font-mono">
                        Threshold: {p.minStockThreshold} {p.unit}
                      </p>
                    </div>
                    <Badge variant={p.stock <= 0 ? 'destructive' : 'warning'}>
                      {p.stock <= 0 ? 'Out of Stock' : `${p.stock} ${p.unit}`}
                    </Badge>
                  </button>
                ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
