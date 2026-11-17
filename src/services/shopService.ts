import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import {
  idbDelete,
  idbGetAll,
  idbPut,
  idbPutMany,
} from '@/src/lib/indexeddb';
import {
  FIELD_LIMITS,
  generateId,
  generateReceiptNumber,
  getDeviceDefaultName,
  sanitizeBarcodeKey,
} from '@/src/lib/utils';
import type {
  CartItem,
  Category,
  DeviceRecord,
  Expense,
  OfflineOperationType,
  OfflineQueueItem,
  PaymentMethod,
  Product,
  Purchase,
  PurchaseItem,
  PurchasePaymentStatus,
  PurchaseStatus,
  ReturnCondition,
  ReturnItem,
  ReturnRecord,
  Sale,
  SaleItem,
  ShopSettings,
  StockMovement,
  StockMovementType,
  Supplier,
  SyncConflict,
} from '@/src/types';

const isNetworkFailure = (err: unknown): boolean => {
  if (!navigator.onLine) return true;
  if (err && typeof err === 'object') {
    const code = (err as { code?: string }).code;
    const msg = (err as { message?: string }).message || '';
    if (
      code === 'unavailable' ||
      code === 'network-request-failed' ||
      msg.includes('offline') ||
      msg.includes('network') ||
      msg.includes('Failed to fetch')
    ) {
      return true;
    }
  }
  return false;
};

function stripId<T extends { id: string }>(docObj: T): Omit<T, 'id'> {
  const { id: _id, ...rest } = docObj;
  return rest;
}

async function queueOfflineOperation(
  type: OfflineOperationType,
  payload: Record<string, unknown>,
  clientTransactionId?: string
): Promise<OfflineQueueItem> {
  const item: OfflineQueueItem = {
    id: clientTransactionId || generateId('q'),
    clientTransactionId: clientTransactionId || generateId('tx'),
    type,
    payload,
    createdAt: new Date().toISOString(),
    attempts: 0,
  };
  await idbPut('syncQueue', item);
  return item;
}

export function buildDefaultShopSettings(uid: string, email?: string | null): ShopSettings {
  return {
    id: uid,
    ownerId: uid,
    shopName: 'ShopFlow Provision Store',
    shopLogo: '/src/assets/images/shopflow_store_logo_1794915409340.jpg',
    phone: '',
    email: email || '',
    address: '',
    currency: 'NGN',
    locale: 'en-NG',
    businessInfo: 'General Provision & Retail Store',
    receiptFooter: 'Thank you for shopping with us!',
    lowStockDefault: 5,
    defaultPaymentMethod: 'cash',
    scannerBeep: true,
    autoFocusScanner: true,
    theme: 'system',
  };
}

export async function ensureShopInitialized(
  uid: string,
  email: string | null | undefined,
  deviceId: string
): Promise<ShopSettings> {
  const shopRef = doc(db, 'shops', uid);
  const defaults = buildDefaultShopSettings(uid, email);

  try {
    const snap = await getDoc(shopRef);
    if (!snap.exists()) {
      await setDoc(shopRef, {
        ownerId: uid,
        shopName: defaults.shopName,
        shopLogo: defaults.shopLogo,
        phone: defaults.phone,
        email: defaults.email,
        address: defaults.address,
        currency: defaults.currency,
        locale: defaults.locale,
        businessInfo: defaults.businessInfo,
        receiptFooter: defaults.receiptFooter,
        lowStockDefault: defaults.lowStockDefault,
        defaultPaymentMethod: defaults.defaultPaymentMethod,
        scannerBeep: defaults.scannerBeep,
        autoFocusScanner: defaults.autoFocusScanner,
        theme: defaults.theme,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await idbPut('shop', defaults);
    }

    // Register or heartbeat current device
    const deviceRef = doc(db, 'shops', uid, 'devices', deviceId);
    const devSnap = await getDoc(deviceRef);
    const pendingQueue = await idbGetAll<OfflineQueueItem>('syncQueue');
    const nowIso = new Date().toISOString();

    if (!devSnap.exists()) {
      const devPayload: DeviceRecord = {
        id: deviceId,
        ownerId: uid,
        deviceName: getDeviceDefaultName(),
        platform: navigator.platform || 'Web Browser',
        userAgent: navigator.userAgent.slice(0, 280),
        status: 'active',
        pendingCount: pendingQueue.length,
        lastSyncAt: nowIso,
      };
      await setDoc(deviceRef, {
        ownerId: uid,
        deviceName: devPayload.deviceName,
        platform: devPayload.platform,
        userAgent: devPayload.userAgent,
        status: 'active',
        pendingCount: devPayload.pendingCount,
        lastSyncAt: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await idbPut('devices', devPayload);
    } else if (devSnap.data().status === 'active') {
      await updateDoc(deviceRef, {
        platform: navigator.platform || 'Web Browser',
        userAgent: navigator.userAgent.slice(0, 280),
        pendingCount: pendingQueue.length,
        lastSyncAt: nowIso,
        updatedAt: serverTimestamp(),
      });
    }

    return snap.exists()
      ? ({ id: snap.id, ...snap.data() } as ShopSettings)
      : defaults;
  } catch (err) {
    if (isNetworkFailure(err)) {
      const localShops = await idbGetAll<ShopSettings>('shop');
      if (localShops.length > 0) return localShops[0];
      await idbPut('shop', defaults);
      return defaults;
    }
    handleFirestoreError(err, OperationType.WRITE, `shops/${uid}`);
  }
}

export async function updateShopSettings(
  uid: string,
  settings: Partial<ShopSettings>
): Promise<void> {
  const existingLocal = (await idbGetAll<ShopSettings>('shop'))[0];
  const merged: ShopSettings = {
    ...(existingLocal || buildDefaultShopSettings(uid)),
    ...settings,
    id: uid,
    ownerId: uid,
  };
  await idbPut('shop', merged);

  const payload = {
    shopName: merged.shopName.trim().slice(0, FIELD_LIMITS.SHOP_NAME_MAX),
    shopLogo: (merged.shopLogo || '').slice(0, FIELD_LIMITS.IMAGE_MAX),
    phone: (merged.phone || '').slice(0, 32),
    email: (merged.email || '').slice(0, 120),
    address: (merged.address || '').slice(0, 250),
    currency: merged.currency || 'NGN',
    locale: merged.locale || 'en-NG',
    businessInfo: (merged.businessInfo || '').slice(0, 300),
    receiptFooter: (merged.receiptFooter || '').slice(0, 200),
    lowStockDefault: Math.max(0, Number(merged.lowStockDefault) || 5),
    defaultPaymentMethod: merged.defaultPaymentMethod || 'cash',
    scannerBeep: Boolean(merged.scannerBeep),
    autoFocusScanner: Boolean(merged.autoFocusScanner),
    theme: merged.theme || 'system',
    updatedAt: serverTimestamp(),
  };

  if (!navigator.onLine) {
    await queueOfflineOperation('SAVE_SHOP', { uid, settings: merged });
    return;
  }

  try {
    await updateDoc(doc(db, 'shops', uid), payload);
  } catch (err) {
    if (isNetworkFailure(err)) {
      await queueOfflineOperation('SAVE_SHOP', { uid, settings: merged });
      return;
    }
    handleFirestoreError(err, OperationType.UPDATE, `shops/${uid}`);
  }
}

// ==================== CATEGORIES ====================

export async function createCategory(
  uid: string,
  input: { name: string; description?: string; color?: string }
): Promise<Category> {
  const id = generateId('cat');
  const category: Category = {
    id,
    ownerId: uid,
    name: input.name.trim().slice(0, FIELD_LIMITS.CATEGORY_NAME_MAX),
    description: (input.description || '').trim().slice(0, 240),
    color: input.color || '#6d28d9',
  };
  await idbPut('categories', category);

  if (!navigator.onLine) {
    await queueOfflineOperation('CREATE_CATEGORY', { category });
    return category;
  }

  try {
    await setDoc(doc(db, 'shops', uid, 'categories', id), {
      ...stripId(category),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return category;
  } catch (err) {
    if (isNetworkFailure(err)) {
      await queueOfflineOperation('CREATE_CATEGORY', { category });
      return category;
    }
    handleFirestoreError(err, OperationType.CREATE, `shops/${uid}/categories/${id}`);
  }
}

export async function updateCategory(
  uid: string,
  category: Category
): Promise<void> {
  const updated: Category = {
    ...category,
    name: category.name.trim().slice(0, FIELD_LIMITS.CATEGORY_NAME_MAX),
    description: (category.description || '').trim().slice(0, 240),
    color: category.color || '#6d28d9',
  };
  await idbPut('categories', updated);

  if (!navigator.onLine) {
    await queueOfflineOperation('UPDATE_CATEGORY', { category: updated });
    return;
  }

  try {
    await updateDoc(doc(db, 'shops', uid, 'categories', updated.id), {
      name: updated.name,
      description: updated.description || '',
      color: updated.color || '#6d28d9',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isNetworkFailure(err)) {
      await queueOfflineOperation('UPDATE_CATEGORY', { category: updated });
      return;
    }
    handleFirestoreError(err, OperationType.UPDATE, `shops/${uid}/categories/${updated.id}`);
  }
}

export async function deleteCategory(uid: string, categoryId: string): Promise<void> {
  await idbDelete('categories', categoryId);

  if (!navigator.onLine) {
    await queueOfflineOperation('DELETE_CATEGORY', { categoryId });
    return;
  }

  try {
    await deleteDoc(doc(db, 'shops', uid, 'categories', categoryId));
  } catch (err) {
    if (isNetworkFailure(err)) {
      await queueOfflineOperation('DELETE_CATEGORY', { categoryId });
      return;
    }
    handleFirestoreError(err, OperationType.DELETE, `shops/${uid}/categories/${categoryId}`);
  }
}

// ==================== PRODUCTS & BARCODE UNIQUENESS ====================

export interface ProductInput {
  name: string;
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
}

export async function checkBarcodeConflicts(
  uid: string,
  barcodes: string[],
  localProducts: Product[],
  excludeProductId?: string
): Promise<{ barcode: string; existingProductName: string; existingProductId: string } | null> {
  const normalized = barcodes.map((b) => b.trim()).filter(Boolean);
  for (const code of normalized) {
    const localMatch = localProducts.find(
      (p) =>
        p.id !== excludeProductId &&
        p.barcodes.some((b) => b.toLowerCase() === code.toLowerCase())
    );
    if (localMatch) {
      return {
        barcode: code,
        existingProductName: localMatch.name,
        existingProductId: localMatch.id,
      };
    }

    if (navigator.onLine) {
      try {
        const idxSnap = await getDoc(
          doc(db, 'shops', uid, 'barcodeIndex', sanitizeBarcodeKey(code))
        );
        if (idxSnap.exists() && idxSnap.data().productId !== excludeProductId) {
          return {
            barcode: code,
            existingProductName: 'Existing catalog item',
            existingProductId: idxSnap.data().productId as string,
          };
        }
      } catch {
        // Ignore network check error and rely on local state
      }
    }
  }
  return null;
}

export async function createProduct(
  uid: string,
  deviceId: string,
  deviceName: string,
  input: ProductInput
): Promise<{ product: Product; movement: StockMovement | null }> {
  const cleanBarcodes = Array.from(
    new Set(input.barcodes.map((b) => b.trim().slice(0, FIELD_LIMITS.BARCODE_MAX)).filter(Boolean))
  ).slice(0, FIELD_LIMITS.BARCODES_ARRAY_MAX);

  if (cleanBarcodes.length === 0) {
    throw new Error('At least one barcode or identifier is required.');
  }
  if (input.purchasePrice < 0 || input.sellingPrice < 0 || input.stock < 0) {
    throw new Error('Prices and stock quantity cannot be negative.');
  }

  const productId = generateId('prod');
  const nowIso = new Date().toISOString();
  const product: Product = {
    id: productId,
    ownerId: uid,
    name: input.name.trim().slice(0, FIELD_LIMITS.PRODUCT_NAME_MAX),
    primaryBarcode: cleanBarcodes[0],
    barcodes: cleanBarcodes,
    categoryId: input.categoryId,
    purchasePrice: Number(input.purchasePrice),
    sellingPrice: Number(input.sellingPrice),
    stock: Number(input.stock),
    unit: input.unit.trim().slice(0, 32) || 'unit',
    minStockThreshold: Math.max(0, Number(input.minStockThreshold) || 0),
    expiryDate: (input.expiryDate || '').slice(0, 32),
    description: (input.description || '').trim().slice(0, FIELD_LIMITS.DESCRIPTION_MAX),
    imageUrl: (input.imageUrl || '').slice(0, FIELD_LIMITS.IMAGE_MAX),
    archived: false,
    localCreatedAt: nowIso,
  };

  let movement: StockMovement | null = null;
  if (product.stock > 0) {
    movement = {
      id: generateId('mov'),
      ownerId: uid,
      productId: product.id,
      productName: product.name,
      type: 'initial',
      quantityBefore: 0,
      quantityChanged: product.stock,
      quantityAfter: product.stock,
      reason: 'Initial opening stock on registration',
      referenceId: product.id,
      referenceType: 'product',
      deviceId,
      deviceName,
      occurredAt: nowIso,
    };
    await idbPut('stockMovements', movement);
  }

  await idbPut('products', product);

  if (!navigator.onLine) {
    await queueOfflineOperation('CREATE_PRODUCT', { product, movement });
    return { product, movement };
  }

  try {
    const batch = writeBatch(db);
    const prodRef = doc(db, 'shops', uid, 'products', product.id);
    batch.set(prodRef, {
      ownerId: uid,
      name: product.name,
      primaryBarcode: product.primaryBarcode,
      barcodes: product.barcodes,
      categoryId: product.categoryId,
      purchasePrice: product.purchasePrice,
      sellingPrice: product.sellingPrice,
      stock: product.stock,
      unit: product.unit,
      minStockThreshold: product.minStockThreshold,
      expiryDate: product.expiryDate || '',
      description: product.description || '',
      imageUrl: product.imageUrl || '',
      archived: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const bc of product.barcodes) {
      const bcRef = doc(db, 'shops', uid, 'barcodeIndex', sanitizeBarcodeKey(bc));
      batch.set(bcRef, {
        ownerId: uid,
        barcode: bc,
        productId: product.id,
        createdAt: serverTimestamp(),
      });
    }

    if (movement) {
      const movRef = doc(db, 'shops', uid, 'stockMovements', movement.id);
      batch.set(movRef, {
        ...stripId(movement),
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return { product, movement };
  } catch (err) {
    if (isNetworkFailure(err)) {
      await queueOfflineOperation('CREATE_PRODUCT', { product, movement });
      return { product, movement };
    }
    handleFirestoreError(err, OperationType.WRITE, `shops/${uid}/products/${product.id}`);
  }
}

export async function updateProductDetails(
  uid: string,
  previousProduct: Product,
  updates: Partial<Product>
): Promise<Product> {
  const cleanBarcodes = Array.from(
    new Set(
      (updates.barcodes || previousProduct.barcodes)
        .map((b) => b.trim().slice(0, FIELD_LIMITS.BARCODE_MAX))
        .filter(Boolean)
    )
  ).slice(0, FIELD_LIMITS.BARCODES_ARRAY_MAX);

  if (cleanBarcodes.length === 0) {
    throw new Error('At least one barcode is required.');
  }

  const next: Product = {
    ...previousProduct,
    ...updates,
    name: (updates.name ?? previousProduct.name).trim().slice(0, FIELD_LIMITS.PRODUCT_NAME_MAX),
    barcodes: cleanBarcodes,
    primaryBarcode: cleanBarcodes[0],
    purchasePrice: Math.max(0, Number(updates.purchasePrice ?? previousProduct.purchasePrice)),
    sellingPrice: Math.max(0, Number(updates.sellingPrice ?? previousProduct.sellingPrice)),
    minStockThreshold: Math.max(
      0,
      Number(updates.minStockThreshold ?? previousProduct.minStockThreshold)
    ),
    unit: (updates.unit ?? previousProduct.unit).trim().slice(0, 32) || 'unit',
    expiryDate: (updates.expiryDate ?? previousProduct.expiryDate ?? '').slice(0, 32),
    description: (updates.description ?? previousProduct.description ?? '')
      .trim()
      .slice(0, FIELD_LIMITS.DESCRIPTION_MAX),
    imageUrl: (updates.imageUrl ?? previousProduct.imageUrl ?? '').slice(0, FIELD_LIMITS.IMAGE_MAX),
  };

  await idbPut('products', next);

  const removedBarcodes = previousProduct.barcodes.filter((b) => !next.barcodes.includes(b));
  const addedBarcodes = next.barcodes.filter((b) => !previousProduct.barcodes.includes(b));

  if (!navigator.onLine) {
    await queueOfflineOperation('UPDATE_PRODUCT', {
      product: next,
      removedBarcodes,
      addedBarcodes,
    });
    return next;
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'shops', uid, 'products', next.id), {
      name: next.name,
      primaryBarcode: next.primaryBarcode,
      barcodes: next.barcodes,
      categoryId: next.categoryId,
      purchasePrice: next.purchasePrice,
      sellingPrice: next.sellingPrice,
      unit: next.unit,
      minStockThreshold: next.minStockThreshold,
      expiryDate: next.expiryDate || '',
      description: next.description || '',
      imageUrl: next.imageUrl || '',
      archived: next.archived,
      updatedAt: serverTimestamp(),
    });

    for (const oldBc of removedBarcodes) {
      batch.delete(doc(db, 'shops', uid, 'barcodeIndex', sanitizeBarcodeKey(oldBc)));
    }
    for (const newBc of addedBarcodes) {
      batch.set(doc(db, 'shops', uid, 'barcodeIndex', sanitizeBarcodeKey(newBc)), {
        ownerId: uid,
        barcode: newBc,
        productId: next.id,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return next;
  } catch (err) {
    if (isNetworkFailure(err)) {
      await queueOfflineOperation('UPDATE_PRODUCT', {
        product: next,
        removedBarcodes,
        addedBarcodes,
      });
      return next;
    }
    handleFirestoreError(err, OperationType.UPDATE, `shops/${uid}/products/${next.id}`);
  }
}

export async function archiveProduct(
  uid: string,
  product: Product,
  archived: boolean
): Promise<void> {
  const next = { ...product, archived };
  await idbPut('products', next);

  if (!navigator.onLine) {
    await queueOfflineOperation('ARCHIVE_PRODUCT', { productId: product.id, archived });
    return;
  }

  try {
    await updateDoc(doc(db, 'shops', uid, 'products', product.id), {
      archived,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isNetworkFailure(err)) {
      await queueOfflineOperation('ARCHIVE_PRODUCT', { productId: product.id, archived });
      return;
    }
    handleFirestoreError(err, OperationType.UPDATE, `shops/${uid}/products/${product.id}`);
  }
}

// ==================== STOCK ADJUSTMENTS ====================

export async function adjustProductStock(
  uid: string,
  deviceId: string,
  deviceName: string,
  product: Product,
  type: Extract<StockMovementType, 'adjustment' | 'damaged' | 'expired'>,
  delta: number,
  reason: string
): Promise<{ updatedProduct: Product; movement: StockMovement }> {
  const nextStock = product.stock + delta;
  if (nextStock < 0) {
    throw new Error(
      `Cannot reduce stock below 0. Available: ${product.stock} ${product.unit}.`
    );
  }
  if (delta === 0) {
    throw new Error('Quantity change cannot be zero.');
  }

  const nowIso = new Date().toISOString();
  const updatedProduct: Product = { ...product, stock: nextStock };
  const movement: StockMovement = {
    id: generateId('mov'),
    ownerId: uid,
    productId: product.id,
    productName: product.name,
    type,
    quantityBefore: product.stock,
    quantityChanged: delta,
    quantityAfter: nextStock,
    reason: reason.trim().slice(0, FIELD_LIMITS.REASON_MAX) || `Manual ${type}`,
    referenceId: product.id,
    referenceType: 'adjustment',
    deviceId,
    deviceName,
    occurredAt: nowIso,
  };

  await idbPut('products', updatedProduct);
  await idbPut('stockMovements', movement);

  if (!navigator.onLine) {
    await queueOfflineOperation('ADJUST_STOCK', {
      productId: product.id,
      delta,
      newStock: nextStock,
      movement,
    });
    return { updatedProduct, movement };
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'shops', uid, 'products', product.id), {
      stock: nextStock,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'shops', uid, 'stockMovements', movement.id), {
      ...stripId(movement),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return { updatedProduct, movement };
  } catch (err) {
    if (isNetworkFailure(err)) {
      await queueOfflineOperation('ADJUST_STOCK', {
        productId: product.id,
        delta,
        newStock: nextStock,
        movement,
      });
      return { updatedProduct, movement };
    }
    handleFirestoreError(err, OperationType.WRITE, `shops/${uid}/stockMovements/${movement.id}`);
  }
}

// ==================== POS CHECKOUT ====================

export interface CompleteSaleInput {
  cart: CartItem[];
  discountAmount: number;
  discountReason?: string;
  paymentMethod: PaymentMethod;
  amountPaid: number;
}

export async function completeSaleTransaction(
  uid: string,
  deviceId: string,
  deviceName: string,
  input: CompleteSaleInput
): Promise<{ sale: Sale; items: SaleItem[]; offlineQueued: boolean }> {
  if (input.cart.length === 0) {
    throw new Error('Cannot complete checkout with an empty cart.');
  }

  for (const line of input.cart) {
    if (line.quantity <= 0) {
      throw new Error(`Invalid quantity for ${line.product.name}.`);
    }
    if (line.quantity > line.product.stock) {
      throw new Error(
        `Insufficient stock for ${line.product.name}. Available: ${line.product.stock}.`
      );
    }
  }

  const subtotal = input.cart.reduce(
    (sum, item) => sum + item.product.sellingPrice * item.quantity,
    0
  );
  const discountAmount = Math.min(Math.max(0, Number(input.discountAmount) || 0), subtotal);
  const totalAmount = Math.max(0, subtotal - discountAmount);

  if (input.amountPaid < totalAmount) {
    throw new Error('Amount paid is less than the final total.');
  }

  const changeAmount =
    input.paymentMethod === 'cash' ? Math.max(0, input.amountPaid - totalAmount) : 0;

  const totalCost = input.cart.reduce(
    (sum, item) => sum + item.product.purchasePrice * item.quantity,
    0
  );
  const grossProfit = totalAmount - totalCost;
  const itemCount = input.cart.reduce((sum, item) => sum + item.quantity, 0);

  const clientTransactionId = generateId('sale');
  const receiptNumber = generateReceiptNumber();
  const soldAt = new Date().toISOString();

  const sale: Sale = {
    id: clientTransactionId,
    ownerId: uid,
    receiptNumber,
    clientTransactionId,
    subtotal,
    discountAmount,
    discountReason: (input.discountReason || '').trim().slice(0, 160),
    totalAmount,
    paymentMethod: input.paymentMethod,
    amountPaid: Number(input.amountPaid),
    changeAmount,
    itemCount,
    totalCost,
    grossProfit,
    status: 'completed',
    deviceId,
    deviceName,
    soldAt,
  };

  const saleItems: SaleItem[] = [];
  const movements: StockMovement[] = [];
  const updatedProducts: Product[] = [];

  for (const line of input.cart) {
    const lineTotal = line.product.sellingPrice * line.quantity;
    const lineCost = line.product.purchasePrice * line.quantity;
    const saleItem: SaleItem = {
      id: generateId('si'),
      ownerId: uid,
      saleId: sale.id,
      productId: line.product.id,
      productName: line.product.name,
      barcode: line.product.primaryBarcode,
      quantity: line.quantity,
      returnedQuantity: 0,
      unitPurchasePrice: line.product.purchasePrice,
      unitSellingPrice: line.product.sellingPrice,
      lineTotal,
      lineCost,
      lineProfit: lineTotal - lineCost,
      soldAt,
    };
    saleItems.push(saleItem);

    const nextStock = line.product.stock - line.quantity;
    updatedProducts.push({ ...line.product, stock: nextStock });

    movements.push({
      id: generateId('mov'),
      ownerId: uid,
      productId: line.product.id,
      productName: line.product.name,
      type: 'sale',
      quantityBefore: line.product.stock,
      quantityChanged: -line.quantity,
      quantityAfter: nextStock,
      reason: `POS Sale ${receiptNumber}`,
      referenceId: sale.id,
      referenceType: 'sale',
      deviceId,
      deviceName,
      occurredAt: soldAt,
    });
  }

  // Persist locally immediately
  await idbPut('sales', { ...sale, offlinePending: !navigator.onLine });
  await idbPutMany('saleItems', saleItems);
  await idbPutMany('stockMovements', movements);
  await idbPutMany('products', updatedProducts);

  if (!navigator.onLine) {
    await queueOfflineOperation(
      'COMPLETE_SALE',
      { sale, saleItems, movements },
      clientTransactionId
    );
    return { sale: { ...sale, offlinePending: true }, items: saleItems, offlineQueued: true };
  }

  try {
    // Idempotency check
    const existingSale = await getDoc(doc(db, 'shops', uid, 'sales', sale.id));
    if (existingSale.exists()) {
      return { sale, items: saleItems, offlineQueued: false };
    }

    const batch = writeBatch(db);
    batch.set(doc(db, 'shops', uid, 'sales', sale.id), {
      ownerId: uid,
      receiptNumber: sale.receiptNumber,
      clientTransactionId: sale.clientTransactionId,
      subtotal: sale.subtotal,
      discountAmount: sale.discountAmount,
      discountReason: sale.discountReason || '',
      totalAmount: sale.totalAmount,
      paymentMethod: sale.paymentMethod,
      amountPaid: sale.amountPaid,
      changeAmount: sale.changeAmount,
      itemCount: sale.itemCount,
      totalCost: sale.totalCost,
      grossProfit: sale.grossProfit,
      status: 'completed',
      deviceId: sale.deviceId,
      deviceName: sale.deviceName,
      soldAt: sale.soldAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const si of saleItems) {
      batch.set(doc(db, 'shops', uid, 'saleItems', si.id), {
        ...stripId(si),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const mov of movements) {
      batch.set(doc(db, 'shops', uid, 'stockMovements', mov.id), {
        ...stripId(mov),
        createdAt: serverTimestamp(),
      });
    }

    for (const prod of updatedProducts) {
      batch.update(doc(db, 'shops', uid, 'products', prod.id), {
        stock: prod.stock,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    await idbPut('sales', { ...sale, offlinePending: false });
    return { sale, items: saleItems, offlineQueued: false };
  } catch (err) {
    if (isNetworkFailure(err)) {
      await queueOfflineOperation(
        'COMPLETE_SALE',
        { sale, saleItems, movements },
        clientTransactionId
      );
      return { sale: { ...sale, offlinePending: true }, items: saleItems, offlineQueued: true };
    }
    handleFirestoreError(err, OperationType.WRITE, `shops/${uid}/sales/${sale.id}`);
  }
}

// ==================== SUPPLIERS & PURCHASES ====================

export async function createSupplier(
  uid: string,
  input: { name: string; phone?: string; email?: string; address?: string; notes?: string }
): Promise<Supplier> {
  const id = generateId('sup');
  const supplier: Supplier = {
    id,
    ownerId: uid,
    name: input.name.trim().slice(0, FIELD_LIMITS.SUPPLIER_NAME_MAX),
    phone: (input.phone || '').trim().slice(0, 32),
    email: (input.email || '').trim().slice(0, 120),
    address: (input.address || '').trim().slice(0, 250),
    notes: (input.notes || '').trim().slice(0, 500),
    archived: false,
  };
  await idbPut('suppliers', supplier);

  if (!navigator.onLine) {
    await queueOfflineOperation('CREATE_SUPPLIER', { supplier });
    return supplier;
  }

  try {
    await setDoc(doc(db, 'shops', uid, 'suppliers', id), {
      ...stripId(supplier),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return supplier;
  } catch (err) {
    if (isNetworkFailure(err)) {
      await queueOfflineOperation('CREATE_SUPPLIER', { supplier });
      return supplier;
    }
    handleFirestoreError(err, OperationType.CREATE, `shops/${uid}/suppliers/${id}`);
  }
}

export async function updateSupplier(uid: string, supplier: Supplier): Promise<void> {
  const updated: Supplier = {
    ...supplier,
    name: supplier.name.trim().slice(0, FIELD_LIMITS.SUPPLIER_NAME_MAX),
    phone: (supplier.phone || '').trim().slice(0, 32),
    email: (supplier.email || '').trim().slice(0, 120),
    address: (supplier.address || '').trim().slice(0, 250),
    notes: (supplier.notes || '').trim().slice(0, 500),
  };
  await idbPut('suppliers', updated);

  if (!navigator.onLine) {
    await queueOfflineOperation('UPDATE_SUPPLIER', { supplier: updated });
    return;
  }

  try {
    await updateDoc(doc(db, 'shops', uid, 'suppliers', updated.id), {
      name: updated.name,
      phone: updated.phone || '',
      email: updated.email || '',
      address: updated.address || '',
      notes: updated.notes || '',
      archived: updated.archived,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isNetworkFailure(err)) {
      await queueOfflineOperation('UPDATE_SUPPLIER', { supplier: updated });
      return;
    }
    handleFirestoreError(err, OperationType.UPDATE, `shops/${uid}/suppliers/${updated.id}`);
  }
}

export interface CreatePurchaseInput {
  supplier: Supplier;
  items: Array<{ product: Product; quantity: number; unitCost: number }>;
  paymentStatus: PurchasePaymentStatus;
  amountPaid: number;
  confirmReceivedNow: boolean;
  notes?: string;
}

export async function createPurchaseOrder(
  uid: string,
  deviceId: string,
  deviceName: string,
  input: CreatePurchaseInput
): Promise<{ purchase: Purchase; items: PurchaseItem[] }> {
  if (input.items.length === 0) {
    throw new Error('Add at least one product to the purchase order.');
  }

  const purchaseId = generateId('pur');
  const purchaseNumber = `PO-${Date.now().toString().slice(-6)}`;
  const nowIso = new Date().toISOString();
  const totalAmount = input.items.reduce(
    (sum, item) => sum + item.quantity * item.unitCost,
    0
  );
  const itemCount = input.items.reduce((sum, item) => sum + item.quantity, 0);
  const status: PurchaseStatus = input.confirmReceivedNow ? 'received' : 'pending';

  const purchase: Purchase = {
    id: purchaseId,
    ownerId: uid,
    purchaseNumber,
    supplierId: input.supplier.id,
    supplierName: input.supplier.name,
    totalAmount,
    amountPaid: Math.min(totalAmount, Math.max(0, Number(input.amountPaid) || 0)),
    paymentStatus: input.paymentStatus,
    status,
    itemCount,
    notes: (input.notes || '').trim().slice(0, FIELD_LIMITS.NOTES_MAX),
    deviceId,
    purchasedAt: nowIso,
    receivedAt: input.confirmReceivedNow ? nowIso : '',
  };

  const purchaseItems: PurchaseItem[] = input.items.map((line) => ({
    id: generateId('pi'),
    ownerId: uid,
    purchaseId,
    productId: line.product.id,
    productName: line.product.name,
    barcode: line.product.primaryBarcode,
    quantity: line.quantity,
    unitCost: line.unitCost,
    lineTotal: line.quantity * line.unitCost,
  }));

  const movements: StockMovement[] = [];
  const updatedProducts: Product[] = [];

  if (input.confirmReceivedNow) {
    for (const line of input.items) {
      const nextStock = line.product.stock + line.quantity;
      updatedProducts.push({
        ...line.product,
        stock: nextStock,
        purchasePrice: line.unitCost,
      });
      movements.push({
        id: generateId('mov'),
        ownerId: uid,
        productId: line.product.id,
        productName: line.product.name,
        type: 'purchase',
        quantityBefore: line.product.stock,
        quantityChanged: line.quantity,
        quantityAfter: nextStock,
        reason: `Purchase ${purchaseNumber} from ${input.supplier.name}`,
        referenceId: purchaseId,
        referenceType: 'purchase',
        deviceId,
        deviceName,
        occurredAt: nowIso,
      });
    }
    await idbPutMany('products', updatedProducts);
    await idbPutMany('stockMovements', movements);
  }

  await idbPut('purchases', purchase);
  await idbPutMany('purchaseItems', purchaseItems);

  if (!navigator.onLine) {
    await queueOfflineOperation('CREATE_PURCHASE', {
      purchase,
      purchaseItems,
      movements,
      updatedProducts,
    });
    return { purchase, items: purchaseItems };
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'shops', uid, 'purchases', purchase.id), {
      ...stripId(purchase),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (const pi of purchaseItems) {
      batch.set(doc(db, 'shops', uid, 'purchaseItems', pi.id), {
        ...stripId(pi),
        createdAt: serverTimestamp(),
      });
    }
    if (input.confirmReceivedNow) {
      for (const prod of updatedProducts) {
        batch.update(doc(db, 'shops', uid, 'products', prod.id), {
          stock: prod.stock,
          purchasePrice: prod.purchasePrice,
          updatedAt: serverTimestamp(),
        });
      }
      for (const mov of movements) {
        batch.set(doc(db, 'shops', uid, 'stockMovements', mov.id), {
          ...stripId(mov),
          createdAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
    return { purchase, items: purchaseItems };
  } catch (err) {
    if (isNetworkFailure(err)) {
      await queueOfflineOperation('CREATE_PURCHASE', {
        purchase,
        purchaseItems,
        movements,
        updatedProducts,
      });
      return { purchase, items: purchaseItems };
    }
    handleFirestoreError(err, OperationType.WRITE, `shops/${uid}/purchases/${purchase.id}`);
  }
}

export async function confirmPurchaseReceived(
  uid: string,
  deviceId: string,
  deviceName: string,
  purchase: Purchase,
  items: PurchaseItem[],
  productsMap: Map<string, Product>
): Promise<void> {
  if (purchase.status !== 'pending') {
    throw new Error('Only pending purchases can be confirmed as received.');
  }
  const nowIso = new Date().toISOString();
  const updatedPurchase: Purchase = {
    ...purchase,
    status: 'received',
    receivedAt: nowIso,
  };

  const updatedProducts: Product[] = [];
  const movements: StockMovement[] = [];

  for (const item of items) {
    const prod = productsMap.get(item.productId);
    if (!prod) continue;
    const nextStock = prod.stock + item.quantity;
    updatedProducts.push({
      ...prod,
      stock: nextStock,
      purchasePrice: item.unitCost,
    });
    movements.push({
      id: generateId('mov'),
      ownerId: uid,
      productId: prod.id,
      productName: prod.name,
      type: 'purchase',
      quantityBefore: prod.stock,
      quantityChanged: item.quantity,
      quantityAfter: nextStock,
      reason: `Received PO ${purchase.purchaseNumber}`,
      referenceId: purchase.id,
      referenceType: 'purchase',
      deviceId,
      deviceName,
      occurredAt: nowIso,
    });
  }

  await idbPut('purchases', updatedPurchase);
  await idbPutMany('products', updatedProducts);
  await idbPutMany('stockMovements', movements);

  if (!navigator.onLine) {
    await queueOfflineOperation('RECEIVE_PURCHASE', {
      purchaseId: purchase.id,
      receivedAt: nowIso,
      updatedProducts,
      movements,
    });
    return;
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'shops', uid, 'purchases', purchase.id), {
      status: 'received',
      receivedAt: nowIso,
      updatedAt: serverTimestamp(),
    });
    for (const prod of updatedProducts) {
      batch.update(doc(db, 'shops', uid, 'products', prod.id), {
        stock: prod.stock,
        purchasePrice: prod.purchasePrice,
        updatedAt: serverTimestamp(),
      });
    }
    for (const mov of movements) {
      batch.set(doc(db, 'shops', uid, 'stockMovements', mov.id), {
        ...stripId(mov),
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    if (isNetworkFailure(err)) {
      await queueOfflineOperation('RECEIVE_PURCHASE', {
        purchaseId: purchase.id,
        receivedAt: nowIso,
        updatedProducts,
        movements,
      });
      return;
    }
    handleFirestoreError(err, OperationType.UPDATE, `shops/${uid}/purchases/${purchase.id}`);
  }
}

export async function updatePurchasePayment(
  uid: string,
  purchase: Purchase,
  paymentStatus: PurchasePaymentStatus,
  amountPaid: number
): Promise<void> {
  const safePaid = Math.min(purchase.totalAmount, Math.max(0, amountPaid));
  const next = { ...purchase, paymentStatus, amountPaid: safePaid };
  await idbPut('purchases', next);

  if (!navigator.onLine) {
    await queueOfflineOperation('UPDATE_PURCHASE_PAYMENT', {
      purchaseId: purchase.id,
      paymentStatus,
      amountPaid: safePaid,
    });
    return;
  }

  try {
    await updateDoc(doc(db, 'shops', uid, 'purchases', purchase.id), {
      paymentStatus,
      amountPaid: safePaid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isNetworkFailure(err)) {
      await queueOfflineOperation('UPDATE_PURCHASE_PAYMENT', {
        purchaseId: purchase.id,
        paymentStatus,
        amountPaid: safePaid,
      });
      return;
    }
    handleFirestoreError(err, OperationType.UPDATE, `shops/${uid}/purchases/${purchase.id}`);
  }
}

// ==================== RETURNS & REFUNDS ====================

export interface ReturnLineRequest {
  saleItem: SaleItem;
  quantity: number;
  condition: ReturnCondition;
  reason: string;
}

export async function processReturnTransaction(
  uid: string,
  deviceId: string,
  deviceName: string,
  sale: Sale,
  allSaleItems: SaleItem[],
  lines: ReturnLineRequest[],
  refundMethod: PaymentMethod,
  overallReason: string,
  productsMap: Map<string, Product>
): Promise<{ returnRecord: ReturnRecord; returnItems: ReturnItem[] }> {
  const validLines = lines.filter((l) => l.quantity > 0);
  if (validLines.length === 0) {
    throw new Error('Select at least one item and quantity to return.');
  }

  for (const line of validLines) {
    const remainingReturnable = line.saleItem.quantity - line.saleItem.returnedQuantity;
    if (line.quantity > remainingReturnable) {
      throw new Error(
        `Cannot return ${line.quantity} of ${line.saleItem.productName}. Only ${remainingReturnable} remaining returnable.`
      );
    }
  }

  const returnId = generateId('ret');
  const returnNumber = `RET-${Date.now().toString().slice(-6)}`;
  const nowIso = new Date().toISOString();

  // Proportional discount adjustment per item if the original sale had a discount
  const discountRatio = sale.subtotal > 0 ? sale.totalAmount / sale.subtotal : 1;

  const returnItems: ReturnItem[] = [];
  const updatedSaleItems: SaleItem[] = [];
  const movements: StockMovement[] = [];
  const updatedProducts: Product[] = [];

  let totalRefund = 0;
  let totalReturnedCount = 0;

  for (const line of validLines) {
    const lineRefund = Math.round(
      line.saleItem.unitSellingPrice * line.quantity * discountRatio * 100
    ) / 100;
    totalRefund += lineRefund;
    totalReturnedCount += line.quantity;

    returnItems.push({
      id: generateId('ri'),
      ownerId: uid,
      returnId,
      saleId: sale.id,
      saleItemId: line.saleItem.id,
      productId: line.saleItem.productId,
      productName: line.saleItem.productName,
      quantity: line.quantity,
      unitSellingPrice: line.saleItem.unitSellingPrice,
      refundAmount: lineRefund,
      condition: line.condition,
      reason: (line.reason || overallReason || 'Customer return').slice(0, FIELD_LIMITS.REASON_MAX),
    });

    updatedSaleItems.push({
      ...line.saleItem,
      returnedQuantity: line.saleItem.returnedQuantity + line.quantity,
    });

    const prod = productsMap.get(line.saleItem.productId);
    if (prod) {
      if (line.condition === 'resalable') {
        const nextStock = prod.stock + line.quantity;
        updatedProducts.push({ ...prod, stock: nextStock });
        movements.push({
          id: generateId('mov'),
          ownerId: uid,
          productId: prod.id,
          productName: prod.name,
          type: 'return_resalable',
          quantityBefore: prod.stock,
          quantityChanged: line.quantity,
          quantityAfter: nextStock,
          reason: `Resalable return ${returnNumber} (Receipt ${sale.receiptNumber})`,
          referenceId: returnId,
          referenceType: 'return',
          deviceId,
          deviceName,
          occurredAt: nowIso,
        });
      } else {
        // Damaged or expired returns do not add back to sellable stock
        movements.push({
          id: generateId('mov'),
          ownerId: uid,
          productId: prod.id,
          productName: prod.name,
          type: 'return_damaged',
          quantityBefore: prod.stock,
          quantityChanged: 0,
          quantityAfter: prod.stock,
          reason: `${line.condition === 'expired' ? 'Expired' : 'Damaged'} return (${line.quantity} units) ${returnNumber}`,
          referenceId: returnId,
          referenceType: 'return',
          deviceId,
          deviceName,
          occurredAt: nowIso,
        });
      }
    }
  }

  const updatedItemsMap = new Map(updatedSaleItems.map((si) => [si.id, si]));
  const allReturned = allSaleItems.every((si) => {
    const merged = updatedItemsMap.get(si.id) || si;
    return merged.returnedQuantity >= merged.quantity;
  });
  const nextSaleStatus = allReturned ? 'fully_returned' : 'partially_returned';

  const returnRecord: ReturnRecord = {
    id: returnId,
    ownerId: uid,
    returnNumber,
    saleId: sale.id,
    receiptNumber: sale.receiptNumber,
    refundAmount: Math.round(totalRefund * 100) / 100,
    refundMethod,
    reason: (overallReason || 'Customer return').slice(0, FIELD_LIMITS.REASON_MAX),
    itemCount: totalReturnedCount,
    deviceId,
    returnedAt: nowIso,
  };

  await idbPut('returns', returnRecord);
  await idbPutMany('returnItems', returnItems);
  await idbPut('sales', { ...sale, status: nextSaleStatus });
  await idbPutMany('saleItems', updatedSaleItems);
  if (updatedProducts.length > 0) await idbPutMany('products', updatedProducts);
  if (movements.length > 0) await idbPutMany('stockMovements', movements);

  if (!navigator.onLine) {
    await queueOfflineOperation('PROCESS_RETURN', {
      returnRecord,
      returnItems,
      saleId: sale.id,
      nextSaleStatus,
      updatedSaleItems,
      updatedProducts,
      movements,
    });
    return { returnRecord, returnItems };
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'shops', uid, 'returns', returnRecord.id), {
      ...stripId(returnRecord),
      createdAt: serverTimestamp(),
    });
    for (const ri of returnItems) {
      batch.set(doc(db, 'shops', uid, 'returnItems', ri.id), {
        ...stripId(ri),
        createdAt: serverTimestamp(),
      });
    }
    batch.update(doc(db, 'shops', uid, 'sales', sale.id), {
      status: nextSaleStatus,
      updatedAt: serverTimestamp(),
    });
    for (const si of updatedSaleItems) {
      batch.update(doc(db, 'shops', uid, 'saleItems', si.id), {
        returnedQuantity: si.returnedQuantity,
        updatedAt: serverTimestamp(),
      });
    }
    for (const prod of updatedProducts) {
      batch.update(doc(db, 'shops', uid, 'products', prod.id), {
        stock: prod.stock,
        updatedAt: serverTimestamp(),
      });
    }
    for (const mov of movements) {
      batch.set(doc(db, 'shops', uid, 'stockMovements', mov.id), {
        ...stripId(mov),
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return { returnRecord, returnItems };
  } catch (err) {
    if (isNetworkFailure(err)) {
      await queueOfflineOperation('PROCESS_RETURN', {
        returnRecord,
        returnItems,
        saleId: sale.id,
        nextSaleStatus,
        updatedSaleItems,
        updatedProducts,
        movements,
      });
      return { returnRecord, returnItems };
    }
    handleFirestoreError(err, OperationType.WRITE, `shops/${uid}/returns/${returnRecord.id}`);
  }
}

// ==================== EXPENSES ====================

export async function createExpense(
  uid: string,
  input: { title: string; category: string; amount: number; notes?: string; incurredAt?: string }
): Promise<Expense> {
  if (input.amount < 0) {
    throw new Error('Expense amount cannot be negative.');
  }
  const id = generateId('exp');
  const expense: Expense = {
    id,
    ownerId: uid,
    title: input.title.trim().slice(0, 120),
    category: input.category.trim().slice(0, 64) || 'General',
    amount: Number(input.amount),
    notes: (input.notes || '').trim().slice(0, FIELD_LIMITS.NOTES_MAX),
    incurredAt: input.incurredAt || new Date().toISOString(),
  };

  await idbPut('expenses', expense);

  if (!navigator.onLine) {
    await queueOfflineOperation('CREATE_EXPENSE', { expense });
    return expense;
  }

  try {
    await setDoc(doc(db, 'shops', uid, 'expenses', id), {
      ...stripId(expense),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return expense;
  } catch (err) {
    if (isNetworkFailure(err)) {
      await queueOfflineOperation('CREATE_EXPENSE', { expense });
      return expense;
    }
    handleFirestoreError(err, OperationType.CREATE, `shops/${uid}/expenses/${id}`);
  }
}

export async function deleteExpense(uid: string, expenseId: string): Promise<void> {
  await idbDelete('expenses', expenseId);

  if (!navigator.onLine) {
    await queueOfflineOperation('DELETE_EXPENSE', { expenseId });
    return;
  }

  try {
    await deleteDoc(doc(db, 'shops', uid, 'expenses', expenseId));
  } catch (err) {
    if (isNetworkFailure(err)) {
      await queueOfflineOperation('DELETE_EXPENSE', { expenseId });
      return;
    }
    handleFirestoreError(err, OperationType.DELETE, `shops/${uid}/expenses/${expenseId}`);
  }
}

// ==================== DEVICES ====================

export async function setDeviceStatus(
  uid: string,
  deviceId: string,
  status: 'active' | 'revoked'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'shops', uid, 'devices', deviceId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `shops/${uid}/devices/${deviceId}`);
  }
}

export async function removeDeviceRecord(uid: string, deviceId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'shops', uid, 'devices', deviceId));
    await idbDelete('devices', deviceId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `shops/${uid}/devices/${deviceId}`);
  }
}

// ==================== OFFLINE SYNCHRONIZATION ENGINE ====================

export async function processSyncQueue(uid: string): Promise<{
  syncedCount: number;
  conflictsAdded: number;
  remainingCount: number;
}> {
  if (!navigator.onLine) {
    const queue = await idbGetAll<OfflineQueueItem>('syncQueue');
    return { syncedCount: 0, conflictsAdded: 0, remainingCount: queue.length };
  }

  const queue = (await idbGetAll<OfflineQueueItem>('syncQueue')).sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt)
  );

  let syncedCount = 0;
  let conflictsAdded = 0;

  for (const job of queue) {
    try {
      if (job.type === 'SAVE_SHOP') {
        const s = job.payload.settings as ShopSettings;
        await updateDoc(doc(db, 'shops', uid), {
          shopName: s.shopName,
          shopLogo: s.shopLogo || '',
          phone: s.phone || '',
          email: s.email || '',
          address: s.address || '',
          currency: s.currency || 'NGN',
          locale: s.locale || 'en-NG',
          businessInfo: s.businessInfo || '',
          receiptFooter: s.receiptFooter || '',
          lowStockDefault: s.lowStockDefault,
          defaultPaymentMethod: s.defaultPaymentMethod,
          scannerBeep: s.scannerBeep,
          autoFocusScanner: s.autoFocusScanner,
          theme: s.theme,
          updatedAt: serverTimestamp(),
        });
      } else if (job.type === 'CREATE_CATEGORY') {
        const c = job.payload.category as Category;
        const ref = doc(db, 'shops', uid, 'categories', c.id);
        const snap = await getDoc(ref);
        if (!snap.exists()) {
          await setDoc(ref, {
            ...stripId(c),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else if (job.type === 'UPDATE_CATEGORY') {
        const c = job.payload.category as Category;
        await updateDoc(doc(db, 'shops', uid, 'categories', c.id), {
          name: c.name,
          description: c.description || '',
          color: c.color || '#6d28d9',
          updatedAt: serverTimestamp(),
        });
      } else if (job.type === 'DELETE_CATEGORY') {
        await deleteDoc(doc(db, 'shops', uid, 'categories', job.payload.categoryId as string));
      } else if (job.type === 'CREATE_PRODUCT') {
        const p = job.payload.product as Product;
        const mov = job.payload.movement as StockMovement | null;
        const prodRef = doc(db, 'shops', uid, 'products', p.id);
        const existingProd = await getDoc(prodRef);

        if (!existingProd.exists()) {
          // Check barcode conflict on server
          const validBarcodes: string[] = [];
          for (const bc of p.barcodes) {
            const idxSnap = await getDoc(
              doc(db, 'shops', uid, 'barcodeIndex', sanitizeBarcodeKey(bc))
            );
            if (idxSnap.exists() && idxSnap.data().productId !== p.id) {
              const conflict: SyncConflict = {
                id: generateId('conf'),
                type: 'duplicate_barcode',
                productId: p.id,
                productName: p.name,
                message: `Barcode ${bc} already exists on another synced product.`,
                details: `Offline product "${p.name}" skipped duplicate barcode ${bc} during sync.`,
                createdAt: new Date().toISOString(),
                resolved: false,
              };
              await idbPut('syncConflicts', conflict);
              conflictsAdded++;
            } else {
              validBarcodes.push(bc);
            }
          }

          if (validBarcodes.length > 0) {
            const batch = writeBatch(db);
            batch.set(prodRef, {
              ownerId: uid,
              name: p.name,
              primaryBarcode: validBarcodes[0],
              barcodes: validBarcodes,
              categoryId: p.categoryId,
              purchasePrice: p.purchasePrice,
              sellingPrice: p.sellingPrice,
              stock: p.stock,
              unit: p.unit,
              minStockThreshold: p.minStockThreshold,
              expiryDate: p.expiryDate || '',
              description: p.description || '',
              imageUrl: p.imageUrl || '',
              archived: p.archived,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            for (const bc of validBarcodes) {
              batch.set(doc(db, 'shops', uid, 'barcodeIndex', sanitizeBarcodeKey(bc)), {
                ownerId: uid,
                barcode: bc,
                productId: p.id,
                createdAt: serverTimestamp(),
              });
            }
            if (mov) {
              batch.set(doc(db, 'shops', uid, 'stockMovements', mov.id), {
                ...stripId(mov),
                createdAt: serverTimestamp(),
              });
            }
            await batch.commit();
          }
        }
      } else if (job.type === 'UPDATE_PRODUCT') {
        const p = job.payload.product as Product;
        const removed = (job.payload.removedBarcodes as string[]) || [];
        const added = (job.payload.addedBarcodes as string[]) || [];
        const batch = writeBatch(db);
        batch.update(doc(db, 'shops', uid, 'products', p.id), {
          name: p.name,
          primaryBarcode: p.primaryBarcode,
          barcodes: p.barcodes,
          categoryId: p.categoryId,
          purchasePrice: p.purchasePrice,
          sellingPrice: p.sellingPrice,
          unit: p.unit,
          minStockThreshold: p.minStockThreshold,
          expiryDate: p.expiryDate || '',
          description: p.description || '',
          imageUrl: p.imageUrl || '',
          archived: p.archived,
          updatedAt: serverTimestamp(),
        });
        for (const bc of removed) {
          batch.delete(doc(db, 'shops', uid, 'barcodeIndex', sanitizeBarcodeKey(bc)));
        }
        for (const bc of added) {
          batch.set(doc(db, 'shops', uid, 'barcodeIndex', sanitizeBarcodeKey(bc)), {
            ownerId: uid,
            barcode: bc,
            productId: p.id,
            createdAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } else if (job.type === 'ARCHIVE_PRODUCT') {
        await updateDoc(doc(db, 'shops', uid, 'products', job.payload.productId as string), {
          archived: Boolean(job.payload.archived),
          updatedAt: serverTimestamp(),
        });
      } else if (job.type === 'ADJUST_STOCK') {
        const mov = job.payload.movement as StockMovement;
        const delta = Number(job.payload.delta);
        const prodRef = doc(db, 'shops', uid, 'products', mov.productId);
        const prodSnap = await getDoc(prodRef);
        if (prodSnap.exists()) {
          const currentServerStock = Number(prodSnap.data().stock || 0);
          const nextStock = Math.max(0, currentServerStock + delta);
          if (currentServerStock + delta < 0) {
            await idbPut('syncConflicts', {
              id: generateId('conf'),
              type: 'stock_reconciliation',
              productId: mov.productId,
              productName: mov.productName,
              message: `Offline adjustment for ${mov.productName} conflicted with newer stock.`,
              details: `Server had ${currentServerStock} units; offline adjustment delta ${delta} clamped to 0. Reconcile physical count.`,
              createdAt: new Date().toISOString(),
              resolved: false,
            });
            conflictsAdded++;
          }
          const batch = writeBatch(db);
          batch.update(prodRef, { stock: nextStock, updatedAt: serverTimestamp() });
          batch.set(doc(db, 'shops', uid, 'stockMovements', mov.id), {
            ...stripId(mov),
            quantityBefore: currentServerStock,
            quantityAfter: nextStock,
            createdAt: serverTimestamp(),
          });
          await batch.commit();
        }
      } else if (job.type === 'COMPLETE_SALE') {
        const sale = job.payload.sale as Sale;
        const saleItems = job.payload.saleItems as SaleItem[];
        const movements = job.payload.movements as StockMovement[];

        const saleRef = doc(db, 'shops', uid, 'sales', sale.id);
        const existingSale = await getDoc(saleRef);

        if (!existingSale.exists()) {
          const batch = writeBatch(db);
          batch.set(saleRef, {
            ownerId: uid,
            receiptNumber: sale.receiptNumber,
            clientTransactionId: sale.clientTransactionId,
            subtotal: sale.subtotal,
            discountAmount: sale.discountAmount,
            discountReason: sale.discountReason || '',
            totalAmount: sale.totalAmount,
            paymentMethod: sale.paymentMethod,
            amountPaid: sale.amountPaid,
            changeAmount: sale.changeAmount,
            itemCount: sale.itemCount,
            totalCost: sale.totalCost,
            grossProfit: sale.grossProfit,
            status: 'completed',
            deviceId: sale.deviceId,
            deviceName: sale.deviceName,
            soldAt: sale.soldAt,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          for (const si of saleItems) {
            batch.set(doc(db, 'shops', uid, 'saleItems', si.id), {
              ...stripId(si),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          // Reconcile each product's stock against live server stock rather than blind overwrite
          for (const si of saleItems) {
            const prodRef = doc(db, 'shops', uid, 'products', si.productId);
            const prodSnap = await getDoc(prodRef);
            const mov = movements.find((m) => m.productId === si.productId);

            if (prodSnap.exists()) {
              const serverStock = Number(prodSnap.data().stock || 0);
              const rawAfter = serverStock - si.quantity;
              const nextStock = Math.max(0, rawAfter);

              if (rawAfter < 0) {
                await idbPut('syncConflicts', {
                  id: generateId('conf'),
                  type: 'stock_reconciliation',
                  productId: si.productId,
                  productName: si.productName,
                  message: `Offline sale ${sale.receiptNumber} sold ${si.quantity} of ${si.productName}, but server only had ${serverStock}.`,
                  details: `Another device updated inventory while offline. Stock was clamped to 0 — please reconcile physical shelf count.`,
                  createdAt: new Date().toISOString(),
                  resolved: false,
                });
                conflictsAdded++;
              }

              batch.update(prodRef, { stock: nextStock, updatedAt: serverTimestamp() });
              if (mov) {
                batch.set(doc(db, 'shops', uid, 'stockMovements', mov.id), {
                  ...stripId(mov),
                  quantityBefore: serverStock,
                  quantityAfter: nextStock,
                  createdAt: serverTimestamp(),
                });
              }
            }
          }

          await batch.commit();
        }
        await idbPut('sales', { ...sale, offlinePending: false });
      } else if (job.type === 'CREATE_SUPPLIER') {
        const sup = job.payload.supplier as Supplier;
        const ref = doc(db, 'shops', uid, 'suppliers', sup.id);
        if (!(await getDoc(ref)).exists()) {
          await setDoc(ref, {
            ...stripId(sup),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else if (job.type === 'UPDATE_SUPPLIER') {
        const sup = job.payload.supplier as Supplier;
        await updateDoc(doc(db, 'shops', uid, 'suppliers', sup.id), {
          name: sup.name,
          phone: sup.phone || '',
          email: sup.email || '',
          address: sup.address || '',
          notes: sup.notes || '',
          archived: sup.archived,
          updatedAt: serverTimestamp(),
        });
      } else if (job.type === 'CREATE_PURCHASE') {
        const purchase = job.payload.purchase as Purchase;
        const purchaseItems = job.payload.purchaseItems as PurchaseItem[];
        const movements = (job.payload.movements as StockMovement[]) || [];
        const purRef = doc(db, 'shops', uid, 'purchases', purchase.id);
        if (!(await getDoc(purRef)).exists()) {
          const batch = writeBatch(db);
          batch.set(purRef, {
            ...stripId(purchase),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          for (const pi of purchaseItems) {
            batch.set(doc(db, 'shops', uid, 'purchaseItems', pi.id), {
              ...stripId(pi),
              createdAt: serverTimestamp(),
            });
          }
          if (purchase.status === 'received') {
            for (const pi of purchaseItems) {
              const prodRef = doc(db, 'shops', uid, 'products', pi.productId);
              const prodSnap = await getDoc(prodRef);
              if (prodSnap.exists()) {
                const cur = Number(prodSnap.data().stock || 0);
                batch.update(prodRef, {
                  stock: cur + pi.quantity,
                  purchasePrice: pi.unitCost,
                  updatedAt: serverTimestamp(),
                });
              }
            }
            for (const mov of movements) {
              batch.set(doc(db, 'shops', uid, 'stockMovements', mov.id), {
                ...stripId(mov),
                createdAt: serverTimestamp(),
              });
            }
          }
          await batch.commit();
        }
      } else if (job.type === 'RECEIVE_PURCHASE') {
        const purchaseId = job.payload.purchaseId as string;
        const receivedAt = job.payload.receivedAt as string;
        const updatedProducts = job.payload.updatedProducts as Product[];
        const movements = job.payload.movements as StockMovement[];
        const purRef = doc(db, 'shops', uid, 'purchases', purchaseId);
        const purSnap = await getDoc(purRef);
        if (purSnap.exists() && purSnap.data().status === 'pending') {
          const batch = writeBatch(db);
          batch.update(purRef, {
            status: 'received',
            receivedAt,
            updatedAt: serverTimestamp(),
          });
          for (const prod of updatedProducts) {
            const prodRef = doc(db, 'shops', uid, 'products', prod.id);
            const pSnap = await getDoc(prodRef);
            if (pSnap.exists()) {
              const mov = movements.find((m) => m.productId === prod.id);
              const delta = mov ? mov.quantityChanged : 0;
              batch.update(prodRef, {
                stock: Number(pSnap.data().stock || 0) + delta,
                purchasePrice: prod.purchasePrice,
                updatedAt: serverTimestamp(),
              });
            }
          }
          for (const mov of movements) {
            batch.set(doc(db, 'shops', uid, 'stockMovements', mov.id), {
              ...stripId(mov),
              createdAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
      } else if (job.type === 'UPDATE_PURCHASE_PAYMENT') {
        await updateDoc(doc(db, 'shops', uid, 'purchases', job.payload.purchaseId as string), {
          paymentStatus: job.payload.paymentStatus,
          amountPaid: job.payload.amountPaid,
          updatedAt: serverTimestamp(),
        });
      } else if (job.type === 'PROCESS_RETURN') {
        const returnRecord = job.payload.returnRecord as ReturnRecord;
        const returnItems = job.payload.returnItems as ReturnItem[];
        const saleId = job.payload.saleId as string;
        const nextSaleStatus = job.payload.nextSaleStatus as string;
        const updatedSaleItems = job.payload.updatedSaleItems as SaleItem[];
        const movements = (job.payload.movements as StockMovement[]) || [];

        const retRef = doc(db, 'shops', uid, 'returns', returnRecord.id);
        if (!(await getDoc(retRef)).exists()) {
          const batch = writeBatch(db);
          batch.set(retRef, { ...stripId(returnRecord), createdAt: serverTimestamp() });
          for (const ri of returnItems) {
            batch.set(doc(db, 'shops', uid, 'returnItems', ri.id), {
              ...stripId(ri),
              createdAt: serverTimestamp(),
            });
          }
          batch.update(doc(db, 'shops', uid, 'sales', saleId), {
            status: nextSaleStatus,
            updatedAt: serverTimestamp(),
          });
          for (const si of updatedSaleItems) {
            batch.update(doc(db, 'shops', uid, 'saleItems', si.id), {
              returnedQuantity: si.returnedQuantity,
              updatedAt: serverTimestamp(),
            });
          }
          for (const ri of returnItems) {
            if (ri.condition === 'resalable') {
              const prodRef = doc(db, 'shops', uid, 'products', ri.productId);
              const pSnap = await getDoc(prodRef);
              if (pSnap.exists()) {
                batch.update(prodRef, {
                  stock: Number(pSnap.data().stock || 0) + ri.quantity,
                  updatedAt: serverTimestamp(),
                });
              }
            }
          }
          for (const mov of movements) {
            batch.set(doc(db, 'shops', uid, 'stockMovements', mov.id), {
              ...stripId(mov),
              createdAt: serverTimestamp(),
            });
          }
          await batch.commit();
        }
      } else if (job.type === 'CREATE_EXPENSE') {
        const exp = job.payload.expense as Expense;
        const ref = doc(db, 'shops', uid, 'expenses', exp.id);
        if (!(await getDoc(ref)).exists()) {
          await setDoc(ref, {
            ...stripId(exp),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else if (job.type === 'DELETE_EXPENSE') {
        await deleteDoc(doc(db, 'shops', uid, 'expenses', job.payload.expenseId as string));
      }

      await idbDelete('syncQueue', job.id);
      syncedCount++;
    } catch (err) {
      if (isNetworkFailure(err)) {
        break;
      }
      await idbPut('syncQueue', {
        ...job,
        attempts: job.attempts + 1,
        lastError: err instanceof Error ? err.message : String(err),
      });
      await idbPut('syncConflicts', {
        id: generateId('conf'),
        type: 'sync_error',
        message: `Sync failed for queued operation (${job.type}).`,
        details: err instanceof Error ? err.message : String(err),
        createdAt: new Date().toISOString(),
        resolved: false,
      });
      conflictsAdded++;
      await idbDelete('syncQueue', job.id);
    }
  }

  const remaining = await idbGetAll<OfflineQueueItem>('syncQueue');

  // Update device sync heartbeat
  try {
    const devId = localStorage.getItem('shopflow_device_id');
    if (devId && navigator.onLine) {
      await updateDoc(doc(db, 'shops', uid, 'devices', devId), {
        pendingCount: remaining.length,
        lastSyncAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Heartbeat failure is non-fatal
  }

  return {
    syncedCount,
    conflictsAdded,
    remainingCount: remaining.length,
  };
}

// ==================== STARTER PROVISION CATALOG ====================

export async function seedStarterProvisionCatalog(
  uid: string,
  deviceId: string,
  deviceName: string
): Promise<void> {
  const grainsCat = await createCategory(uid, {
    name: 'Grains & Staples',
    description: 'Rice, beans, garri, semovita and dry staples',
    color: '#6d28d9',
  });
  const oilCat = await createCategory(uid, {
    name: 'Cooking Oils & Condiments',
    description: 'Vegetable oil, palm oil, seasoning cubes and tomato paste',
    color: '#d97706',
  });
  const bevCat = await createCategory(uid, {
    name: 'Beverages & Dairy',
    description: 'Evaporated milk, cocoa drinks, tea and breakfast cereals',
    color: '#0284c7',
  });

  await createProduct(uid, deviceId, deviceName, {
    name: 'Golden Harvest Parboiled Rice (5kg)',
    barcodes: ['8851234567890'],
    categoryId: grainsCat.id,
    purchasePrice: 8200,
    sellingPrice: 9500,
    stock: 24,
    unit: 'bag',
    minStockThreshold: 6,
    description: '5kg long grain parboiled rice retail sack',
    imageUrl: '/src/assets/images/provision_rice_bag_1794915409723.jpg',
  });

  await createProduct(uid, deviceId, deviceName, {
    name: 'Golden Harvest Vegetable Oil (2L)',
    barcodes: ['6151100223344'],
    categoryId: oilCat.id,
    purchasePrice: 4100,
    sellingPrice: 4850,
    stock: 18,
    unit: 'bottle',
    minStockThreshold: 5,
    description: '2-liter refined pure vegetable cooking oil',
    imageUrl: '/src/assets/images/provision_cooking_oil_1794915410937.jpg',
  });

  await createProduct(uid, deviceId, deviceName, {
    name: 'Evaporated Milk & Cocoa Pack',
    barcodes: ['6159988776655'],
    categoryId: bevCat.id,
    purchasePrice: 2800,
    sellingPrice: 3400,
    stock: 30,
    unit: 'pack',
    minStockThreshold: 8,
    description: 'Breakfast dairy milk tin and cocoa beverage combo',
    imageUrl: '/src/assets/images/provision_beverages_milk_1794915409192.jpg',
  });

  await createSupplier(uid, {
    name: 'Kano & Lagos Wholesale Provisions Ltd',
    phone: '+234 803 441 9022',
    email: 'orders@klwholesale.ng',
    address: 'Plot 14, Mile 12 Commodity Market, Lagos',
    notes: 'Primary supplier for rice, cooking oil, and canned goods.',
  });
}
