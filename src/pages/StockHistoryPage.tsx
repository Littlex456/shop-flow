import React, { useMemo, useState } from 'react';
import { History, Search } from 'lucide-react';
import { Badge } from '@/src/components/ui/badge';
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
import { formatDateTime } from '@/src/lib/utils';
import type { StockMovementType } from '@/src/types';

export const StockHistoryPage: React.FC = () => {
  const { stockMovements, navigate } = useShop();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | StockMovementType>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stockMovements.filter((m) => {
      if (typeFilter !== 'all' && m.type !== typeFilter) return false;
      if (q) {
        return (
          m.productName.toLowerCase().includes(q) ||
          m.reason.toLowerCase().includes(q) ||
          m.deviceName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [stockMovements, search, typeFilter]);

  const typeBadge = (type: StockMovementType) => {
    switch (type) {
      case 'sale':
        return <Badge variant="default">Sale</Badge>;
      case 'purchase':
        return <Badge variant="success">Purchase</Badge>;
      case 'initial':
        return <Badge variant="secondary">Initial</Badge>;
      case 'return_resalable':
        return <Badge variant="success">Return (Resalable)</Badge>;
      case 'return_damaged':
      case 'damaged':
      case 'expired':
        return <Badge variant="destructive">{type.replace('_', ' ')}</Badge>;
      default:
        return <Badge variant="warning">Adjustment</Badge>;
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product, reason, or device..."
            className="pl-9"
          />
        </div>

        <div className="w-52">
          <Select
            value={typeFilter}
            onValueChange={(v) => setTypeFilter(v as 'all' | StockMovementType)}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Movement Types</SelectItem>
              <SelectItem value="initial">Initial Stock</SelectItem>
              <SelectItem value="sale">POS Sales</SelectItem>
              <SelectItem value="purchase">Purchases</SelectItem>
              <SelectItem value="adjustment">Manual Adjustments</SelectItem>
              <SelectItem value="damaged">Damaged Write-offs</SelectItem>
              <SelectItem value="expired">Expired Write-offs</SelectItem>
              <SelectItem value="return_resalable">Resalable Returns</SelectItem>
              <SelectItem value="return_damaged">Damaged Returns</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-2">
            <History className="mx-auto h-10 w-10 text-slate-300 dark:text-zinc-700" />
            <p className="font-semibold">No stock movements found</p>
            <p className="text-sm text-slate-500 dark:text-zinc-400">
              Every product registration, sale, purchase receipt, return, and stock adjustment appears here.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date &amp; Time</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Movement</TableHead>
                <TableHead className="text-right">Before</TableHead>
                <TableHead className="text-right">Changed</TableHead>
                <TableHead className="text-right">After</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Device</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="text-xs whitespace-nowrap text-slate-500 dark:text-zinc-400">
                    {formatDateTime(m.occurredAt)}
                  </TableCell>
                  <TableCell>
                    <button
                      onClick={() => navigate('product-details', { productId: m.productId })}
                      className="font-medium hover:text-violet-600 dark:hover:text-violet-400 text-left cursor-pointer"
                    >
                      {m.productName}
                    </button>
                  </TableCell>
                  <TableCell>{typeBadge(m.type)}</TableCell>
                  <TableCell className="text-right font-mono text-slate-500">
                    {m.quantityBefore}
                  </TableCell>
                  <TableCell
                    className={`text-right font-mono font-semibold ${
                      m.quantityChanged > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : m.quantityChanged < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-500'
                    }`}
                  >
                    {m.quantityChanged > 0 ? `+${m.quantityChanged}` : m.quantityChanged}
                  </TableCell>
                  <TableCell className="text-right font-mono font-medium">
                    {m.quantityAfter}
                  </TableCell>
                  <TableCell className="text-xs text-slate-600 dark:text-zinc-400 max-w-[240px]">
                    <span className="line-clamp-2">{m.reason}</span>
                    {m.referenceType === 'sale' && m.referenceId && (
                      <button
                        onClick={() => navigate('sale-details', { saleId: m.referenceId })}
                        className="block text-violet-600 hover:underline dark:text-violet-400 mt-0.5 cursor-pointer"
                      >
                        View Sale
                      </button>
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                    {m.deviceName}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
};
