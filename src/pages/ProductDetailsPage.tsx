import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ImagePlus,
  Pencil,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { ProductImage } from '@/src/components/shared/ProductImage';
import { Badge } from '@/src/components/ui/badge';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/src/components/ui/card';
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
import { Textarea } from '@/src/components/ui/textarea';
import { useShop } from '@/src/contexts/ShopContext';
import { compressImageFile, formatCurrency, formatDateTime } from '@/src/lib/utils';
import { checkBarcodeConflicts, updateProductDetails } from '@/src/services/shopService';

export const ProductDetailsPage: React.FC = () => {
  const {
    user,
    shop,
    products,
    categories,
    stockMovements,
    saleItems,
    selectedProductId,
    navigate,
    refreshLocalCache,
  } = useShop();

  const product = useMemo(
    () => products.find((p) => p.id === selectedProductId) || products[0] || null,
    [products, selectedProductId]
  );

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [unit, setUnit] = useState('unit');
  const [minStockThreshold, setMinStockThreshold] = useState('5');
  const [expiryDate, setExpiryDate] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [barcodes, setBarcodes] = useState<string[]>([]);
  const [newBarcode, setNewBarcode] = useState('');
  const [saving, setSaving] = useState(false);

  const productMovements = useMemo(
    () => (product ? stockMovements.filter((m) => m.productId === product.id) : []),
    [product, stockMovements]
  );

  const productSales = useMemo(
    () =>
      product
        ? saleItems
            .filter((si) => si.productId === product.id)
            .sort((a, b) => b.soldAt.localeCompare(a.soldAt))
        : [],
    [product, saleItems]
  );

  const categoryName =
    categories.find((c) => c.id === product?.categoryId)?.name || 'Uncategorized';

  if (!product) {
    return (
      <Card>
        <CardContent className="py-12 text-center space-y-3">
          <p className="font-semibold">No product selected</p>
          <Button variant="outline" onClick={() => navigate('products')}>
            <ArrowLeft className="h-4 w-4" />
            Back to Products
          </Button>
        </CardContent>
      </Card>
    );
  }

  const startEdit = () => {
    setName(product.name);
    setCategoryId(product.categoryId);
    setPurchasePrice(String(product.purchasePrice));
    setSellingPrice(String(product.sellingPrice));
    setUnit(product.unit);
    setMinStockThreshold(String(product.minStockThreshold));
    setExpiryDate(product.expiryDate || '');
    setDescription(product.description || '');
    setImageUrl(product.imageUrl || '');
    setBarcodes([...product.barcodes]);
    setEditing(true);
  };

  const handleAddBarcode = async () => {
    if (!user || !newBarcode.trim()) return;
    const code = newBarcode.trim();
    if (barcodes.some((b) => b.toLowerCase() === code.toLowerCase())) {
      toast.info('Barcode already linked to this product.');
      return;
    }
    const conflict = await checkBarcodeConflicts(user.uid, [code], products, product.id);
    if (conflict) {
      toast.error(`Barcode "${code}" belongs to "${conflict.existingProductName}".`);
      return;
    }
    setBarcodes((prev) => [...prev, code]);
    setNewBarcode('');
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setImageUrl(compressed);
    } catch {
      toast.error('Failed to process image');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const pPrice = Number(purchasePrice);
    const sPrice = Number(sellingPrice);
    if (!name.trim() || pPrice < 0 || sPrice < 0) {
      toast.error('Enter valid name and non-negative prices.');
      return;
    }
    if (barcodes.length === 0) {
      toast.error('Product must retain at least one barcode.');
      return;
    }

    setSaving(true);
    try {
      const conflict = await checkBarcodeConflicts(user.uid, barcodes, products, product.id);
      if (conflict) {
        toast.error(`Barcode "${conflict.barcode}" is already in use.`);
        return;
      }
      await updateProductDetails(user.uid, product, {
        name,
        categoryId,
        purchasePrice: pPrice,
        sellingPrice: sPrice,
        unit,
        minStockThreshold: Math.max(0, Number(minStockThreshold) || 0),
        expiryDate,
        description,
        imageUrl,
        barcodes,
      });
      await refreshLocalCache();
      setEditing(false);
      toast.success('Product updated (historical transaction prices preserved)');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const currency = shop?.currency || 'NGN';
  const locale = shop?.locale || 'en-NG';
  const profitPerUnit = product.sellingPrice - product.purchasePrice;
  const marginPct =
    product.sellingPrice > 0 ? (profitPerUnit / product.sellingPrice) * 100 : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('products')}>
          <ArrowLeft className="h-4 w-4" />
          Back to Products
        </Button>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => navigate('inventory')}>
            Adjust Stock
          </Button>
          {!editing && (
            <Button size="sm" onClick={startEdit}>
              <Pencil className="h-4 w-4" />
              Edit Product
            </Button>
          )}
        </div>
      </div>

      {editing ? (
        <Card>
          <CardHeader>
            <CardTitle>Edit Product Details</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
              <div className="grid gap-5 sm:grid-cols-[120px_1fr]">
                <div className="space-y-2">
                  <ProductImage src={imageUrl} alt={name} className="h-28 w-28" />
                  <label className="inline-flex w-28 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-zinc-800 dark:bg-zinc-950">
                    <ImagePlus className="h-3.5 w-3.5" />
                    Change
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
                    <Label>Product Name *</Label>
                    <Input value={name} onChange={(e) => setName(e.target.value)} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Category</Label>
                    <Select value={categoryId} onValueChange={setCategoryId}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {categories.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Unit</Label>
                    <Input value={unit} onChange={(e) => setUnit(e.target.value)} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Purchase Price</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={purchasePrice}
                      onChange={(e) => setPurchasePrice(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Selling Price</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={sellingPrice}
                      onChange={(e) => setSellingPrice(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Minimum Stock Threshold</Label>
                    <Input
                      type="number"
                      min="0"
                      value={minStockThreshold}
                      onChange={(e) => setMinStockThreshold(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Expiry Date</Label>
                    <Input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-zinc-800">
                <Label>Registered Barcodes</Label>
                <div className="flex gap-2">
                  <Input
                    value={newBarcode}
                    onChange={(e) => setNewBarcode(e.target.value)}
                    placeholder="Add additional barcode..."
                    className="font-mono max-w-xs"
                  />
                  <Button type="button" variant="outline" onClick={() => void handleAddBarcode()}>
                    <Plus className="h-4 w-4" />
                    Add
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {barcodes.map((bc) => (
                    <span
                      key={bc}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-mono dark:border-zinc-800 dark:bg-zinc-950"
                    >
                      {bc}
                      {barcodes.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setBarcodes((prev) => prev.filter((b) => b !== bc))}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Description</Label>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={500}
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  <Save className="h-4 w-4" />
                  {saving ? 'Saving...' : 'Save Changes'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardContent className="p-6">
              <div className="flex flex-col sm:flex-row gap-5">
                <ProductImage
                  src={product.imageUrl}
                  alt={product.name}
                  className="h-28 w-28 border border-slate-200 dark:border-zinc-800"
                  iconClassName="h-10 w-10"
                />
                <div className="flex-1 min-w-0 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="text-xl font-bold">{product.name}</h2>
                      <p className="text-sm text-slate-500 dark:text-zinc-400">
                        {categoryName} · Unit: {product.unit}
                      </p>
                    </div>
                    {product.stock <= 0 ? (
                      <Badge variant="destructive">Out of Stock</Badge>
                    ) : product.stock <= product.minStockThreshold ? (
                      <Badge variant="warning">Low Stock</Badge>
                    ) : (
                      <Badge variant="success">In Stock</Badge>
                    )}
                  </div>

                  {product.description && (
                    <p className="text-sm text-slate-600 dark:text-zinc-300">
                      {product.description}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    {product.barcodes.map((bc, idx) => (
                      <span
                        key={bc}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-mono dark:border-zinc-800 dark:bg-zinc-950"
                      >
                        {bc}
                        {idx === 0 && (
                          <span className="text-[10px] font-sans text-violet-600 dark:text-violet-400">
                            Primary
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle>Pricing &amp; Inventory</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Selling Price</span>
                <span className="font-mono font-bold text-base">
                  {formatCurrency(product.sellingPrice, currency, locale)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Purchase Cost</span>
                <span className="font-mono">
                  {formatCurrency(product.purchasePrice, currency, locale)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Profit Margin</span>
                <span className="font-mono text-emerald-600 dark:text-emerald-400">
                  {formatCurrency(profitPerUnit, currency, locale)} ({marginPct.toFixed(1)}%)
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-zinc-800">
                <span className="text-slate-500 dark:text-zinc-400">Available Stock</span>
                <span className="font-mono font-bold">
                  {product.stock} {product.unit}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Min Alert Level</span>
                <span className="font-mono">{product.minStockThreshold}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-zinc-400">Expiry Date</span>
                <span>{product.expiryDate || 'Not set'}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* History Tabs */}
      <Tabs defaultValue="stock">
        <TabsList>
          <TabsTrigger value="stock">
            Stock History ({productMovements.length})
          </TabsTrigger>
          <TabsTrigger value="sales">
            Sales History ({productSales.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="stock">
          <Card>
            <CardContent className="p-0">
              {productMovements.length === 0 ? (
                <p className="p-6 text-sm text-slate-500 dark:text-zinc-400">
                  No stock movements recorded for this product yet.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead className="text-right">Before</TableHead>
                      <TableHead className="text-right">Change</TableHead>
                      <TableHead className="text-right">After</TableHead>
                      <TableHead>Reason</TableHead>
                      <TableHead>Device</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {productMovements.map((m) => (
                      <TableRow key={m.id}>
                        <TableCell className="text-xs whitespace-nowrap">
                          {formatDateTime(m.occurredAt)}
                        </TableCell>
                        <TableCell className="text-xs capitalize">
                          {m.type.replace('_', ' ')}
                        </TableCell>
                        <TableCell className="text-right font-mono">{m.quantityBefore}</TableCell>
                        <TableCell
                          className={`text-right font-mono font-semibold ${
                            m.quantityChanged > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : m.quantityChanged < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : ''
                          }`}
                        >
                          {m.quantityChanged > 0 ? `+${m.quantityChanged}` : m.quantityChanged}
                        </TableCell>
                        <TableCell className="text-right font-mono">{m.quantityAfter}</TableCell>
                        <TableCell className="text-xs text-slate-600 dark:text-zinc-400">
                          {m.reason}
                        </TableCell>
                        <TableCell className="text-xs text-slate-500 dark:text-zinc-400">
                          {m.deviceName}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="sales">
          <Card>
            <CardContent className="p-0">
              {productSales.length === 0 ? (
                <p className="p-6 text-sm text-slate-500 dark:text-zinc-400">
                  No sales recorded for this product yet.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-right">Qty Sold</TableHead>
                      <TableHead className="text-right">Returned</TableHead>
                      <TableHead className="text-right">Historical Unit Price</TableHead>
                      <TableHead className="text-right">Line Total</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {productSales.map((si) => (
                      <TableRow key={si.id}>
                        <TableCell className="text-xs whitespace-nowrap">
                          {formatDateTime(si.soldAt)}
                        </TableCell>
                        <TableCell className="text-right font-mono">{si.quantity}</TableCell>
                        <TableCell className="text-right font-mono">{si.returnedQuantity}</TableCell>
                        <TableCell className="text-right font-mono">
                          {formatCurrency(si.unitSellingPrice, currency, locale)}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold">
                          {formatCurrency(si.lineTotal, currency, locale)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => navigate('sale-details', { saleId: si.saleId })}
                          >
                            View Sale
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
};
