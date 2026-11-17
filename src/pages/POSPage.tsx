import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  CreditCard,
  Landmark,
  Minus,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { toast } from 'sonner';
import { BarcodeScanner } from '@/src/components/shared/BarcodeScanner';
import { ProductImage } from '@/src/components/shared/ProductImage';
import { ReceiptModal } from '@/src/components/shared/ReceiptModal';
import { Badge } from '@/src/components/ui/badge';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/src/components/ui/card';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import { useShop } from '@/src/contexts/ShopContext';
import { useUsbScanner } from '@/src/hooks/useUsbScanner';
import { formatCurrency, playScanBeep } from '@/src/lib/utils';
import { completeSaleTransaction } from '@/src/services/shopService';
import type { CartItem, PaymentMethod, Product, Sale, SaleItem } from '@/src/types';

export const POSPage: React.FC = () => {
  const {
    user,
    deviceId,
    deviceName,
    shop,
    products,
    categories,
    isOnline,
    refreshLocalCache,
    navigate,
  } = useShop();

  const activeProducts = useMemo(() => products.filter((p) => !p.archived), [products]);
  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const [cart, setCart] = useState<CartItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const [discountAmount, setDiscountAmount] = useState('');
  const [discountReason, setDiscountReason] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    shop?.defaultPaymentMethod || 'cash'
  );
  const [amountPaid, setAmountPaid] = useState('');
  const [scanAlert, setScanAlert] = useState<{
    type: 'error' | 'warning' | 'success';
    message: string;
  } | null>(null);
  const [processing, setProcessing] = useState(false);

  const [completedReceipt, setCompletedReceipt] = useState<{
    sale: Sale;
    items: SaleItem[];
  } | null>(null);

  // Sync default payment method when shop loads
  useEffect(() => {
    if (shop?.defaultPaymentMethod) {
      setPaymentMethod(shop.defaultPaymentMethod);
    }
  }, [shop?.defaultPaymentMethod]);

  const addProductToCart = useCallback(
    (product: Product) => {
      if (product.stock <= 0) {
        if (shop?.scannerBeep ?? true) playScanBeep(false);
        setScanAlert({
          type: 'warning',
          message: `"${product.name}" is out of stock (0 available).`,
        });
        toast.warning(`Out of stock: ${product.name}`);
        return;
      }

      setCart((prev) => {
        const existing = prev.find((c) => c.product.id === product.id);
        if (existing) {
          if (existing.quantity + 1 > product.stock) {
            if (shop?.scannerBeep ?? true) playScanBeep(false);
            setScanAlert({
              type: 'warning',
              message: `Stock limit reached for "${product.name}" (${product.stock} available).`,
            });
            toast.warning(`Only ${product.stock} ${product.unit} available.`);
            return prev;
          }
          setScanAlert({
            type: 'success',
            message: `Increased "${product.name}" to ${existing.quantity + 1}.`,
          });
          return prev.map((c) =>
            c.product.id === product.id ? { ...c, quantity: c.quantity + 1 } : c
          );
        }
        setScanAlert({
          type: 'success',
          message: `Added "${product.name}" — ${formatCurrency(
            product.sellingPrice,
            shop?.currency,
            shop?.locale
          )}`,
        });
        return [...prev, { product, quantity: 1 }];
      });
    },
    [shop?.scannerBeep, shop?.currency, shop?.locale]
  );

  const handleBarcodeLookup = useCallback(
    (rawCode: string) => {
      const code = rawCode.trim();
      if (!code) return;
      const match = activeProducts.find((p) =>
        p.barcodes.some((b) => b.toLowerCase() === code.toLowerCase())
      );
      if (!match) {
        if (shop?.scannerBeep ?? true) playScanBeep(false);
        setScanAlert({
          type: 'error',
          message: `Unknown barcode "${code}". Product is not registered in catalog.`,
        });
        toast.error(`Unknown barcode: ${code}`);
        return;
      }
      addProductToCart(match);
    },
    [activeProducts, addProductToCart, shop?.scannerBeep]
  );

  // Global USB keyboard-wedge barcode scanner listener on POS
  useUsbScanner({
    enabled: !completedReceipt,
    onScan: handleBarcodeLookup,
  });

  const updateCartQuantity = (productId: string, nextQty: number) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((c) => c.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((c) => {
        if (c.product.id !== productId) return c;
        if (nextQty > c.product.stock) {
          toast.warning(`Only ${c.product.stock} ${c.product.unit} available.`);
          return { ...c, quantity: c.product.stock };
        }
        return { ...c, quantity: nextQty };
      })
    );
  };

  const subtotal = useMemo(
    () => cart.reduce((sum, c) => sum + c.product.sellingPrice * c.quantity, 0),
    [cart]
  );
  const parsedDiscount = Math.min(
    Math.max(0, Number(discountAmount) || 0),
    subtotal
  );
  const finalTotal = Math.max(0, subtotal - parsedDiscount);

  const effectiveAmountPaid =
    paymentMethod === 'cash'
      ? Number(amountPaid || 0)
      : amountPaid === ''
        ? finalTotal
        : Number(amountPaid);

  const changeDue =
    paymentMethod === 'cash' && effectiveAmountPaid > finalTotal
      ? effectiveAmountPaid - finalTotal
      : 0;

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (selectedCategory !== 'all' && p.categoryId !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.barcodes.some((b) => b.toLowerCase().includes(q))
      );
    });
  }, [activeProducts, searchQuery, selectedCategory]);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (cart.length === 0) {
      toast.error('Scan or add products before checkout.');
      return;
    }

    for (const item of cart) {
      if (item.quantity > item.product.stock) {
        toast.error(
          `Insufficient stock for ${item.product.name} (${item.product.stock} available).`
        );
        return;
      }
    }

    if (effectiveAmountPaid < finalTotal) {
      toast.error('Amount paid is less than the final total.');
      return;
    }

    setProcessing(true);
    try {
      const result = await completeSaleTransaction(user.uid, deviceId, deviceName, {
        cart,
        discountAmount: parsedDiscount,
        discountReason,
        paymentMethod,
        amountPaid: effectiveAmountPaid,
      });

      await refreshLocalCache();
      setCart([]);
      setDiscountAmount('');
      setDiscountReason('');
      setAmountPaid('');
      setScanAlert(null);
      setCompletedReceipt({ sale: result.sale, items: result.items });

      toast.success(
        result.offlineQueued
          ? `Sale ${result.sale.receiptNumber} saved offline (queued for sync).`
          : `Sale ${result.sale.receiptNumber} completed!`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Checkout failed');
    } finally {
      setProcessing(false);
    }
  };

  const currency = shop?.currency || 'NGN';
  const locale = shop?.locale || 'en-NG';

  return (
    <div className="space-y-4">
      {!isOnline && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>
              <strong>Offline Checkout Active:</strong> Sales are recorded locally with digital receipts and will sync automatically when online. Disconnected devices may require stock reconciliation.
            </span>
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_400px] xl:grid-cols-[1fr_430px] items-start">
        {/* Left: Scanner & Quick Product Picker */}
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4 space-y-3">
              <BarcodeScanner
                onScan={handleBarcodeLookup}
                continuous
                autoFocusInput={shop?.autoFocusScanner ?? true}
                soundEnabled={shop?.scannerBeep ?? true}
                placeholder="Scan barcode with camera/USB or enter code..."
                submitLabel="Add Item"
              />

              {scanAlert && (
                <div
                  className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-medium ${
                    scanAlert.type === 'error'
                      ? 'bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-900'
                      : scanAlert.type === 'warning'
                        ? 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-900'
                        : 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-900'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {scanAlert.type === 'success' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                    )}
                    {scanAlert.message}
                  </span>
                  {scanAlert.type === 'error' && (
                    <button
                      type="button"
                      onClick={() => navigate('add-product')}
                      className="underline font-semibold shrink-0 cursor-pointer"
                    >
                      Register Product
                    </button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Product Search & Quick Grid */}
          <Card>
            <CardHeader className="pb-3 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <CardTitle>Quick Product Lookup</CardTitle>
                <div className="relative flex-1 max-w-xs">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter products..."
                    className="pl-9 h-9"
                  />
                </div>
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={`px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    selectedCategory === 'all'
                      ? 'bg-violet-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-zinc-800 dark:text-zinc-300'
                  }`}
                >
                  All ({activeProducts.length})
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      selectedCategory === cat.id
                        ? 'bg-violet-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </CardHeader>
            <CardContent>
              {filteredProducts.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <p className="text-sm font-medium">No products available</p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Register products in your catalog to sell them at checkout.
                  </p>
                  <Button size="sm" variant="outline" onClick={() => navigate('add-product')}>
                    Add Product
                  </Button>
                </div>
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                  {filteredProducts.map((p) => {
                    const out = p.stock <= 0;
                    const inCartQty =
                      cart.find((c) => c.product.id === p.id)?.quantity || 0;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => addProductToCart(p)}
                        className={`flex items-center gap-3 rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                          out
                            ? 'border-slate-200 bg-slate-50/70 opacity-60 dark:border-zinc-800 dark:bg-zinc-900/50'
                            : 'border-slate-200 bg-white hover:border-violet-400 hover:bg-violet-50/30 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-violet-600'
                        }`}
                      >
                        <ProductImage src={p.imageUrl} alt={p.name} className="h-11 w-11" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium truncate">{p.name}</p>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                            {categoryMap.get(p.categoryId) || 'General'}
                          </p>
                          <div className="mt-1 flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-violet-700 dark:text-violet-400">
                              {formatCurrency(p.sellingPrice, currency, locale)}
                            </span>
                            <span
                              className={`text-[11px] font-mono ${
                                out
                                  ? 'text-rose-600'
                                  : p.stock <= p.minStockThreshold
                                    ? 'text-amber-600'
                                    : 'text-slate-500 dark:text-zinc-400'
                              }`}
                            >
                              {p.stock} left
                              {inCartQty > 0 ? ` (${inCartQty})` : ''}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Active Cart & Payment Panel */}
        <Card className="lg:sticky lg:top-20">
          <CardHeader className="pb-3 border-b border-slate-100 dark:border-zinc-800">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-violet-600 dark:text-violet-400" />
                Current Cart ({cart.reduce((s, c) => s + c.quantity, 0)})
              </CardTitle>
              {cart.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-rose-600 h-8 text-xs"
                  onClick={() => setCart([])}
                >
                  Clear Cart
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent className="p-4 space-y-4">
            {cart.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500 dark:text-zinc-400">
                Scan a barcode or tap a product to start a customer bill.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[280px] overflow-y-auto pr-1">
                {cart.map((line) => (
                  <div
                    key={line.product.id}
                    className="rounded-lg border border-slate-200 p-2.5 dark:border-zinc-800 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{line.product.name}</p>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 font-mono">
                          {formatCurrency(line.product.sellingPrice, currency, locale)} ·{' '}
                          {line.product.stock} {line.product.unit} avail
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(line.product.id, 0)}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer p-1"
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-zinc-800">
                        <button
                          type="button"
                          onClick={() =>
                            updateCartQuantity(line.product.id, line.quantity - 1)
                          }
                          className="h-8 w-8 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-l-lg cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          min="1"
                          max={line.product.stock}
                          value={line.quantity}
                          onChange={(e) =>
                            updateCartQuantity(
                              line.product.id,
                              Math.max(1, Number(e.target.value) || 1)
                            )
                          }
                          className="w-12 h-8 text-center text-sm font-mono bg-transparent focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateCartQuantity(line.product.id, line.quantity + 1)
                          }
                          className="h-8 w-8 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-zinc-800 rounded-r-lg cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <p className="font-mono font-bold text-sm">
                        {formatCurrency(
                          line.product.sellingPrice * line.quantity,
                          currency,
                          locale
                        )}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Totals & Payment Form */}
            <form onSubmit={(e) => void handleCheckout(e)} className="space-y-4 pt-3 border-t border-slate-200 dark:border-zinc-800">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Discount ({currency})</Label>
                  <Input
                    type="number"
                    min="0"
                    max={subtotal}
                    step="0.01"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                    placeholder="0"
                    className="h-9 font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Discount Note</Label>
                  <Input
                    value={discountReason}
                    onChange={(e) => setDiscountReason(e.target.value)}
                    placeholder="Optional reason"
                    className="h-9"
                  />
                </div>
              </div>

              <div className="space-y-1.5 rounded-xl bg-slate-50 p-3 dark:bg-zinc-950">
                <div className="flex justify-between text-xs text-slate-500 dark:text-zinc-400">
                  <span>Subtotal</span>
                  <span className="font-mono">{formatCurrency(subtotal, currency, locale)}</span>
                </div>
                {parsedDiscount > 0 && (
                  <div className="flex justify-between text-xs text-emerald-600 dark:text-emerald-400">
                    <span>Discount</span>
                    <span className="font-mono">
                      -{formatCurrency(parsedDiscount, currency, locale)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-lg font-bold pt-1 border-t border-slate-200 dark:border-zinc-800">
                  <span>Total Due</span>
                  <span className="font-mono text-violet-700 dark:text-violet-400">
                    {formatCurrency(finalTotal, currency, locale)}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs">Payment Method</Label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'cash' as const, label: 'Cash', icon: Banknote },
                    { id: 'transfer' as const, label: 'Transfer', icon: Landmark },
                    { id: 'pos' as const, label: 'POS Card', icon: CreditCard },
                  ].map((m) => {
                    const Icon = m.icon;
                    const active = paymentMethod === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPaymentMethod(m.id)}
                        className={`flex flex-col items-center justify-center gap-1 rounded-lg border py-2 text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-violet-600 bg-violet-50 text-violet-700 dark:border-violet-500 dark:bg-violet-950/60 dark:text-violet-300'
                            : 'border-slate-200 hover:bg-slate-50 dark:border-zinc-800 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="pos-paid" className="text-xs">
                    Amount Paid ({currency})
                  </Label>
                  {finalTotal > 0 && (
                    <button
                      type="button"
                      onClick={() => setAmountPaid(String(finalTotal))}
                      className="text-xs font-medium text-violet-600 hover:underline dark:text-violet-400 cursor-pointer"
                    >
                      Exact ({formatCurrency(finalTotal, currency, locale)})
                    </button>
                  )}
                </div>
                <Input
                  id="pos-paid"
                  type="number"
                  min="0"
                  step="0.01"
                  value={
                    paymentMethod !== 'cash' && amountPaid === '' && finalTotal > 0
                      ? String(finalTotal)
                      : amountPaid
                  }
                  onChange={(e) => setAmountPaid(e.target.value)}
                  placeholder={finalTotal > 0 ? String(finalTotal) : '0.00'}
                  className="font-mono text-base font-semibold"
                />
                {paymentMethod === 'cash' && changeDue > 0 && (
                  <div className="flex justify-between rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <span>Change Due</span>
                    <span className="font-mono">
                      {formatCurrency(changeDue, currency, locale)}
                    </span>
                  </div>
                )}
              </div>

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={processing || cart.length === 0 || effectiveAmountPaid < finalTotal}
              >
                {processing ? 'Completing Sale...' : 'Complete Sale & Generate Receipt'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Digital Receipt Modal */}
      <ReceiptModal
        open={!!completedReceipt}
        onOpenChange={(open) => !open && setCompletedReceipt(null)}
        sale={completedReceipt?.sale || null}
        items={completedReceipt?.items || []}
        shop={shop}
      />
    </div>
  );
};
