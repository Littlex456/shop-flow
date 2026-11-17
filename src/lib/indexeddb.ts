import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  Category,
  DeviceRecord,
  Expense,
  OfflineQueueItem,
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
} from '@/src/types';

interface ShopFlowDB extends DBSchema {
  shop: { key: string; value: ShopSettings };
  devices: { key: string; value: DeviceRecord };
  categories: { key: string; value: Category };
  products: { key: string; value: Product };
  stockMovements: { key: string; value: StockMovement };
  suppliers: { key: string; value: Supplier };
  purchases: { key: string; value: Purchase };
  purchaseItems: { key: string; value: PurchaseItem };
  sales: { key: string; value: Sale };
  saleItems: { key: string; value: SaleItem };
  returns: { key: string; value: ReturnRecord };
  returnItems: { key: string; value: ReturnItem };
  expenses: { key: string; value: Expense };
  syncQueue: { key: string; value: OfflineQueueItem };
  syncConflicts: { key: string; value: SyncConflict };
}

const DB_NAME = 'shopflow-offline-db';
const DB_VERSION = 1;

export type StoreName =
  | 'shop'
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
  | 'expenses'
  | 'syncQueue'
  | 'syncConflicts';

let dbPromise: Promise<IDBPDatabase<ShopFlowDB>> | null = null;

export function getLocalDB(): Promise<IDBPDatabase<ShopFlowDB>> {
  if (!dbPromise) {
    dbPromise = openDB<ShopFlowDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const stores: StoreName[] = [
          'shop',
          'devices',
          'categories',
          'products',
          'stockMovements',
          'suppliers',
          'purchases',
          'purchaseItems',
          'sales',
          'saleItems',
          'returns',
          'returnItems',
          'expenses',
          'syncQueue',
          'syncConflicts',
        ];
        for (const storeName of stores) {
          if (!db.objectStoreNames.contains(storeName)) {
            db.createObjectStore(storeName, { keyPath: 'id' });
          }
        }
      },
    });
  }
  return dbPromise;
}

export async function idbGetAll<T>(storeName: StoreName): Promise<T[]> {
  const db = await getLocalDB();
  return (await db.getAll(storeName)) as unknown as T[];
}

export async function idbPut<T extends { id: string }>(storeName: StoreName, item: T): Promise<void> {
  const db = await getLocalDB();
  await db.put(storeName, item as never);
}

export async function idbPutMany<T extends { id: string }>(storeName: StoreName, items: T[]): Promise<void> {
  const db = await getLocalDB();
  const tx = db.transaction(storeName, 'readwrite');
  await Promise.all([...items.map((item) => tx.store.put(item as never)), tx.done]);
}

export async function idbReplaceAll<T extends { id: string }>(
  storeName: StoreName,
  items: T[]
): Promise<void> {
  const db = await getLocalDB();
  const tx = db.transaction(storeName, 'readwrite');
  await tx.store.clear();
  await Promise.all([...items.map((item) => tx.store.put(item as never)), tx.done]);
}

export async function idbDelete(storeName: StoreName, id: string): Promise<void> {
  const db = await getLocalDB();
  await db.delete(storeName, id);
}
