import React, { useMemo, useState } from 'react';
import { Archive, ArchiveRestore, Eye, Mail, MapPin, Pencil, Phone, Plus, Search, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/src/components/ui/badge';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/src/components/ui/card';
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
import { Textarea } from '@/src/components/ui/textarea';
import { useShop } from '@/src/contexts/ShopContext';
import { formatCurrency, formatDate } from '@/src/lib/utils';
import { createSupplier, updateSupplier } from '@/src/services/shopService';
import type { Supplier } from '@/src/types';

export const SuppliersPage: React.FC = () => {
  const { user, shop, suppliers, purchases, refreshLocalCache } = useShop();

  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [historyTarget, setHistoryTarget] = useState<Supplier | null>(null);

  const purchaseStats = useMemo(() => {
    const map = new Map<string, { count: number; total: number }>();
    for (const p of purchases) {
      if (p.status === 'cancelled') continue;
      const cur = map.get(p.supplierId) || { count: 0, total: 0 };
      cur.count += 1;
      cur.total += p.totalAmount;
      map.set(p.supplierId, cur);
    }
    return map;
  }, [purchases]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suppliers.filter((s) => {
      if (!showArchived && s.archived) return false;
      if (q) {
        return (
          s.name.toLowerCase().includes(q) ||
          (s.phone || '').toLowerCase().includes(q) ||
          (s.email || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [suppliers, search, showArchived]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setNotes('');
    setFormOpen(true);
  };

  const openEdit = (s: Supplier) => {
    setEditing(s);
    setName(s.name);
    setPhone(s.phone || '');
    setEmail(s.email || '');
    setAddress(s.address || '');
    setNotes(s.notes || '');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim()) {
      toast.error('Supplier name is required.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await updateSupplier(user.uid, {
          ...editing,
          name,
          phone,
          email,
          address,
          notes,
        });
        toast.success('Supplier updated');
      } else {
        await createSupplier(user.uid, { name, phone, email, address, notes });
        toast.success('Supplier added');
      }
      await refreshLocalCache();
      setFormOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save supplier');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleArchive = async (s: Supplier) => {
    if (!user) return;
    try {
      await updateSupplier(user.uid, { ...s, archived: !s.archived });
      await refreshLocalCache();
      toast.success(s.archived ? 'Supplier restored' : 'Supplier archived');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const currency = shop?.currency || 'NGN';
  const locale = shop?.locale || 'en-NG';
  const historyPurchases = historyTarget
    ? purchases.filter((p) => p.supplierId === historyTarget.id)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search suppliers..."
              className="pl-9"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowArchived((v) => !v)}
          >
            {showArchived ? 'Hide Archived' : 'Show Archived'}
          </Button>
        </div>

        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Add Supplier
        </Button>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <Truck className="mx-auto h-10 w-10 text-slate-300 dark:text-zinc-700" />
            <div className="space-y-1">
              <p className="font-semibold">No suppliers found</p>
              <p className="text-sm text-slate-500 dark:text-zinc-400">
                Save your wholesale vendors and distributors to track restock orders and costs.
              </p>
            </div>
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add First Supplier
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((s) => {
            const stat = purchaseStats.get(s.id) || { count: 0, total: 0 };
            return (
              <Card key={s.id}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">{s.name}</CardTitle>
                      {s.archived && <Badge variant="secondary" className="mt-1">Archived</Badge>}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => setHistoryTarget(s)}
                        title="Purchase History"
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => openEdit(s)}
                        title="Edit Supplier"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => void handleToggleArchive(s)}
                        title={s.archived ? 'Restore' : 'Archive'}
                      >
                        {s.archived ? (
                          <ArchiveRestore className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <Archive className="h-4 w-4 text-slate-400" />
                        )}
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2.5 text-sm">
                  {s.phone && (
                    <p className="flex items-center gap-2 text-slate-600 dark:text-zinc-400">
                      <Phone className="h-3.5 w-3.5 shrink-0" />
                      <span>{s.phone}</span>
                    </p>
                  )}
                  {s.email && (
                    <p className="flex items-center gap-2 text-slate-600 dark:text-zinc-400 truncate">
                      <Mail className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{s.email}</span>
                    </p>
                  )}
                  {s.address && (
                    <p className="flex items-start gap-2 text-slate-600 dark:text-zinc-400 text-xs">
                      <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                      <span>{s.address}</span>
                    </p>
                  )}
                  {s.notes && (
                    <p className="text-xs text-slate-500 dark:text-zinc-400 line-clamp-2">
                      {s.notes}
                    </p>
                  )}

                  <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-zinc-400">
                      {stat.count} purchase order(s)
                    </span>
                    <span className="font-mono font-semibold">
                      {formatCurrency(stat.total, currency, locale)}
                    </span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add/Edit Supplier Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Supplier' : 'Add Supplier'}</DialogTitle>
            <DialogDescription>
              Keep vendor contact details and payment notes organized.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Supplier Name *</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Oke-Arin Provision Distributors"
                required
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Phone</Label>
                <Input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+234 800 000 0000"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Email</Label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="sales@supplier.ng"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Address</Label>
              <Input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Market or warehouse address"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Notes</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Delivery days, bank details, credit terms..."
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Supplier'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Supplier Purchase History Dialog */}
      <Dialog open={!!historyTarget} onOpenChange={(open) => !open && setHistoryTarget(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{historyTarget?.name} — Purchase History</DialogTitle>
            <DialogDescription>
              All recorded restock orders from this supplier.
            </DialogDescription>
          </DialogHeader>
          {historyPurchases.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-zinc-400 py-4">
              No purchase orders recorded with this supplier yet.
            </p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {historyPurchases.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-sm dark:border-zinc-800"
                >
                  <div>
                    <p className="font-mono font-semibold">{p.purchaseNumber}</p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      {formatDate(p.purchasedAt)} · {p.itemCount} items
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono font-semibold">
                      {formatCurrency(p.totalAmount, currency, locale)}
                    </p>
                    <Badge
                      variant={
                        p.status === 'received'
                          ? 'success'
                          : p.status === 'pending'
                            ? 'warning'
                            : 'secondary'
                      }
                    >
                      {p.status}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};
