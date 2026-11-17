import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  MinusCircle,
  PlusCircle,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';
import { ProductImage } from '@/src/components/shared/ProductImage';
import { Badge } from '@/src/components/ui/badge';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent } from '@/src/components/ui/card';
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
import { useShop } from '@/src/contexts/ShopContext';
import { formatCurrency } from '@/src/lib/utils';
import { adjustProductStock } from '@/src/services/shopService';
import type { Product } from '@/src/types';

type AdjustAction = 'add' | 'adjust_down' | 'damaged' | 'expired';

export const InventoryPage: React.FC = () => {
  const { user, deviceId, deviceName, shop, products, categories, navigate, refreshLocalCache } =
    useShop();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'low' | 'out'>('all');
  const [adjustTarget, setAdjustTarget] = useState<Product | null>(null);
  const [actionType, setActionType] = useState<AdjustAction>('add');
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const activeProducts = useMemo(() => products.filter((p) => !p.archived), [products]);

  const stats = useMemo(() => {
    const totalUnits = activeProducts.reduce((s, p) => s + p.stock, 0);
    const totalCostValue = activeProducts.reduce(
      (s, p) => s + p.stock * p.purchasePrice,
      0
    );
    const lowStockCount = activeProducts.filter(
      (p) => p.stock > 0 && p.stock <= p.minStockThreshold
    ).length;
    const outOfStockCount = activeProducts.filter((p) => p.stock <= 0).length;
    return { totalUnits, totalCostValue, lowStockCount, outOfStockCount };
  }, [activeProducts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (statusFilter === 'low' && (p.stock <= 0 || p.stock > p.minStockThreshold)) {
        return false;
      }
      if (statusFilter === 'out' && p.stock > 0) return false;
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          p.barcodes.some((b) => b.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [activeProducts, search, statusFilter]);

  const openAdjustModal = (p: Product, defaultAction: AdjustAction) => {
    setAdjustTarget(p);
    setActionType(defaultAction);
    setQuantity('1');
    setReason('');
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !adjustTarget) return;

    const qtyNum = Number(quantity);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      toast.error('Quantity must be greater than zero.');
      return;
    }

    const delta = actionType === 'add' ? qtyNum : -qtyNum;
    const movType =
      actionType === 'damaged'
        ? 'damaged'
        : actionType === 'expired'
          ? 'expired'
          : 'adjustment';

    const defaultReason =
      actionType === 'add'
        ? 'Manual stock addition'
        : actionType === 'damaged'
          ? 'Damaged stock write-off'
          : actionType === 'expired'
            ? 'Expired stock write-off'
            : 'Stock count correction';

    setSubmitting(true);
    try {
      await adjustProductStock(
        user.uid,
        deviceId,
        deviceName,
        adjustTarget,
        movType,
        delta,
        reason.trim() || defaultReason
      );
      await refreshLocalCache();
      toast.success(`Updated stock for "${adjustTarget.name}"`);
      setAdjustTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Stock adjustment failed');
    } finally {
      setSubmitting(false);
    }
  };

  const currency = shop?.currency || 'NGN';
  const locale = shop?.locale || 'en-NG';

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              Total Units on Hand
            </p>
            <p className="mt-1 text-2xl font-bold font-mono">
              {stats.totalUnits.toLocaleString('en-NG')}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              Inventory Cost Value
            </p>
            <p className="mt-1 text-2xl font-bold font-mono">
              {formatCurrency(stats.totalCostValue, currency, locale)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
              Low-Stock Items
            </p>
            <p className="mt-1 text-2xl font-bold font-mono">{stats.lowStockCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
              Out-of-Stock Items
            </p>
            <p className="mt-1 text-2xl font-bold font-mono">{stats.outOfStockCount}</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search inventory by name or barcode..."
              className="pl-9"
            />
          </div>

          <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-zinc-800">
            {[
              { id: 'all' as const, label: 'All' },
              { id: 'low' as const, label: 'Low Stock' },
              { id: 'out' as const, label: 'Out of Stock' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-900 dark:text-zinc-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <Button variant="outline" onClick={() => navigate('stock-history')}>
          View Stock History
        </Button>
      </div>

      {/* Stock List */}
      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-2">
            <Boxes className="mx-auto h-10 w-10 text-slate-300 dark:text-zinc-700" />
            <p className="font-semibold">No matching inventory items</p>
            <p className="text-sm text-slate-500 dark:text-zinc-400">
              Adjust your search filter or add new products.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>Category</TableHead>
                <TableHead className="text-right">Available</TableHead>
                <TableHead className="text-right">Min Alert</TableHead>
                <TableHead className="text-right">Cost Value</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Adjustments</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <button
                      onClick={() => navigate('product-details', { productId: p.id })}
                      className="flex items-center gap-3 text-left hover:text-violet-600 cursor-pointer"
                    >
                      <ProductImage src={p.imageUrl} alt={p.name} className="h-9 w-9" />
                      <div>
                        <p className="font-medium">{p.name}</p>
                        <p className="text-xs font-mono text-slate-500 dark:text-zinc-400">
                          {p.primaryBarcode}
                        </p>
                      </div>
                    </button>
                  </TableCell>
                  <TableCell className="text-xs text-slate-500 dark:text-zinc-400">
                    {categoryMap.get(p.categoryId) || 'Uncategorized'}
                  </TableCell>
                  <TableCell className="text-right font-mono font-bold">
                    {p.stock} {p.unit}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs text-slate-500">
                    {p.minStockThreshold}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs">
                    {formatCurrency(p.stock * p.purchasePrice, currency, locale)}
                  </TableCell>
                  <TableCell>
                    {p.stock <= 0 ? (
                      <Badge variant="destructive">Out of Stock</Badge>
                    ) : p.stock <= p.minStockThreshold ? (
                      <Badge variant="warning">Low Stock</Badge>
                    ) : (
                      <Badge variant="success">Healthy</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openAdjustModal(p, 'add')}
                      >
                        <PlusCircle className="h-3.5 w-3.5 text-emerald-600" />
                        Add
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => openAdjustModal(p, 'damaged')}
                        title="Record adjustment, damaged, or expired stock"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        Adjust
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {/* Stock Adjustment Modal */}
      <Dialog open={!!adjustTarget} onOpenChange={(open) => !open && setAdjustTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Adjust Inventory — {adjustTarget?.name}</DialogTitle>
            <DialogDescription>
              Current balance: {adjustTarget?.stock} {adjustTarget?.unit}. Every adjustment writes a traceable movement log.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleAdjustSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Movement Type</Label>
              <Select
                value={actionType}
                onValueChange={(v) => setActionType(v as AdjustAction)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="add">Stock Addition (+)</SelectItem>
                  <SelectItem value="adjust_down">Stock Correction / Deduction (-)</SelectItem>
                  <SelectItem value="damaged">Record Damaged Stock (-)</SelectItem>
                  <SelectItem value="expired">Record Expired Stock (-)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="adj-qty">Quantity ({adjustTarget?.unit}) *</Label>
              <Input
                id="adj-qty"
                type="number"
                min="1"
                step="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="font-mono"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="adj-reason">Reason / Reference Note *</Label>
              <Input
                id="adj-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Broken seal on shelf, count reconciliation..."
                maxLength={240}
                required
              />
            </div>

            {actionType !== 'add' &&
              adjustTarget &&
              Number(quantity) > adjustTarget.stock && (
                <p className="flex items-center gap-1.5 text-xs text-rose-600 dark:text-rose-400">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Deduction exceeds current available stock ({adjustTarget.stock}).
                </p>
              )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAdjustTarget(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant={actionType === 'add' ? 'default' : 'destructive'}
                disabled={submitting}
              >
                {actionType === 'add' ? (
                  <PlusCircle className="h-4 w-4" />
                ) : (
                  <MinusCircle className="h-4 w-4" />
                )}
                {submitting ? 'Recording...' : 'Save Stock Movement'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
