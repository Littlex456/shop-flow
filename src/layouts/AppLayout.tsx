import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Boxes,
  ChevronLeft,
  ChevronRight,
  FolderTree,
  History,
  Laptop,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  PlusCircle,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  ScanBarcode,
  Settings,
  ShoppingBag,
  Sun,
  Truck,
  WifiOff,
  X,
} from 'lucide-react';
import { PWAInstallButton } from '@/src/components/shared/PWAInstallButton';
import { Button } from '@/src/components/ui/button';
import { useShop } from '@/src/contexts/ShopContext';
import { cn } from '@/src/lib/utils';
import type { PageRoute } from '@/src/types';

interface NavItem {
  id: PageRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'Operations' | 'Catalog' | 'Supply & Ledger' | 'System';
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'Operations' },
  { id: 'pos', label: 'Point of Sale', icon: ScanBarcode, group: 'Operations' },
  { id: 'sales-history', label: 'Sales History', icon: ReceiptText, group: 'Operations' },
  { id: 'returns', label: 'Returns', icon: RotateCcw, group: 'Operations' },

  { id: 'products', label: 'Products', icon: Package, group: 'Catalog' },
  { id: 'add-product', label: 'Add Product', icon: PlusCircle, group: 'Catalog' },
  { id: 'inventory', label: 'Inventory', icon: Boxes, group: 'Catalog' },
  { id: 'stock-history', label: 'Stock History', icon: History, group: 'Catalog' },
  { id: 'categories', label: 'Categories', icon: FolderTree, group: 'Catalog' },

  { id: 'purchases', label: 'Purchases', icon: ShoppingBag, group: 'Supply & Ledger' },
  { id: 'suppliers', label: 'Suppliers', icon: Truck, group: 'Supply & Ledger' },
  { id: 'reports', label: 'Reports', icon: BarChart3, group: 'Supply & Ledger' },

  { id: 'device-sync', label: 'Device & Sync', icon: ArrowLeftRight, group: 'System' },
  { id: 'settings', label: 'Settings', icon: Settings, group: 'System' },
];

const PAGE_TITLES: Record<PageRoute, string> = {
  dashboard: 'Dashboard',
  pos: 'Point of Sale',
  products: 'Products',
  'add-product': 'Add Product',
  'product-details': 'Product Details',
  inventory: 'Inventory',
  'stock-history': 'Stock History',
  purchases: 'Purchases',
  'sales-history': 'Sales History',
  'sale-details': 'Sale Details',
  returns: 'Returns & Refunds',
  reports: 'Business Reports',
  categories: 'Categories',
  suppliers: 'Suppliers',
  settings: 'Settings',
  'device-sync': 'Device & Sync',
};

export const AppLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    user,
    shop,
    products,
    pendingQueue,
    syncConflicts,
    isOnline,
    isSyncing,
    theme,
    setTheme,
    activePage,
    navigate,
    signOut,
    syncNow,
  } = useShop();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);

  const alerts = useMemo(() => {
    const activeProducts = products.filter((p) => !p.archived);
    const outOfStock = activeProducts.filter((p) => p.stock <= 0);
    const lowStock = activeProducts.filter(
      (p) => p.stock > 0 && p.stock <= p.minStockThreshold
    );
    const openConflicts = syncConflicts.filter((c) => !c.resolved);
    const expiringSoon = activeProducts.filter((p) => {
      if (!p.expiryDate) return false;
      const diffDays =
        (new Date(p.expiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24);
      return diffDays <= 14;
    });
    return {
      outOfStock,
      lowStock,
      openConflicts,
      expiringSoon,
      totalCount:
        outOfStock.length + lowStock.length + openConflicts.length + expiringSoon.length,
    };
  }, [products, syncConflicts]);

  const cycleTheme = () => {
    const next = theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light';
    setTheme(next);
  };

  const handleNavClick = (page: PageRoute) => {
    navigate(page);
    setMobileDrawerOpen(false);
  };

  const groups: Array<NavItem['group']> = [
    'Operations',
    'Catalog',
    'Supply & Ledger',
    'System',
  ];

  const renderSidebarLinks = (isMobile = false) => (
    <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
      {groups.map((group) => (
        <div key={group} className="space-y-1">
          {(!collapsed || isMobile) && (
            <p className="px-2.5 pb-1 text-[11px] font-semibold text-slate-400 dark:text-zinc-500">
              {group}
            </p>
          )}
          {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
            const Icon = item.icon;
            const isActive =
              activePage === item.id ||
              (item.id === 'products' && activePage === 'product-details') ||
              (item.id === 'sales-history' && activePage === 'sale-details');

            return (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                title={collapsed && !isMobile ? item.label : undefined}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                  isActive
                    ? 'bg-violet-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100',
                  collapsed && !isMobile && 'justify-center px-2'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden lg:flex flex-col border-r border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 transition-all duration-200 shrink-0 sticky top-0 h-screen',
          collapsed ? 'w-[72px]' : 'w-[248px]'
        )}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-200 px-3 dark:border-zinc-800">
          <button
            onClick={() => navigate('dashboard')}
            className="flex items-center gap-2.5 min-w-0 cursor-pointer"
          >
            <img
              src={
                shop?.shopLogo ||
                '/src/assets/images/shopflow_store_logo_1794915409340.jpg'
              }
              alt="ShopFlow"
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-lg object-cover border border-slate-200 dark:border-zinc-700 shrink-0"
            />
            {!collapsed && (
              <span className="font-display text-base font-bold tracking-tight truncate">
                {shop?.shopName || 'ShopFlow'}
              </span>
            )}
          </button>
          <button
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        {renderSidebarLinks(false)}

        <div className="border-t border-slate-200 p-3 dark:border-zinc-800 space-y-2">
          {!collapsed && (
            <div className="px-2 py-1">
              <p className="text-xs font-medium text-slate-900 dark:text-zinc-100 truncate">
                {user?.displayName || 'Shop Owner'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                {user?.email}
              </p>
            </div>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void signOut()}
            className={cn('w-full justify-start text-rose-600 dark:text-rose-400', collapsed && 'justify-center px-0')}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </Button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white dark:bg-zinc-900 border-r border-slate-200 dark:border-zinc-800 h-full">
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4 dark:border-zinc-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={
                    shop?.shopLogo ||
                    '/src/assets/images/shopflow_store_logo_1794915409340.jpg'
                  }
                  alt="ShopFlow"
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 rounded-lg object-cover border border-slate-200 dark:border-zinc-700 shrink-0"
                />
                <span className="font-display text-base font-bold truncate">
                  {shop?.shopName || 'ShopFlow'}
                </span>
              </div>
              <button
                onClick={() => setMobileDrawerOpen(false)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {renderSidebarLinks(true)}

            <div className="border-t border-slate-200 p-4 dark:border-zinc-800 space-y-3">
              <div className="text-xs">
                <p className="font-medium truncate">{user?.displayName || 'Shop Owner'}</p>
                <p className="text-slate-500 dark:text-zinc-400 truncate">{user?.email}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="w-full text-rose-600 dark:text-rose-400"
                onClick={() => void signOut()}
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </Button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 backdrop-blur-md px-4 lg:px-6 dark:border-zinc-800 dark:bg-zinc-900/95">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden -ml-1.5 flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-base sm:text-lg font-bold tracking-tight truncate">
              {PAGE_TITLES[activePage]}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isOnline && (
              <button
                onClick={() => navigate('device-sync')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-100 px-2.5 py-1.5 text-xs font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300 cursor-pointer"
              >
                <WifiOff className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Offline Mode</span>
                {pendingQueue.length > 0 && (
                  <span className="font-mono">({pendingQueue.length})</span>
                )}
              </button>
            )}

            {isOnline && pendingQueue.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void syncNow()}
                disabled={isSyncing}
                className="text-violet-700 border-violet-200 dark:text-violet-300 dark:border-violet-800"
              >
                <RefreshCw className={cn('h-3.5 w-3.5', isSyncing && 'animate-spin')} />
                <span>Sync ({pendingQueue.length})</span>
              </Button>
            )}

            <PWAInstallButton compact />

            <Button
              variant="ghost"
              size="icon"
              onClick={cycleTheme}
              title={`Theme: ${theme}`}
              aria-label="Switch appearance theme"
            >
              {theme === 'dark' ? (
                <Moon className="h-4 w-4" />
              ) : theme === 'light' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Laptop className="h-4 w-4" />
              )}
            </Button>

            {/* Notifications popover */}
            <div className="relative">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setAlertsOpen((o) => !o)}
                aria-label="Store alerts"
              >
                <Bell className="h-4 w-4" />
                {alerts.totalCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                    {alerts.totalCount > 99 ? '99+' : alerts.totalCount}
                  </span>
                )}
              </Button>

              {alertsOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setAlertsOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 z-50 w-80 rounded-xl border border-slate-200 bg-white p-4 shadow-xl dark:border-zinc-800 dark:bg-zinc-900 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold">Store Alerts</p>
                      <span className="text-xs text-slate-500 dark:text-zinc-400">
                        {alerts.totalCount} active
                      </span>
                    </div>

                    {alerts.totalCount === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-zinc-400 py-3">
                        All stock levels and device sync checks look healthy.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
                        {alerts.openConflicts.length > 0 && (
                          <button
                            onClick={() => {
                              setAlertsOpen(false);
                              navigate('device-sync');
                            }}
                            className="w-full text-left rounded-lg bg-amber-50 p-2.5 text-amber-900 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-200 cursor-pointer"
                          >
                            <p className="font-semibold flex items-center gap-1.5">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              {alerts.openConflicts.length} Sync Conflict(s)
                            </p>
                            <p className="mt-0.5 opacity-80">
                              Tap to review offline stock reconciliation.
                            </p>
                          </button>
                        )}
                        {alerts.outOfStock.length > 0 && (
                          <button
                            onClick={() => {
                              setAlertsOpen(false);
                              navigate('inventory');
                            }}
                            className="w-full text-left rounded-lg bg-rose-50 p-2.5 text-rose-900 hover:bg-rose-100 dark:bg-rose-950/60 dark:text-rose-200 cursor-pointer"
                          >
                            <p className="font-semibold">
                              {alerts.outOfStock.length} Out-of-Stock Product(s)
                            </p>
                            <p className="mt-0.5 opacity-80 truncate">
                              {alerts.outOfStock.map((p) => p.name).join(', ')}
                            </p>
                          </button>
                        )}
                        {alerts.lowStock.length > 0 && (
                          <button
                            onClick={() => {
                              setAlertsOpen(false);
                              navigate('inventory');
                            }}
                            className="w-full text-left rounded-lg bg-amber-50 p-2.5 text-amber-900 hover:bg-amber-100 dark:bg-amber-950/60 dark:text-amber-200 cursor-pointer"
                          >
                            <p className="font-semibold">
                              {alerts.lowStock.length} Low-Stock Product(s)
                            </p>
                            <p className="mt-0.5 opacity-80 truncate">
                              {alerts.lowStock.map((p) => p.name).join(', ')}
                            </p>
                          </button>
                        )}
                        {alerts.expiringSoon.length > 0 && (
                          <button
                            onClick={() => {
                              setAlertsOpen(false);
                              navigate('inventory');
                            }}
                            className="w-full text-left rounded-lg bg-slate-100 p-2.5 text-slate-800 hover:bg-slate-200 dark:bg-zinc-800 dark:text-zinc-200 cursor-pointer"
                          >
                            <p className="font-semibold">
                              {alerts.expiringSoon.length} Expiring Within 14 Days
                            </p>
                            <p className="mt-0.5 opacity-80 truncate">
                              {alerts.expiringSoon.map((p) => p.name).join(', ')}
                            </p>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {activePage !== 'pos' && (
              <Button
                size="sm"
                onClick={() => navigate('pos')}
                className="hidden sm:inline-flex"
              >
                <ScanBarcode className="h-4 w-4" />
                <span>Open POS</span>
              </Button>
            )}
          </div>
        </header>

        {/* Main Scrollable Viewport */}
        <main className="flex-1 p-4 lg:p-6 pb-20 lg:pb-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>

        {/* Mobile Bottom Thumb-Zone Navigation (4 core routes) */}
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-900/95 pb-safe">
          <div className="grid grid-cols-4 h-14 items-center">
            {[
              { id: 'dashboard' as PageRoute, label: 'Home', icon: LayoutDashboard },
              { id: 'pos' as PageRoute, label: 'POS', icon: ScanBarcode },
              { id: 'products' as PageRoute, label: 'Products', icon: Package },
              { id: 'inventory' as PageRoute, label: 'Inventory', icon: Boxes },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activePage === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => navigate(tab.id)}
                  className={cn(
                    'flex flex-col items-center justify-center h-full gap-0.5 text-[11px] font-medium',
                    active
                      ? 'text-violet-600 dark:text-violet-400'
                      : 'text-slate-500 dark:text-zinc-400'
                  )}
                >
                  <Icon className="h-5 w-5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
};
