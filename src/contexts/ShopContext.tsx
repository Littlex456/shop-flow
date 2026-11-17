import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { toast } from 'sonner';
import { useOnlineStatus } from '@/src/hooks/useOnlineStatus';
import { useTheme } from '@/src/hooks/useTheme';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import {
  idbGetAll,
  idbPut,
  idbReplaceAll,
} from '@/src/lib/indexeddb';
import {
  getDeviceDefaultName,
  getOrCreateDeviceId,
} from '@/src/lib/utils';
import {
  ensureShopInitialized,
  processSyncQueue,
} from '@/src/services/shopService';
import type {
  Category,
  DeviceRecord,
  Expense,
  OfflineQueueItem,
  PageRoute,
  Product,
  Purchase,
  PurchaseItem,
  ReturnItem,
  ReturnRecord,
  Sale,
  SaleItem,
  ShopSettings,
  StockMovement,
  Supplier,
  SyncConflict,
  ThemeMode,
} from '@/src/types';

function toIsoString(val: unknown, fallback?: string): string {
  if (typeof val === 'string' && val) return val;
  if (val && typeof val === 'object' && 'toDate' in val) {
    try {
      return (val as Timestamp).toDate().toISOString();
    } catch {
      return fallback || new Date().toISOString();
    }
  }
  return fallback || new Date().toISOString();
}

interface ShopContextValue {
  user: User | null;
  authReady: boolean;
  dataLoading: boolean;
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncAt: string | null;
  deviceId: string;
  deviceName: string;
  isDeviceRevoked: boolean;
  shop: ShopSettings | null;
  devices: DeviceRecord[];
  categories: Category[];
  products: Product[];
  stockMovements: StockMovement[];
  suppliers: Supplier[];
  purchases: Purchase[];
  purchaseItems: PurchaseItem[];
  sales: Sale[];
  saleItems: SaleItem[];
  returns: ReturnRecord[];
  returnItems: ReturnItem[];
  expenses: Expense[];
  pendingQueue: OfflineQueueItem[];
  syncConflicts: SyncConflict[];
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  activePage: PageRoute;
  selectedProductId: string | null;
  selectedSaleId: string | null;
  returnTargetSaleId: string | null;
  navigate: (
    page: PageRoute,
    options?: { productId?: string; saleId?: string; returnSaleId?: string }
  ) => void;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  syncNow: () => Promise<void>;
  refreshLocalCache: () => Promise<void>;
  resolveConflict: (conflictId: string) => Promise<void>;
}

const ShopContext = createContext<ShopContextValue | undefined>(undefined);

export const ShopProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(
    () => localStorage.getItem('shopflow_last_sync_at')
  );

  const [shop, setShop] = useState<ShopSettings | null>(null);
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [purchaseItems, setPurchaseItems] = useState<PurchaseItem[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [saleItems, setSaleItems] = useState<SaleItem[]>([]);
  const [returns, setReturns] = useState<ReturnRecord[]>([]);
  const [returnItems, setReturnItems] = useState<ReturnItem[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [pendingQueue, setPendingQueue] = useState<OfflineQueueItem[]>([]);
  const [syncConflicts, setSyncConflicts] = useState<SyncConflict[]>([]);

  const [activePage, setActivePage] = useState<PageRoute>('dashboard');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);
  const [returnTargetSaleId, setReturnTargetSaleId] = useState<string | null>(null);

  const isOnline = useOnlineStatus();
  const deviceId = useMemo(() => getOrCreateDeviceId(), []);
  const deviceName = useMemo(() => getDeviceDefaultName(), []);
  const { theme, setTheme } = useTheme(shop?.theme);
  const syncingRef = useRef(false);

  const refreshLocalCache = useCallback(async () => {
    const [
      lShop,
      lDevices,
      lCats,
      lProds,
      lMoves,
      lSups,
      lPurs,
      lPurItems,
      lSales,
      lSaleItems,
      lRets,
      lRetItems,
      lExps,
      lQueue,
      lConflicts,
    ] = await Promise.all([
      idbGetAll<ShopSettings>('shop'),
      idbGetAll<DeviceRecord>('devices'),
      idbGetAll<Category>('categories'),
      idbGetAll<Product>('products'),
      idbGetAll<StockMovement>('stockMovements'),
      idbGetAll<Supplier>('suppliers'),
      idbGetAll<Purchase>('purchases'),
      idbGetAll<PurchaseItem>('purchaseItems'),
      idbGetAll<Sale>('sales'),
      idbGetAll<SaleItem>('saleItems'),
      idbGetAll<ReturnRecord>('returns'),
      idbGetAll<ReturnItem>('returnItems'),
      idbGetAll<Expense>('expenses'),
      idbGetAll<OfflineQueueItem>('syncQueue'),
      idbGetAll<SyncConflict>('syncConflicts'),
    ]);

    if (lShop[0]) setShop(lShop[0]);
    setDevices(lDevices);
    setCategories(lCats);
    setProducts(lProds);
    setStockMovements(
      [...lMoves].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    );
    setSuppliers(lSups);
    setPurchases([...lPurs].sort((a, b) => b.purchasedAt.localeCompare(a.purchasedAt)));
    setPurchaseItems(lPurItems);
    setSales([...lSales].sort((a, b) => b.soldAt.localeCompare(a.soldAt)));
    setSaleItems(lSaleItems);
    setReturns([...lRets].sort((a, b) => b.returnedAt.localeCompare(a.returnedAt)));
    setReturnItems(lRetItems);
    setExpenses([...lExps].sort((a, b) => b.incurredAt.localeCompare(a.incurredAt)));
    setPendingQueue(lQueue);
    setSyncConflicts(lConflicts);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (!u) {
        setDataLoading(false);
      }
    });
    return () => unsub();
  }, []);

  // Hydrate from IndexedDB immediately when user is known
  useEffect(() => {
    if (!authReady || !user) return;
    void refreshLocalCache();
  }, [authReady, user, refreshLocalCache]);

  const syncNow = useCallback(async () => {
    if (!user || !navigator.onLine || syncingRef.current) return;
    syncingRef.current = true;
    setIsSyncing(true);
    try {
      const result = await processSyncQueue(user.uid);
      const nowIso = new Date().toISOString();
      localStorage.setItem('shopflow_last_sync_at', nowIso);
      setLastSyncAt(nowIso);
      await refreshLocalCache();

      if (result.syncedCount > 0) {
        toast.success(
          `Synchronized ${result.syncedCount} offline ${
            result.syncedCount === 1 ? 'operation' : 'operations'
          }.`
        );
      }
      if (result.conflictsAdded > 0) {
        toast.warning(
          `${result.conflictsAdded} stock reconciliation alert${
            result.conflictsAdded > 1 ? 's' : ''
          } require review in Device & Sync.`
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Synchronization failed');
    } finally {
      syncingRef.current = false;
      setIsSyncing(false);
    }
  }, [user, refreshLocalCache]);

  // Automatic sync when connectivity returns
  useEffect(() => {
    if (isOnline && user) {
      void syncNow();
    }
  }, [isOnline, user, syncNow]);

  // Initialize shop & attach Firestore real-time listeners
  useEffect(() => {
    if (!authReady || !user) return;

    let cancelled = false;
    const unsubs: Array<() => void> = [];

    const setup = async () => {
      setDataLoading(true);
      try {
        await ensureShopInitialized(user.uid, user.email, deviceId);
        if (navigator.onLine) {
          await processSyncQueue(user.uid);
        }
      } catch (err) {
        console.error('Shop initialization note:', err);
      }

      if (cancelled) return;

      const uid = user.uid;
      const shouldOverwriteIdb = async () => {
        const q = await idbGetAll<OfflineQueueItem>('syncQueue');
        return q.length === 0;
      };

      const onSnapError = (path: string) => (err: Error) => {
        if (!navigator.onLine) return;
        handleFirestoreError(err, OperationType.LIST, path);
      };

      // 1. Shop settings
      unsubs.push(
        onSnapshot(
          doc(db, 'shops', uid),
          async (snap) => {
            if (!snap.exists()) return;
            const s = { id: snap.id, ...snap.data() } as ShopSettings;
            if (await shouldOverwriteIdb()) {
              setShop(s);
              await idbPut('shop', s);
            }
          },
          onSnapError(`shops/${uid}`)
        )
      );

      // Helper for shop subcollections
      const bindCollection = <T extends { id: string }>(
        colName:
          | 'devices'
          | 'categories'
          | 'products'
          | 'stockMovements'
          | 'suppliers'
          | 'purchases'
          | 'purchaseItems'
          | 'sales'
          | 'saleItems'
          | 'returns'
          | 'returnItems'
          | 'expenses',
        setter: React.Dispatch<React.SetStateAction<T[]>>,
        transform?: (docData: Record<string, unknown>, id: string) => T,
        sortFn?: (a: T, b: T) => number
      ) => {
        const qRef = query(
          collection(db, 'shops', uid, colName),
          where('ownerId', '==', uid)
        );
        unsubs.push(
          onSnapshot(
            qRef,
            async (snapshot) => {
              const items = snapshot.docs.map((d) => {
                const raw = d.data() as Record<string, unknown>;
                return transform ? transform(raw, d.id) : ({ id: d.id, ...raw } as T);
              });
              if (sortFn) items.sort(sortFn);
              if (await shouldOverwriteIdb()) {
                setter(items);
                await idbReplaceAll(colName, items);
              }
              const nowIso = new Date().toISOString();
              localStorage.setItem('shopflow_last_sync_at', nowIso);
              setLastSyncAt(nowIso);
            },
            onSnapError(`shops/${uid}/${colName}`)
          )
        );
      };

      bindCollection<DeviceRecord>('devices', setDevices);
      bindCollection<Category>('categories', setCategories, undefined, (a, b) =>
        a.name.localeCompare(b.name)
      );
      bindCollection<Product>(
        'products',
        setProducts,
        (raw, id) => ({
          id,
          ...(raw as unknown as Omit<Product, 'id'>),
          localCreatedAt: toIsoString(raw.createdAt, raw.localCreatedAt as string | undefined),
        }),
        (a, b) => a.name.localeCompare(b.name)
      );
      bindCollection<StockMovement>(
        'stockMovements',
        setStockMovements,
        undefined,
        (a, b) => b.occurredAt.localeCompare(a.occurredAt)
      );
      bindCollection<Supplier>('suppliers', setSuppliers, undefined, (a, b) =>
        a.name.localeCompare(b.name)
      );
      bindCollection<Purchase>(
        'purchases',
        setPurchases,
        undefined,
        (a, b) => b.purchasedAt.localeCompare(a.purchasedAt)
      );
      bindCollection<PurchaseItem>('purchaseItems', setPurchaseItems);
      bindCollection<Sale>('sales', setSales, undefined, (a, b) =>
        b.soldAt.localeCompare(a.soldAt)
      );
      bindCollection<SaleItem>('saleItems', setSaleItems);
      bindCollection<ReturnRecord>('returns', setReturns, undefined, (a, b) =>
        b.returnedAt.localeCompare(a.returnedAt)
      );
      bindCollection<ReturnItem>('returnItems', setReturnItems);
      bindCollection<Expense>('expenses', setExpenses, undefined, (a, b) =>
        b.incurredAt.localeCompare(a.incurredAt)
      );

      setDataLoading(false);
    };

    void setup();

    return () => {
      cancelled = true;
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, deviceId]);

  const currentDevice = useMemo(
    () => devices.find((d) => d.id === deviceId),
    [devices, deviceId]
  );
  const isDeviceRevoked = currentDevice?.status === 'revoked';

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      toast.success('Signed in to ShopFlow');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Google Sign-In failed');
    }
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setActivePage('dashboard');
    toast.info('Signed out');
  }, []);

  const navigate = useCallback(
    (
      page: PageRoute,
      options?: { productId?: string; saleId?: string; returnSaleId?: string }
    ) => {
      if (options?.productId !== undefined) setSelectedProductId(options.productId);
      if (options?.saleId !== undefined) setSelectedSaleId(options.saleId);
      if (options?.returnSaleId !== undefined) setReturnTargetSaleId(options.returnSaleId);
      setActivePage(page);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const resolveConflict = useCallback(
    async (conflictId: string) => {
      const target = syncConflicts.find((c) => c.id === conflictId);
      if (!target) return;
      await idbPut('syncConflicts', { ...target, resolved: true });
      await refreshLocalCache();
      toast.success('Conflict marked as resolved.');
    },
    [syncConflicts, refreshLocalCache]
  );

  const value: ShopContextValue = {
    user,
    authReady,
    dataLoading,
    isOnline,
    isSyncing,
    lastSyncAt,
    deviceId,
    deviceName,
    isDeviceRevoked,
    shop,
    devices,
    categories,
    products,
    stockMovements,
    suppliers,
    purchases,
    purchaseItems,
    sales,
    saleItems,
    returns,
    returnItems,
    expenses,
    pendingQueue,
    syncConflicts,
    theme,
    setTheme,
    activePage,
    selectedProductId,
    selectedSaleId,
    returnTargetSaleId,
    navigate,
    signInWithGoogle,
    signOut,
    syncNow,
    refreshLocalCache,
    resolveConflict,
  };

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
};

export function useShop(): ShopContextValue {
  const ctx = useContext(ShopContext);
  if (!ctx) throw new Error('useShop must be used within ShopProvider');
  return ctx;
}
