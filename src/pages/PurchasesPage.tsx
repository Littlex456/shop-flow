import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { BarcodeScanner } from '@/src/components/shared/BarcodeScanner';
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
import {
  confirmPurchaseReceived,
  createPurchaseOrder,
  createSupplier,
  updatePurchasePayment,
} from '@/src/services/shopService';
import type { Product, Purchase, PurchasePaymentStatus } from '@/src/types';

interface DraftPurchaseLine {
  product: Product;
  quantity: number;
  unitCost: number;
}

export const PurchasesPage: React.FC = () => {
  const {
    user,
    deviceId,
    deviceName,
    shop,
    suppliers,
    products,
    purchases,
    purchaseItems,
    refreshLocalCache,
  } = useShop();

  const activeSuppliers = useMemo(
    () => suppliers.filter((s) => !s.archived),
    [suppliers]
  );
  const activeProducts = useMemo(
    () => products.filter((p) => !p.archived),
    [products]
  );
  const productsMap = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const [supplierId, setSupplierId] = useState(activeSuppliers[0]?.id || '');
  const [quickSupplierOpen, setQuickSupplierOpen] = useState(false);
  const [quickSupName, setQuickSupName] = useState('');
  const [quickSupPhone, setQuickSupPhone] = useState('');

  const [productSearch, setProductSearch] = useState('');
  const [lines, setLines] = useState<DraftPurchaseLine[]>([]);
  const [paymentStatus, setPaymentStatus] = useState<PurchasePaymentStatus>('paid');
  const [amountPaid, setAmountPaid] = useState('');
  const [confirmReceivedNow, setConfirmReceivedNow] = useState(true);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [viewPurchase, setViewPurchase] = useState<Purchase | null>(null);

  const totalPurchaseAmount = useMemo(
    () => lines.reduce((sum, l) => sum + l.quantity * l.unitCost, 0),
    [lines]
  );

  const addProductToOrder = (product: Product) => {
    setLines((prev) => {
      const existing = prev.find((l) => l.product.id === product.id);
      if (existing) {
        return prev.map((l) =>
          l.product.id === product.id ? { ...l, quantity: l.quantity + 1 } : l
        );
      }
      return [
        ...prev,
        { product, quantity: 1, unitCost: product.purchasePrice },
      ];
    });
  };

  const handleBarcodeScan = (code: string) => {
    const match = activeProducts.find((p) =>
      p.barcodes.some((b) => b.toLowerCase() === code.toLowerCase())
    );
    if (!match) {
      toast.error(`No product found for barcode "${code}". Register it first.`);
      return;
    }
    addProductToOrder(match);
    toast.success(`Added ${match.name}`);
  };

  const matchingProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return activeProducts.slice(0, 6);
    return activeProducts
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.barcodes.some((b) => b.toLowerCase().includes(q))
      )
      .slice(0, 8);
  }, [activeProducts, productSearch]);

  const handleQuickCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !quickSupName.trim()) return;
    try {
      const sup = await createSupplier(user.uid, {
        name: quickSupName,
        phone: quickSupPhone,
      });
      await refreshLocalCache();
      setSupplierId(sup.id);
      setQuickSupName('');
      setQuickSupPhone('');
      setQuickSupplierOpen(false);
      toast.success(`Supplier "${sup.name}" added`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create supplier');
    }
  };

  const handleCreatePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const selectedSup = activeSuppliers.find((s) => s.id === supplierId);
    if (!selectedSup) {
      toast.error('Select or add a supplier first.');
      return;
    }
    if (lines.length === 0) {
      toast.error('Add at least one product to the purchase.');
      return;
    }

    const paid =
      paymentStatus === 'paid'
        ? totalPurchaseAmount
        : paymentStatus === 'unpaid'
          ? 0
          : Math.min(totalPurchaseAmount, Math.max(0, Number(amountPaid) || 0));

    setSubmitting(true);
    try {
      const { purchase } = await createPurchaseOrder(user.uid, deviceId, deviceName, {
        supplier: selectedSup,
        items: lines,
        paymentStatus,
        amountPaid: paid,
        confirmReceivedNow,
        notes,
      });
      await refreshLocalCache();
      setLines([]);
      setNotes('');
      setAmountPaid('');
      toast.success(
        confirmReceivedNow
          ? `Purchase ${purchase.purchaseNumber} received — inventory updated.`
          : `Purchase ${purchase.purchaseNumber} saved as pending (stock unchanged until received).`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save purchase');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReceivePending = async (purchase: Purchase) => {
    if (!user) return;
    const items = purchaseItems.filter((pi) => pi.purchaseId === purchase.id);
    try {
      await confirmPurchaseReceived(
        user.uid,
        deviceId,
        deviceName,
        purchase,
        items,
        productsMap
      );
      await refreshLocalCache();
      toast.success(`Stock confirmed received for ${purchase.purchaseNumber}`);
      if (viewPurchase?.id === purchase.id) {
        setViewPurchase({ ...purchase, status: 'received' });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to confirm receipt');
    }
  };

  const handleMarkPaid = async (purchase: Purchase) => {
    if (!user) return;
    try {
      await updatePurchasePayment(user.uid, purchase, 'paid', purchase.totalAmount);
      await refreshLocalCache();
      toast.success(`Marked ${purchase.purchaseNumber} as Paid`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update payment');
    }
  };

  const currency = shop?.currency || 'NGN';
  const locale = shop?.locale || 'en-NG';
  const viewItems = viewPurchase
    ? purchaseItems.filter((pi) => pi.purchaseId === viewPurchase.id)
    : [];

  return (
    <Tabs defaultValue="new" className="space-y-5">
      <TabsList>
        <TabsTrigger value="new">New Stock Purchase</TabsTrigger>
        <TabsTrigger value="history">Purchase History ({purchases.length})</TabsTrigger>
      </TabsList>

      <TabsContent value="new" className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Left: Scan & Product Picker */}
          <div className="lg:col-span-2 space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Scan or Search Products to Restock</CardTitle>
                <CardDescription>
                  Only confirmed received purchases increase available inventory.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <BarcodeScanner
                  onScan={handleBarcodeScan}
                  continuous={false}
                  soundEnabled={shop?.scannerBeep ?? true}
                  placeholder="Scan barcode to add to purchase order..."
                  submitLabel="Add"
                  compact
                />

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search catalog by name..."
                    className="pl-9"
                  />
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  {matchingProducts.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => addProductToOrder(p)}
                      className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-left hover:border-violet-400 hover:bg-violet-50/40 dark:border-zinc-800 dark:hover:bg-violet-950/30 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{p.name}</p>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 font-mono">
                          Stock: {p.stock} · Cost: {formatCurrency(p.purchasePrice, currency, locale)}
                        </p>
                      </div>
                      <Plus className="h-4 w-4 text-violet-600 shrink-0 ml-2" />
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Purchase Line Items ({lines.length})</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {lines.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500 dark:text-zinc-400">
                    Scan or select products above to build this purchase order.
                  </p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Product</TableHead>
                        <TableHead className="w-28">Qty</TableHead>
                        <TableHead className="w-36">Unit Cost</TableHead>
                        <TableHead className="text-right">Line Total</TableHead>
                        <TableHead className="w-12" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {lines.map((line) => (
                        <TableRow key={line.product.id}>
                          <TableCell className="font-medium">{line.product.name}</TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              min="1"
                              value={line.quantity}
                              onChange={(e) => {
                                const q = Math.max(1, Number(e.target.value) || 1);
                                setLines((prev) =>
                                  prev.map((l) =>
                                    l.product.id === line.product.id ? { ...l, quantity: q } : l
                                  )
                                );
                              }}
                              className="h-8 font-mono"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              value={line.unitCost}
                              onChange={(e) => {
                                const c = Math.max(0, Number(e.target.value) || 0);
                                setLines((prev) =>
                                  prev.map((l) =>
                                    l.product.id === line.product.id ? { ...l, unitCost: c } : l
                                  )
                                );
                              }}
                              className="h-8 font-mono"
                            />
                          </TableCell>
                          <TableCell className="text-right font-mono font-semibold">
                            {formatCurrency(line.quantity * line.unitCost, currency, locale)}
                          </TableCell>
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-rose-600"
                              onClick={() =>
                                setLines((prev) =>
                                  prev.filter((l) => l.product.id !== line.product.id)
                                )
                              }
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right: Supplier & Payment */}
          <form onSubmit={(e) => void handleCreatePurchase(e)}>
            <Card>
              <CardHeader>
                <CardTitle>Order Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label>Supplier *</Label>
                    <button
                      type="button"
                      onClick={() => setQuickSupplierOpen(true)}
                      className="text-xs font-medium text-violet-600 hover:underline dark:text-violet-400 cursor-pointer"
                    >
                      + New Supplier
                    </button>
                  </div>
                  <Select value={supplierId} onValueChange={setSupplierId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose supplier" />
                    </SelectTrigger>
                    <SelectContent>
                      {activeSuppliers.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Payment Status</Label>
                  <Select
                    value={paymentStatus}
                    onValueChange={(v) => setPaymentStatus(v as PurchasePaymentStatus)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="paid">Paid in Full</SelectItem>
                      <SelectItem value="partial">Partial Payment</SelectItem>
                      <SelectItem value="unpaid">Unpaid (Credit)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {paymentStatus === 'partial' && (
                  <div className="space-y-1.5">
                    <Label>Amount Paid</Label>
                    <Input
                      type="number"
                      min="0"
                      max={totalPurchaseAmount}
                      step="0.01"
                      value={amountPaid}
                      onChange={(e) => setAmountPaid(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label>Notes</Label>
                  <Input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Invoice # or delivery notes..."
                  />
                </div>

                <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-3 text-sm dark:border-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmReceivedNow}
                    onChange={(e) => setConfirmReceivedNow(e.target.checked)}
                    className="mt-1 rounded border-slate-300 text-violet-600"
                  />
                  <div>
                    <p className="font-medium">Confirm stock received now</p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      Uncheck to save as Pending until physical goods arrive.
                    </p>
                  </div>
                </label>

                <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between">
                  <span className="text-sm text-slate-500 dark:text-zinc-400">
                    Purchase Total
                  </span>
                  <span className="text-xl font-bold font-mono">
                    {formatCurrency(totalPurchaseAmount, currency, locale)}
                  </span>
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  disabled={submitting || lines.length === 0}
                >
                  <ShoppingBag className="h-4 w-4" />
                  {submitting
                    ? 'Saving...'
                    : confirmReceivedNow
                      ? 'Confirm Received & Add Stock'
                      : 'Save Pending Purchase'}
                </Button>
              </CardContent>
            </Card>
          </form>
        </div>
      </TabsContent>

      <TabsContent value="history">
        <Card>
          <CardContent className="p-0">
            {purchases.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500 dark:text-zinc-400">
                No purchase orders recorded yet.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>PO Number</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead className="text-right">Items</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead>Stock Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {purchases.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono font-semibold">
                        {p.purchaseNumber}
                      </TableCell>
                      <TableCell className="text-xs whitespace-nowrap">
                        {formatDateTime(p.purchasedAt)}
                      </TableCell>
                      <TableCell>{p.supplierName}</TableCell>
                      <TableCell className="text-right font-mono">{p.itemCount}</TableCell>
                      <TableCell className="text-right font-mono font-semibold">
                        {formatCurrency(p.totalAmount, currency, locale)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            p.paymentStatus === 'paid'
                              ? 'success'
                              : p.paymentStatus === 'partial'
                                ? 'warning'
                                : 'destructive'
                          }
                        >
                          {p.paymentStatus}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={p.status === 'received' ? 'success' : 'warning'}>
                          {p.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setViewPurchase(p)}
                          >
                            Details
                          </Button>
                          {p.status === 'pending' && (
                            <Button
                              size="sm"
                              onClick={() => void handleReceivePending(p)}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Receive
                            </Button>
                          )}
                          {p.paymentStatus !== 'paid' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void handleMarkPaid(p)}
                            >
                              Mark Paid
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </TabsContent>

      {/* Quick Add Supplier Dialog */}
      <Dialog open={quickSupplierOpen} onOpenChange={setQuickSupplierOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Quick Add Supplier</DialogTitle>
            <DialogDescription>Add a vendor to select immediately.</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleQuickCreateSupplier(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Supplier Name *</Label>
              <Input
                value={quickSupName}
                onChange={(e) => setQuickSupName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Phone</Label>
              <Input
                value={quickSupPhone}
                onChange={(e) => setQuickSupPhone(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setQuickSupplierOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Add Supplier</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Purchase Detail Modal */}
      <Dialog open={!!viewPurchase} onOpenChange={(o) => !o && setViewPurchase(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Purchase {viewPurchase?.purchaseNumber}</DialogTitle>
            <DialogDescription>
              {viewPurchase?.supplierName} · {viewPurchase && formatDateTime(viewPurchase.purchasedAt)}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {viewItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between text-sm border-b border-slate-100 dark:border-zinc-800 pb-2"
              >
                <div>
                  <p className="font-medium">{item.productName}</p>
                  <p className="text-xs font-mono text-slate-500">
                    {item.quantity} × {formatCurrency(item.unitCost, currency, locale)}
                  </p>
                </div>
                <span className="font-mono font-semibold">
                  {formatCurrency(item.lineTotal, currency, locale)}
                </span>
              </div>
            ))}
            <div className="flex justify-between pt-2 font-bold">
              <span>Total</span>
              <span className="font-mono">
                {viewPurchase && formatCurrency(viewPurchase.totalAmount, currency, locale)}
              </span>
            </div>
          </div>
          {viewPurchase?.status === 'pending' && (
            <DialogFooter>
              <Button onClick={() => void handleReceivePending(viewPurchase)}>
                Confirm Stock Received
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
    </Tabs>
  );
};
