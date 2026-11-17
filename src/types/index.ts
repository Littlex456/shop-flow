export type ThemeMode = 'light' | 'dark' | 'system';

export type PaymentMethod = 'cash' | 'transfer' | 'pos';

export type StockMovementType =
  | 'initial'
  | 'sale'
  | 'purchase'
  | 'adjustment'
  | 'damaged'
  | 'expired'
  | 'return_resalable'
  | 'return_damaged';

export type PurchaseStatus = 'pending' | 'received' | 'cancelled';
export type PurchasePaymentStatus = 'paid' | 'partial' | 'unpaid';
export type SaleStatus = 'completed' | 'partially_returned' | 'fully_returned';
export type ReturnCondition = 'resalable' | 'damaged' | 'expired';

export type PageRoute =
  | 'dashboard'
  | 'pos'
  | 'products'
  | 'add-product'
  | 'product-details'
  | 'inventory'
  | 'stock-history'
  | 'purchases'
  | 'sales-history'
  | 'sale-details'
  | 'returns'
  | 'reports'
  | 'categories'
  | 'suppliers'
  | 'settings'
  | 'device-sync';

export interface ShopSettings {
  id: string;
  ownerId: string;
  shopName: string;
  shopLogo?: string;
  phone?: string;
  email?: string;
  address?: string;
  currency: string;
  locale: string;
  businessInfo?: string;
  receiptFooter?: string;
  lowStockDefault: number;
  defaultPaymentMethod: PaymentMethod;
  scannerBeep: boolean;
  autoFocusScanner: boolean;
  theme: ThemeMode;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DeviceRecord {
  id: string;
  ownerId: string;
  deviceName: string;
  platform: string;
  userAgent?: string;
  status: 'active' | 'revoked';
  pendingCount: number;
  lastSyncAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  ownerId: string;
  name: string;
  description?: string;
  color?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  ownerId: string;
  name: string;
  primaryBarcode: string;
  barcodes: string[];
  categoryId: string;
  purchasePrice: number;
  sellingPrice: number;
  stock: number;
  unit: string;
  minStockThreshold: number;
  expiryDate?: string;
  description?: string;
  imageUrl?: string;
  archived: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
  localCreatedAt?: string;
}

export interface StockMovement {
  id: string;
  ownerId: string;
  productId: string;
  productName: string;
  type: StockMovementType;
  quantityBefore: number;
  quantityChanged: number;
  quantityAfter: number;
  reason: string;
  referenceId?: string;
  referenceType?: string;
  deviceId: string;
  deviceName: string;
  occurredAt: string;
  createdAt?: unknown;
}

export interface Supplier {
  id: string;
  ownerId: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
  archived: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Purchase {
  id: string;
  ownerId: string;
  purchaseNumber: string;
  supplierId: string;
  supplierName: string;
  totalAmount: number;
  amountPaid: number;
  paymentStatus: PurchasePaymentStatus;
  status: PurchaseStatus;
  itemCount: number;
  notes?: string;
  deviceId: string;
  purchasedAt: string;
  receivedAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PurchaseItem {
  id: string;
  ownerId: string;
  purchaseId: string;
  productId: string;
  productName: string;
  barcode: string;
  quantity: number;
  unitCost: number;
  lineTotal: number;
  createdAt?: unknown;
}

export interface Sale {
  id: string;
  ownerId: string;
  receiptNumber: string;
  clientTransactionId: string;
  subtotal: number;
  discountAmount: number;
  discountReason?: string;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  amountPaid: number;
  changeAmount: number;
  itemCount: number;
  totalCost: number;
  grossProfit: number;
  status: SaleStatus;
  deviceId: string;
  deviceName: string;
  soldAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  offlinePending?: boolean;
}

export interface SaleItem {
  id: string;
  ownerId: string;
  saleId: string;
  productId: string;
  productName: string;
  barcode: string;
  quantity: number;
  returnedQuantity: number;
  unitPurchasePrice: number;
  unitSellingPrice: number;
  lineTotal: number;
  lineCost: number;
  lineProfit: number;
  soldAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReturnRecord {
  id: string;
  ownerId: string;
  returnNumber: string;
  saleId: string;
  receiptNumber: string;
  refundAmount: number;
  refundMethod: PaymentMethod;
  reason: string;
  itemCount: number;
  deviceId: string;
  returnedAt: string;
  createdAt?: unknown;
}

export interface ReturnItem {
  id: string;
  ownerId: string;
  returnId: string;
  saleId: string;
  saleItemId: string;
  productId: string;
  productName: string;
  quantity: number;
  unitSellingPrice: number;
  refundAmount: number;
  condition: ReturnCondition;
  reason: string;
  createdAt?: unknown;
}

export interface Expense {
  id: string;
  ownerId: string;
  title: string;
  category: string;
  amount: number;
  notes?: string;
  incurredAt: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export type OfflineOperationType =
  | 'SAVE_SHOP'
  | 'CREATE_CATEGORY'
  | 'UPDATE_CATEGORY'
  | 'DELETE_CATEGORY'
  | 'CREATE_PRODUCT'
  | 'UPDATE_PRODUCT'
  | 'ARCHIVE_PRODUCT'
  | 'ADJUST_STOCK'
  | 'COMPLETE_SALE'
  | 'CREATE_SUPPLIER'
  | 'UPDATE_SUPPLIER'
  | 'CREATE_PURCHASE'
  | 'RECEIVE_PURCHASE'
  | 'UPDATE_PURCHASE_PAYMENT'
  | 'PROCESS_RETURN'
  | 'CREATE_EXPENSE'
  | 'DELETE_EXPENSE';

export interface OfflineQueueItem {
  id: string;
  clientTransactionId: string;
  type: OfflineOperationType;
  payload: Record<string, unknown>;
  createdAt: string;
  attempts: number;
  lastError?: string;
}

export interface SyncConflict {
  id: string;
  type: 'stock_reconciliation' | 'duplicate_barcode' | 'sync_error';
  productId?: string;
  productName?: string;
  message: string;
  details: string;
  createdAt: string;
  resolved: boolean;
}
