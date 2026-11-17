import React, { useEffect, useState } from 'react';
import { ImagePlus, Laptop, Moon, Save, Sun } from 'lucide-react';
import { toast } from 'sonner';
import { PWAInstallButton } from '@/src/components/shared/PWAInstallButton';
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
import { Switch } from '@/src/components/ui/switch';
import { Textarea } from '@/src/components/ui/textarea';
import { useShop } from '@/src/contexts/ShopContext';
import { compressImageFile } from '@/src/lib/utils';
import { updateShopSettings } from '@/src/services/shopService';
import type { PaymentMethod, ThemeMode } from '@/src/types';

export const SettingsPage: React.FC = () => {
  const { user, shop, theme, setTheme, refreshLocalCache } = useShop();

  const [shopName, setShopName] = useState(shop?.shopName || 'ShopFlow Provision Store');
  const [shopLogo, setShopLogo] = useState(shop?.shopLogo || '');
  const [phone, setPhone] = useState(shop?.phone || '');
  const [email, setEmail] = useState(shop?.email || user?.email || '');
  const [address, setAddress] = useState(shop?.address || '');
  const [currency, setCurrency] = useState(shop?.currency || 'NGN');
  const [locale, setLocale] = useState(shop?.locale || 'en-NG');
  const [businessInfo, setBusinessInfo] = useState(shop?.businessInfo || '');
  const [receiptFooter, setReceiptFooter] = useState(
    shop?.receiptFooter || 'Thank you for shopping with us!'
  );
  const [lowStockDefault, setLowStockDefault] = useState(
    String(shop?.lowStockDefault ?? 5)
  );
  const [defaultPaymentMethod, setDefaultPaymentMethod] = useState<PaymentMethod>(
    shop?.defaultPaymentMethod || 'cash'
  );
  const [scannerBeep, setScannerBeep] = useState(shop?.scannerBeep ?? true);
  const [autoFocusScanner, setAutoFocusScanner] = useState(
    shop?.autoFocusScanner ?? true
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!shop) return;
    setShopName(shop.shopName);
    setShopLogo(shop.shopLogo || '');
    setPhone(shop.phone || '');
    setEmail(shop.email || '');
    setAddress(shop.address || '');
    setCurrency(shop.currency || 'NGN');
    setLocale(shop.locale || 'en-NG');
    setBusinessInfo(shop.businessInfo || '');
    setReceiptFooter(shop.receiptFooter || '');
    setLowStockDefault(String(shop.lowStockDefault ?? 5));
    setDefaultPaymentMethod(shop.defaultPaymentMethod || 'cash');
    setScannerBeep(shop.scannerBeep ?? true);
    setAutoFocusScanner(shop.autoFocusScanner ?? true);
  }, [shop]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 200, 0.78);
      setShopLogo(compressed);
      toast.success('Shop logo updated (save settings to sync)');
    } catch {
      toast.error('Failed to process logo image');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !shopName.trim()) {
      toast.error('Shop name is required.');
      return;
    }
    setSaving(true);
    try {
      await updateShopSettings(user.uid, {
        shopName,
        shopLogo,
        phone,
        email,
        address,
        currency,
        locale,
        businessInfo,
        receiptFooter,
        lowStockDefault: Math.max(0, Number(lowStockDefault) || 5),
        defaultPaymentMethod,
        scannerBeep,
        autoFocusScanner,
        theme,
      });
      await refreshLocalCache();
      toast.success('Shop & application settings saved');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSave(e)} className="max-w-4xl mx-auto space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Shop Profile &amp; Receipt Branding</CardTitle>
          <CardDescription>
            Shared across all connected devices and printed on customer digital PDF receipts.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <img
              src={
                shopLogo ||
                '/src/assets/images/shopflow_store_logo_1794915409340.jpg'
              }
              alt="Shop Logo"
              referrerPolicy="no-referrer"
              className="h-20 w-20 rounded-xl object-cover border border-slate-200 dark:border-zinc-800"
            />
            <div className="space-y-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:bg-zinc-800">
                <ImagePlus className="h-4 w-4" />
                Upload Store Logo
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleLogoUpload(e)}
                  className="hidden"
                />
              </label>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Automatically compressed for offline &amp; PDF receipt embedding.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="shop-name">Shop Name *</Label>
              <Input
                id="shop-name"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="shop-phone">Phone Number</Label>
              <Input
                id="shop-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+234 800 000 0000"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="shop-email">Business Email</Label>
              <Input
                id="shop-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Currency &amp; Locale</Label>
              <Select
                value={currency}
                onValueChange={(c) => {
                  setCurrency(c);
                  setLocale(
                    c === 'NGN'
                      ? 'en-NG'
                      : c === 'GBP'
                        ? 'en-GB'
                        : c === 'GHS'
                          ? 'en-GH'
                          : 'en-US'
                  );
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NGN">Nigerian Naira (₦ NGN)</SelectItem>
                  <SelectItem value="USD">US Dollar ($ USD)</SelectItem>
                  <SelectItem value="GBP">British Pound (£ GBP)</SelectItem>
                  <SelectItem value="GHS">Ghanaian Cedi (₵ GHS)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="shop-address">Store Address</Label>
              <Input
                id="shop-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Shop address displayed on receipts"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="biz-info">Business Info / Tagline</Label>
              <Input
                id="biz-info"
                value={businessInfo}
                onChange={(e) => setBusinessInfo(e.target.value)}
                placeholder="e.g. RC No / General Provisions"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rec-footer">Receipt Thank-You Message</Label>
              <Textarea
                id="rec-footer"
                value={receiptFooter}
                onChange={(e) => setReceiptFooter(e.target.value)}
                className="min-h-[40px]"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Appearance &amp; POS Preferences</CardTitle>
          <CardDescription>
            Configure theme mode, default payment method, scanner behavior, and PWA installation.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-2">
            <Label>Appearance Theme</Label>
            <div className="grid grid-cols-3 gap-3 max-w-md">
              {[
                { id: 'light' as ThemeMode, label: 'Light', icon: Sun },
                { id: 'dark' as ThemeMode, label: 'Dark', icon: Moon },
                { id: 'system' as ThemeMode, label: 'System', icon: Laptop },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTheme(opt.id)}
                    className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-medium cursor-pointer transition-colors ${
                      active
                        ? 'border-violet-600 bg-violet-50 text-violet-700 dark:border-violet-500 dark:bg-violet-950/60 dark:text-violet-300'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-zinc-800 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Default Payment Method</Label>
              <Select
                value={defaultPaymentMethod}
                onValueChange={(v) => setDefaultPaymentMethod(v as PaymentMethod)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="transfer">Bank Transfer</SelectItem>
                  <SelectItem value="pos">POS Terminal</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="low-stock-def">Default Low-Stock Alert Threshold</Label>
              <Input
                id="low-stock-def"
                type="number"
                min="0"
                value={lowStockDefault}
                onChange={(e) => setLowStockDefault(e.target.value)}
                className="font-mono"
              />
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-zinc-800">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Scanner Audio Feedback</p>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Play confirmation beep on successful barcode scans.
                </p>
              </div>
              <Switch checked={scannerBeep} onCheckedChange={setScannerBeep} />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Auto-Focus Barcode Input</p>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Keep scanner field ready for USB keyboard-wedge barcode readers.
                </p>
              </div>
              <Switch
                checked={autoFocusScanner}
                onCheckedChange={setAutoFocusScanner}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-zinc-800">
            <PWAInstallButton />
            <Button type="submit" disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Settings'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
};
