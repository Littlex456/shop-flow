import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ImagePlus,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { toast } from 'sonner';
import { BarcodeScanner } from '@/src/components/shared/BarcodeScanner';
import { ProductImage } from '@/src/components/shared/ProductImage';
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
import { Textarea } from '@/src/components/ui/textarea';
import { useShop } from '@/src/contexts/ShopContext';
import {
  compressImageFile,
  formatCurrency,
  generateInternalBarcode,
} from '@/src/lib/utils';
import {
  checkBarcodeConflicts,
  createCategory,
  createProduct,
} from '@/src/services/shopService';
import type { Product } from '@/src/types';

const UNIT_OPTIONS = ['unit', 'pack', 'bag', 'bottle', 'tin', 'carton', 'sachet', 'kg', 'litre'];

export const AddProductPage: React.FC = () => {
  const {
    user,
    deviceId,
    deviceName,
    shop,
    categories,
    products,
    navigate,
    refreshLocalCache,
  } = useShop();

  const [name, setName] = useState('');
  const [barcodes, setBarcodes] = useState<string[]>([]);
  const [categoryId, setCategoryId] = useState<string>(categories[0]?.id || '');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [showNewCat, setShowNewCat] = useState(false);

  const [purchasePrice, setPurchasePrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [stock, setStock] = useState('0');
  const [unit, setUnit] = useState('unit');
  const [minStockThreshold, setMinStockThreshold] = useState(
    String(shop?.lowStockDefault ?? 5)
  );
  const [expiryDate, setExpiryDate] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');

  const [existingMatch, setExistingMatch] = useState<Product | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleBarcodeScanned = (raw: string) => {
    const code = raw.trim();
    if (!code) return;

    const existing = products.find((p) =>
      p.barcodes.some((b) => b.toLowerCase() === code.toLowerCase())
    );
    if (existing) {
      setExistingMatch(existing);
      toast.warning(`Barcode "${code}" already belongs to "${existing.name}".`);
      return;
    }

    setExistingMatch(null);
    if (barcodes.some((b) => b.toLowerCase() === code.toLowerCase())) {
      toast.info(`Barcode ${code} is already in the list.`);
      return;
    }
    if (barcodes.length >= 10) {
      toast.error('Maximum of 10 barcodes per product.');
      return;
    }
    setBarcodes((prev) => [...prev, code]);
    toast.success(`Added barcode ${code}`);
  };

  const handleGenerateBarcode = () => {
    const code = generateInternalBarcode();
    handleBarcodeScanned(code);
  };

  const handleRemoveBarcode = (code: string) => {
    setBarcodes((prev) => prev.filter((b) => b !== code));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setImageUrl(compressed);
      toast.success('Image attached');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not process image');
    }
  };

  const handleQuickCreateCategory = async () => {
    if (!user || !newCategoryName.trim()) return;
    try {
      const created = await createCategory(user.uid, { name: newCategoryName.trim() });
      await refreshLocalCache();
      setCategoryId(created.id);
      setNewCategoryName('');
      setShowNewCat(false);
      toast.success(`Category "${created.name}" created`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create category');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (!name.trim()) {
      toast.error('Product name is required.');
      return;
    }

    let targetCategoryId = categoryId;
    if (!targetCategoryId) {
      if (categories.length > 0) {
        targetCategoryId = categories[0].id;
      } else {
        const defaultCat = await createCategory(user.uid, {
          name: 'General Provisions',
          description: 'Default retail provision category',
        });
        targetCategoryId = defaultCat.id;
      }
    }

    const activeBarcodes =
      barcodes.length > 0 ? barcodes : [generateInternalBarcode()];

    const pPrice = Number(purchasePrice);
    const sPrice = Number(sellingPrice);
    const qty = Number(stock);
    const minThresh = Number(minStockThreshold || 0);

    if (Number.isNaN(pPrice) || pPrice < 0) {
      toast.error('Purchase price cannot be negative.');
      return;
    }
    if (Number.isNaN(sPrice) || sPrice < 0) {
      toast.error('Selling price cannot be negative.');
      return;
    }
    if (Number.isNaN(qty) || qty < 0) {
      toast.error('Initial stock quantity cannot be negative.');
      return;
    }

    setSubmitting(true);
    try {
      const conflict = await checkBarcodeConflicts(user.uid, activeBarcodes, products);
      if (conflict) {
        const matched = products.find((p) => p.id === conflict.existingProductId) || null;
        if (matched) setExistingMatch(matched);
        toast.error(
          `Duplicate barcode rejected: "${conflict.barcode}" is already registered to "${conflict.existingProductName}".`
        );
        return;
      }

      const { product } = await createProduct(user.uid, deviceId, deviceName, {
        name,
        barcodes: activeBarcodes,
        categoryId: targetCategoryId,
        purchasePrice: pPrice,
        sellingPrice: sPrice,
        stock: qty,
        unit,
        minStockThreshold: Math.max(0, minThresh),
        expiryDate,
        description,
        imageUrl,
      });
      await refreshLocalCache();
      toast.success(`Registered "${product.name}"`);
      navigate('product-details', { productId: product.id });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to register product');
    } finally {
      setSubmitting(false);
    }
  };

  const margin =
    Number(sellingPrice) > 0 && Number(purchasePrice) >= 0
      ? ((Number(sellingPrice) - Number(purchasePrice)) / Number(sellingPrice)) * 100
      : null;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Scan or Enter Barcode Identifiers</CardTitle>
          <CardDescription>
            Scan a retail barcode or QR code via camera or USB scanner. Multiple barcodes can belong to one product.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <BarcodeScanner
            onScan={handleBarcodeScanned}
            continuous={false}
            soundEnabled={shop?.scannerBeep ?? true}
            autoFocusInput={shop?.autoFocusScanner ?? true}
            placeholder="Scan barcode, QR code, or type code and press Enter..."
            submitLabel="Add Code"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {barcodes.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  No barcodes added yet. Scan one above or generate an internal store barcode.
                </p>
              ) : (
                barcodes.map((bc, idx) => (
                  <div
                    key={bc}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-mono dark:border-zinc-800 dark:bg-zinc-950"
                  >
                    <span>{bc}</span>
                    {idx === 0 && (
                      <span className="text-[10px] font-sans font-semibold text-violet-600 dark:text-violet-400">
                        Primary
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveBarcode(bc)}
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      aria-label={`Remove ${bc}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <Button type="button" variant="outline" size="sm" onClick={handleGenerateBarcode}>
              <Wand2 className="h-3.5 w-3.5" />
              Generate Internal Code
            </Button>
          </div>

          {existingMatch && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    Existing product detected: {existingMatch.name}
                  </p>
                  <p className="text-xs opacity-90 mt-0.5">
                    Stock: {existingMatch.stock} {existingMatch.unit} · Selling Price:{' '}
                    {formatCurrency(
                      existingMatch.sellingPrice,
                      shop?.currency,
                      shop?.locale
                    )}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="shrink-0 bg-white dark:bg-zinc-900"
                onClick={() => navigate('product-details', { productId: existingMatch.id })}
              >
                Open Product
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <form onSubmit={(e) => void handleSubmit(e)}>
        <Card>
          <CardHeader>
            <CardTitle>Product Information &amp; Pricing</CardTitle>
            <CardDescription>
              Each product uses one fixed selling price retrieved automatically at checkout.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-5 sm:grid-cols-[120px_1fr]">
              <div className="space-y-2">
                <ProductImage
                  src={imageUrl}
                  alt={name || 'Product thumbnail'}
                  className="h-28 w-28 border border-slate-200 dark:border-zinc-800"
                  iconClassName="h-8 w-8"
                />
                <label className="inline-flex w-28 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:bg-zinc-800">
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>Upload</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleImageUpload(e)}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2 space-y-1.5">
                  <Label htmlFor="prod-name">Product Name *</Label>
                  <Input
                    id="prod-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Golden Penny Semovita (2kg)"
                    maxLength={140}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label>Category</Label>
                    <button
                      type="button"
                      onClick={() => setShowNewCat((v) => !v)}
                      className="text-xs font-medium text-violet-600 hover:underline dark:text-violet-400 cursor-pointer"
                    >
                      + Quick Category
                    </button>
                  </div>
                  {showNewCat ? (
                    <div className="flex gap-2">
                      <Input
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        placeholder="Category name"
                      />
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void handleQuickCreateCategory()}
                      >
                        Add
                      </Button>
                    </div>
                  ) : (
                    <Select value={categoryId} onValueChange={setCategoryId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        {categories.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Unit of Measurement *</Label>
                  <Select value={unit} onValueChange={setUnit}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {UNIT_OPTIONS.map((u) => (
                        <SelectItem key={u} value={u}>
                          {u}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 pt-2 border-t border-slate-100 dark:border-zinc-800">
              <div className="space-y-1.5">
                <Label htmlFor="purchase-price">Purchase Price ({shop?.currency || 'NGN'}) *</Label>
                <Input
                  id="purchase-price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  placeholder="0.00"
                  className="font-mono"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="selling-price">Selling Price ({shop?.currency || 'NGN'}) *</Label>
                  {margin !== null && (
                    <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                      {margin.toFixed(1)}% margin
                    </span>
                  )}
                </div>
                <Input
                  id="selling-price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  placeholder="0.00"
                  className="font-mono"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="initial-stock">Initial Stock Quantity *</Label>
                <Input
                  id="initial-stock"
                  type="number"
                  min="0"
                  step="1"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className="font-mono"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="min-stock">Min Stock Alert</Label>
                <Input
                  id="min-stock"
                  type="number"
                  min="0"
                  step="1"
                  value={minStockThreshold}
                  onChange={(e) => setMinStockThreshold(e.target.value)}
                  className="font-mono"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="expiry-date">Expiry Date (Optional)</Label>
                <Input
                  id="expiry-date"
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-desc">Description / Shelf Note</Label>
                <Textarea
                  id="prod-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Brand, pack size, aisle or shelf location..."
                  maxLength={500}
                  className="min-h-[40px]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-zinc-800">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate('products')}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                <Plus className="h-4 w-4" />
                {submitting ? 'Registering...' : 'Register Product'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
};
