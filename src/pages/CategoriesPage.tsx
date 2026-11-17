import React, { useMemo, useState } from 'react';
import { FolderTree, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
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
  createCategory,
  deleteCategory,
  updateCategory,
  updateProductDetails,
} from '@/src/services/shopService';
import type { Category } from '@/src/types';

const COLOR_PRESETS = [
  '#6d28d9',
  '#2563eb',
  '#059669',
  '#d97706',
  '#dc2626',
  '#db2777',
  '#0891b2',
  '#475569',
];

export const CategoriesPage: React.FC = () => {
  const { user, categories, products, refreshLocalCache } = useShop();
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('#6d28d9');
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [reassignToId, setReassignToId] = useState<string>('');
  const [deleting, setDeleting] = useState(false);

  const productCountByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of products) {
      map.set(p.categoryId, (map.get(p.categoryId) || 0) + 1);
    }
    return map;
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return categories.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q)
    );
  }, [categories, search]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setColor('#6d28d9');
    setFormOpen(true);
  };

  const openEdit = (cat: Category) => {
    setEditing(cat);
    setName(cat.name);
    setDescription(cat.description || '');
    setColor(cat.color || '#6d28d9');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!name.trim()) {
      toast.error('Category name is required.');
      return;
    }
    const duplicate = categories.find(
      (c) => c.id !== editing?.id && c.name.toLowerCase() === name.trim().toLowerCase()
    );
    if (duplicate) {
      toast.error(`Category "${duplicate.name}" already exists.`);
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await updateCategory(user.uid, { ...editing, name, description, color });
        toast.success('Category updated');
      } else {
        await createCategory(user.uid, { name, description, color });
        toast.success('Category created');
      }
      await refreshLocalCache();
      setFormOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save category');
    } finally {
      setSaving(false);
    }
  };

  const openDelete = (cat: Category) => {
    setDeleteTarget(cat);
    const other = categories.find((c) => c.id !== cat.id);
    setReassignToId(other?.id || '');
  };

  const handleConfirmDelete = async () => {
    if (!user || !deleteTarget) return;
    const assignedProducts = products.filter((p) => p.categoryId === deleteTarget.id);

    if (assignedProducts.length > 0 && !reassignToId) {
      toast.error('Create or select another category to reassign products first.');
      return;
    }

    setDeleting(true);
    try {
      for (const prod of assignedProducts) {
        await updateProductDetails(user.uid, prod, { categoryId: reassignToId });
      }
      await deleteCategory(user.uid, deleteTarget.id);
      await refreshLocalCache();
      toast.success(
        assignedProducts.length > 0
          ? `Reassigned ${assignedProducts.length} products and deleted category.`
          : 'Category deleted.'
      );
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete category');
    } finally {
      setDeleting(false);
    }
  };

  const assignedToDeleteTarget = deleteTarget
    ? productCountByCategory.get(deleteTarget.id) || 0
    : 0;
  const otherCategories = deleteTarget
    ? categories.filter((c) => c.id !== deleteTarget.id)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search categories..."
            className="pl-9"
          />
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          New Category
        </Button>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <FolderTree className="mx-auto h-10 w-10 text-slate-300 dark:text-zinc-700" />
            <div className="space-y-1">
              <p className="font-semibold">No categories found</p>
              <p className="text-sm text-slate-500 dark:text-zinc-400">
                Organize your provision store items into clear departments like Grains, Dairy, or Beverages.
              </p>
            </div>
            <Button onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Create First Category
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((cat) => {
            const count = productCountByCategory.get(cat.id) || 0;
            return (
              <Card key={cat.id}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-3.5 w-3.5 rounded-sm shrink-0"
                        style={{ backgroundColor: cat.color || '#6d28d9' }}
                      />
                      <CardTitle className="truncate">{cat.name}</CardTitle>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => openEdit(cat)}
                        aria-label={`Edit ${cat.name}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-rose-600 dark:text-rose-400"
                        onClick={() => openDelete(cat)}
                        aria-label={`Delete ${cat.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-slate-500 dark:text-zinc-400 line-clamp-2 min-h-[40px]">
                    {cat.description || 'No description provided.'}
                  </p>
                  <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 text-xs text-slate-500 dark:text-zinc-400 flex items-center justify-between">
                    <span>Assigned products</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-zinc-100">
                      {count}
                    </span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create/Edit Category Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Category' : 'New Category'}</DialogTitle>
            <DialogDescription>
              Categories group products for inventory filtering and sales reports.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cat-name">Category Name *</Label>
              <Input
                id="cat-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Beverages & Dairy"
                maxLength={80}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-desc">Description</Label>
              <Textarea
                id="cat-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional notes about items in this category..."
                maxLength={240}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Color Tag</Label>
              <div className="flex flex-wrap gap-2">
                {COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setColor(preset)}
                    className={`h-7 w-7 rounded-lg border-2 cursor-pointer transition-transform ${
                      color === preset
                        ? 'border-slate-900 dark:border-white scale-110'
                        : 'border-transparent'
                    }`}
                    style={{ backgroundColor: preset }}
                    aria-label={`Select color ${preset}`}
                  />
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Category'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete & Reassign Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Category &ldquo;{deleteTarget?.name}&rdquo;</DialogTitle>
            <DialogDescription>
              {assignedToDeleteTarget > 0
                ? `This category currently contains ${assignedToDeleteTarget} product(s). Reassign them to another category before deleting.`
                : 'This category has no products and can be removed safely.'}
            </DialogDescription>
          </DialogHeader>

          {assignedToDeleteTarget > 0 && (
            <div className="space-y-2">
              {otherCategories.length === 0 ? (
                <p className="text-sm text-rose-600 dark:text-rose-400">
                  No other categories exist. Create another category first before deleting this one.
                </p>
              ) : (
                <div className="space-y-1.5">
                  <Label>Reassign {assignedToDeleteTarget} product(s) to</Label>
                  <Select value={reassignToId} onValueChange={setReassignToId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose target category" />
                    </SelectTrigger>
                    <SelectContent>
                      {otherCategories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={
                deleting || (assignedToDeleteTarget > 0 && otherCategories.length === 0)
              }
              onClick={() => void handleConfirmDelete()}
            >
              {deleting ? 'Processing...' : 'Confirm Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
