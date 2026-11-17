/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Loader2, LogOut, MailWarning, ShieldAlert } from 'lucide-react';
import { Toaster } from 'sonner';
import { AuthScreen } from '@/src/components/shared/AuthScreen';
import { ErrorBoundary } from '@/src/components/shared/ErrorBoundary';
import { Button } from '@/src/components/ui/button';
import { Card, CardContent } from '@/src/components/ui/card';
import { ShopProvider, useShop } from '@/src/contexts/ShopContext';
import { AppLayout } from '@/src/layouts/AppLayout';
import { AddProductPage } from '@/src/pages/AddProductPage';
import { CategoriesPage } from '@/src/pages/CategoriesPage';
import { DashboardPage } from '@/src/pages/DashboardPage';
import { DeviceSyncPage } from '@/src/pages/DeviceSyncPage';
import { InventoryPage } from '@/src/pages/InventoryPage';
import { POSPage } from '@/src/pages/POSPage';
import { ProductDetailsPage } from '@/src/pages/ProductDetailsPage';
import { ProductsPage } from '@/src/pages/ProductsPage';
import { PurchasesPage } from '@/src/pages/PurchasesPage';
import { ReportsPage } from '@/src/pages/ReportsPage';
import { ReturnsPage } from '@/src/pages/ReturnsPage';
import { SaleDetailsPage } from '@/src/pages/SaleDetailsPage';
import { SalesHistoryPage } from '@/src/pages/SalesHistoryPage';
import { SettingsPage } from '@/src/pages/SettingsPage';
import { StockHistoryPage } from '@/src/pages/StockHistoryPage';
import { SuppliersPage } from '@/src/pages/SuppliersPage';

const ShopRouter: React.FC = () => {
  const {
    user,
    authReady,
    dataLoading,
    isDeviceRevoked,
    shop,
    products,
    activePage,
    theme,
    signOut,
  } = useShop();

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage />;
      case 'pos':
        return <POSPage />;
      case 'products':
        return <ProductsPage />;
      case 'add-product':
        return <AddProductPage />;
      case 'product-details':
        return <ProductDetailsPage />;
      case 'inventory':
        return <InventoryPage />;
      case 'stock-history':
        return <StockHistoryPage />;
      case 'purchases':
        return <PurchasesPage />;
      case 'sales-history':
        return <SalesHistoryPage />;
      case 'sale-details':
        return <SaleDetailsPage />;
      case 'returns':
        return <ReturnsPage />;
      case 'reports':
        return <ReportsPage />;
      case 'categories':
        return <CategoriesPage />;
      case 'suppliers':
        return <SuppliersPage />;
      case 'settings':
        return <SettingsPage />;
      case 'device-sync':
        return <DeviceSyncPage />;
      default:
        return <DashboardPage />;
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-zinc-950 gap-3">
        <Loader2 className="h-7 w-7 animate-spin text-violet-600 dark:text-violet-400" />
        <p className="text-sm font-medium text-slate-600 dark:text-zinc-400">
          Starting ShopFlow...
        </p>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  if (!user.emailVerified) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-zinc-950 p-4">
        <Card className="w-full max-w-md">
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center gap-3 text-amber-600 dark:text-amber-400">
              <MailWarning className="h-6 w-6 shrink-0" />
              <h2 className="text-lg font-semibold text-slate-900 dark:text-zinc-100">
                Email Verification Required
              </h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-zinc-400">
              ShopFlow requires a verified Google email address ({user.email}) before accessing your store database.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button onClick={() => window.location.reload()}>
                Check Verification Status
              </Button>
              <Button variant="outline" onClick={() => void signOut()}>
                <LogOut className="h-4 w-4" />
                Sign Out
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isDeviceRevoked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-zinc-950 p-4">
        <Card className="w-full max-w-md">
          <CardContent className="p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <ShieldAlert className="h-6 w-6 shrink-0" />
              <h2 className="text-lg font-semibold text-slate-900 dark:text-zinc-100">
                Device Access Revoked
              </h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-zinc-400">
              This device has been revoked from your ShopFlow store in Device &amp; Sync settings. To restore access, authorize it from another active owner device or sign out.
            </p>
            <div className="pt-2">
              <Button variant="outline" onClick={() => void signOut()}>
                <LogOut className="h-4 w-4" />
                Sign Out
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (dataLoading && products.length === 0 && !shop) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-zinc-950 gap-3">
        <Loader2 className="h-7 w-7 animate-spin text-violet-600 dark:text-violet-400" />
        <p className="text-sm font-medium text-slate-600 dark:text-zinc-400">
          Loading store workspace...
        </p>
      </div>
    );
  }

  return (
    <>
      <Toaster richColors position="top-right" theme={theme} />
      <AppLayout>{renderPage()}</AppLayout>
    </>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ShopProvider>
        <ShopRouter />
      </ShopProvider>
    </ErrorBoundary>
  );
}
