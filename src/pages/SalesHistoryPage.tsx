import React, { useMemo, useState } from 'react';
import { Download, Eye, ReceiptText, Search } from 'lucide-react';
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
import { downloadReceiptPdf } from '@/src/lib/receipt';
import { formatCurrency, formatDateTime } from '@/src/lib/utils';
import type { PaymentMethod, Sale } from '@/src/types';

export const SalesHistoryPage: React.FC = () => {
  const { shop, sales, saleItems, navigate } = useShop();

  const [search, setSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentMethod>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (paymentFilter !== 'all' && s.paymentMethod !== paymentFilter) return false;
      if (dateFrom) {
        if (s.soldAt.slice(0, 10) < dateFrom) return false;
      }
      if (dateTo) {
        if (s.soldAt.slice(0, 10) > dateTo) return false;
      }
      if (q) {
        return (
          s.receiptNumber.toLowerCase().includes(q) ||
          s.deviceName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [sales, search, paymentFilter, dateFrom, dateTo]);

  const statusBadge = (sale: Sale) => {
    if (sale.offlinePending) return <Badge variant="warning">Pending Sync</Badge>;
    if (sale.status === 'fully_returned') return <Badge variant="destructive">Returned</Badge>;
    if (sale.status === 'partially_returned') {
      return <Badge variant="warning">Partial Return</Badge>;
    }
    return <Badge variant="success">Completed</Badge>;
  };

  const currency = shop?.currency || 'NGN';
  const locale = shop?.locale || 'en-NG';

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search receipt number..."
              className="pl-9 font-mono"
            />
          </div>

          <div className="w-40">
            <Select
              value={paymentFilter}
              onValueChange={(v) => setPaymentFilter(v as 'all' | PaymentMethod)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Methods</SelectItem>
                <SelectItem value="cash">Cash</SelectItem>
                <SelectItem value="transfer">Bank Transfer</SelectItem>
                <SelectItem value="pos">POS Terminal</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-38"
            aria-label="From date"
          />
          <Input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-38"
            aria-label="To date"
          />
        </div>

        <Button onClick={() => navigate('pos')}>New Sale</Button>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-2">
            <ReceiptText className="mx-auto h-10 w-10 text-slate-300 dark:text-zinc-700" />
            <p className="font-semibold">No sales transactions found</p>
            <p className="text-sm text-slate-500 dark:text-zinc-400">
              Completed checkout receipts will appear here.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Receipt Number</TableHead>
                <TableHead>Date &amp; Time</TableHead>
                <TableHead className="text-right">Items</TableHead>
                <TableHead>Payment</TableHead>
                <TableHead className="text-right">Total Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((s) => {
                const items = saleItems.filter((si) => si.saleId === s.id);
                return (
                  <TableRow key={s.id}>
                    <TableCell>
                      <button
                        onClick={() => navigate('sale-details', { saleId: s.id })}
                        className="font-mono font-semibold text-violet-700 hover:underline dark:text-violet-400 cursor-pointer"
                      >
                        {s.receiptNumber}
                      </button>
                    </TableCell>
                    <TableCell className="text-xs whitespace-nowrap text-slate-500 dark:text-zinc-400">
                      {formatDateTime(s.soldAt)}
                    </TableCell>
                    <TableCell className="text-right font-mono">{s.itemCount}</TableCell>
                    <TableCell className="text-xs uppercase font-medium">
                      {s.paymentMethod}
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold">
                      {formatCurrency(s.totalAmount, currency, locale)}
                    </TableCell>
                    <TableCell>{statusBadge(s)}</TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => navigate('sale-details', { saleId: s.id })}
                          title="View Sale Details"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => downloadReceiptPdf(s, items, shop)}
                          title="Download PDF Receipt"
                        >
                          <Download className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
      )}
    </div>
  );
};
