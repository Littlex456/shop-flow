import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ChevronLeft,
  ChevronRight,
  Eye,
  Package,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { ProductImage } from '@/src/components/shared/ProductImage';
import { Badge } from '@/src/components/ui/badge';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent } from '@/src/components/ui/card';
import { Input } from '@/src/components/ui/input';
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
import { formatCurrency, formatDate } from '@/src/lib/utils';
import { archiveProduct, seedStarterProvisionCatalog } from '@/src/services/shopService';
import type { Product } from '@/src/types';

type StockFilter = 'all' | 'in_stock' | 'low_stock' | 'out_of_stock' | 'archived';
type SortOption = 'name_asc' | 'stock_asc' | 'stock_desc' | 'price_desc' | 'newest';

const PAGE_SIZE = 12;

export const ProductsPage: React.FC = () => {
  const {
    user,
    deviceId,
    deviceName,
    shop,
    products,
    categories,
    navigate,
    refreshLocalCache,
  } = useShop();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('name_asc');
  const [page, setPage] = useState(1);
  const [seeding, setSeeding] = useState(false);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      if (stockFilter === 'archived') {
        if (!p.archived) return false;
      } else {
        if (p.archived) return false;
        if (stockFilter === 'out_of_stock' && p.stock > 0) return false;
        if (
          stockFilter === 'low_stock' &&
          (p.stock <= 0 || p.stock > p.minStockThreshold)
        )
          return false;
        if (stockFilter === 'in_stock' && p.stock <= p.minStockThreshold) return false;
      }

      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;

      if (q) {
        const matchesName = p.name.toLowerCase().includes(q);
        const matchesBarcode = p.barcodes.some((b) => b.toLowerCase().includes(q));
        if (!matchesName && !matchesBarcode) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'name_asc') return a.name.localeCompare(b.name);
      if (sortBy === 'stock_asc') return a.stock - b.stock;
      if (sortBy === 'stock_desc') return b.stock - a.stock;
      if (sortBy === 'price_desc') return b.sellingPrice - a.sellingPrice;
      return (b.localCreatedAt || '').localeCompare(a.localCreatedAt || '');
    });

    return list;
  }, [products, search, categoryFilter, stockFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const getStockBadge = (p: Product) => {
    if (p.archived) return <Badge variant="secondary">Archived</Badge>;
    if (p.stock <= 0) return <Badge variant="destructive">Out of Stock</Badge>;
    if (p.stock <= p.minStockThreshold) return <Badge variant="warning">Low Stock</Badge>;
    return <Badge variant="success">In Stock</Badge>;
  };

  const handleToggleArchive = async (p: Product) => {
    if (!user) return;
    try {
      await archiveProduct(user.uid, p, !p.archived);
      await refreshLocalCache();
      toast.success(p.archived ? `Restored "${p.name}"` : `Archived "${p.name}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const handleSeedCatalog = async () => {
    if (!user) return;
    setSeeding(true);
    try {
      await seedStarterProvisionCatalog(user.uid, deviceId, deviceName);
      await refreshLocalCache();
      toast.success('Sample provision catalog loaded into your store.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load sample catalog');
    } finally {
      setSeeding(false);
    }
  };

  const currency = shop?.currency || 'NGN';
  const locale = shop?.locale || 'en-NG';

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name or barcode..."
              className="pl-9"
            />
          </div>

          <div className="w-44">
            <Select
              value={categoryFilter}
              onValueChange={(v) => {
                setCategoryFilter(v);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="All categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="w-40">
            <Select
              value={stockFilter}
              onValueChange={(v) => {
                setStockFilter(v as StockFilter);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Active Stock</SelectItem>
                <SelectItem value="in_stock">Healthy Stock</SelectItem>
                <SelectItem value="low_stock">Low Stock</SelectItem>
                <SelectItem value="out_of_stock">Out of Stock</SelectItem>
                <SelectItem value="archived">Archived</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="w-40">
            <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortOption)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="name_asc">Name (A–Z)</SelectItem>
                <SelectItem value="stock_asc">Lowest Stock</SelectItem>
                <SelectItem value="stock_desc">Highest Stock</SelectItem>
                <SelectItem value="price_desc">Highest Price</SelectItem>
                <SelectItem value="newest">Date Added</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <Button onClick={() => navigate('add-product')}>
          <Plus className="h-4 w-4" />
          Add Product
        </Button>
      </div>

      {/* Directory Content */}
      {products.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-4">
            <Package className="mx-auto h-10 w-10 text-slate-300 dark:text-zinc-700" />
            <div className="space-y-1 max-w-md mx-auto">
              <p className="font-semibold">Your store catalog is empty</p>
              <p className="text-sm text-slate-500 dark:text-zinc-400">
                Scan a product barcode to register your first item, or load starter Nigerian provision items to explore the workflow immediately.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button onClick={() => navigate('add-product')}>
                <Plus className="h-4 w-4" />
                Register Product
              </Button>
              <Button
                variant="outline"
                onClick={() => void handleSeedCatalog()}
                disabled={seeding}
              >
                <Sparkles className="h-4 w-4 text-violet-600" />
                {seeding ? 'Loading Catalog...' : 'Load Starter Provision Catalog'}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center space-y-2">
            <p className="font-medium">No matching products</p>
            <p className="text-sm text-slate-500 dark:text-zinc-400">
              Try clearing your search or status filter.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>Barcode</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                  <TableHead className="text-right">Selling Price</TableHead>
                  <TableHead className="text-right">Stock</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Added</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginated.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      <button
                        onClick={() => navigate('product-details', { productId: p.id })}
                        className="flex items-center gap-3 text-left hover:text-violet-600 dark:hover:text-violet-400 cursor-pointer"
                      >
                        <ProductImage src={p.imageUrl} alt={p.name} className="h-10 w-10" />
                        <div className="min-w-0">
                          <p className="font-medium truncate max-w-[220px]">{p.name}</p>
                          <p className="text-xs text-slate-500 dark:text-zinc-400">{p.unit}</p>
                        </div>
                      </button>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {p.primaryBarcode}
                      {p.barcodes.length > 1 && (
                        <span className="ml-1.5 text-slate-400">+{p.barcodes.length - 1}</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-slate-600 dark:text-zinc-400">
                      {categoryMap.get(p.categoryId) || 'Uncategorized'}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-slate-500 dark:text-zinc-400">
                      {formatCurrency(p.purchasePrice, currency, locale)}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold">
                      {formatCurrency(p.sellingPrice, currency, locale)}
                    </TableCell>
                    <TableCell className="text-right font-mono font-medium">
                      {p.stock}
                    </TableCell>
                    <TableCell>{getStockBadge(p)}</TableCell>
                    <TableCell className="text-xs text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                      {p.localCreatedAt ? formatDate(p.localCreatedAt) : '—'}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => navigate('product-details', { productId: p.id })}
                          title="View & Edit Details"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => void handleToggleArchive(p)}
                          title={p.archived ? 'Restore product' : 'Archive product'}
                        >
                          {p.archived ? (
                            <ArchiveRestore className="h-4 w-4 text-emerald-600" />
                          ) : (
                            <Archive className="h-4 w-4 text-slate-400" />
                          )}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile Responsive Cards */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-zinc-800">
            {paginated.map((p) => (
              <div
                key={p.id}
                className="p-4 flex items-center justify-between gap-3"
                onClick={() => navigate('product-details', { productId: p.id })}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ProductImage src={p.imageUrl} alt={p.name} className="h-12 w-12" />
                  <div className="min-w-0">
                    <p className="font-medium truncate">{p.name}</p>
                    <p className="text-xs font-mono text-slate-500 dark:text-zinc-400 mt-0.5">
                      {p.primaryBarcode} · {p.stock} {p.unit}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0 space-y-1">
                  <p className="font-mono font-semibold text-sm">
                    {formatCurrency(p.sellingPrice, currency, locale)}
                  </p>
                  <div>{getStockBadge(p)}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
              <span>
                Showing {(currentPage - 1) * PAGE_SIZE + 1}–
                {Math.min(currentPage * PAGE_SIZE, filtered.length)} of {filtered.length}
              </span>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="px-2 font-mono">
                  {currentPage} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
};
