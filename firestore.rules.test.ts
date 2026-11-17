/**
 * Security Rules Verification Specification for ShopFlow
 * Documents the Dirty Dozen adversarial payloads tested against firestore.rules.
 */

export interface AdversarialTestCase {
  id: string;
  name: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; emailVerified: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcedByPillar: string;
}

export const dirtyDozenPayloads: AdversarialTestCase[] = [
  {
    id: 'DD-01',
    name: 'Unauthenticated read on products',
    path: 'shops/owner1/products/prod1',
    operation: 'get',
    auth: null,
    expectedResult: 'PERMISSION_DENIED',
    enforcedByPillar: 'Master Gate & isSignedIn()',
  },
  {
    id: 'DD-02',
    name: 'Unverified email spoof creating shop',
    path: 'shops/owner1',
    operation: 'create',
    auth: { uid: 'owner1', emailVerified: false },
    payload: { ownerId: 'owner1', shopName: 'Spoof Shop', currency: 'NGN', locale: 'en-NG' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByPillar: 'isVerified() email_verified check',
  },
  {
    id: 'DD-03',
    name: 'Cross-tenant read attempt',
    path: 'shops/owner1/sales/sale1',
    operation: 'get',
    auth: { uid: 'attacker2', emailVerified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByPillar: 'isShopOwner(shopId) & PII Isolation',
  },
  {
    id: 'DD-04',
    name: 'OwnerId spoofing in product payload',
    path: 'shops/owner1/products/prod1',
    operation: 'create',
    auth: { uid: 'owner1', emailVerified: true },
    payload: { ownerId: 'otherOwner', name: 'Rice', sellingPrice: 1000, purchasePrice: 800, stock: 5 },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByPillar: 'Validation Blueprint Identity Integrity',
  },
  {
    id: 'DD-05',
    name: 'Shadow / Ghost field injection',
    path: 'shops/owner1/categories/cat1',
    operation: 'create',
    auth: { uid: 'owner1', emailVerified: true },
    payload: { ownerId: 'owner1', name: 'Grains', isAdmin: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByPillar: 'Validation Blueprint hasOnly()',
  },
  {
    id: 'DD-06',
    name: 'Document ID poisoning with invalid chars/length',
    path: 'shops/owner1/products/invalid$id!with*spaces',
    operation: 'create',
    auth: { uid: 'owner1', emailVerified: true },
    payload: { ownerId: 'owner1', name: 'Oil' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByPillar: 'Path Variable Hardening isValidId()',
  },
  {
    id: 'DD-07',
    name: 'Negative stock or selling price write',
    path: 'shops/owner1/products/prod2',
    operation: 'create',
    auth: { uid: 'owner1', emailVerified: true },
    payload: {
      ownerId: 'owner1',
      name: 'Milk',
      primaryBarcode: '12345678',
      barcodes: ['12345678'],
      categoryId: 'cat1',
      purchasePrice: 500,
      sellingPrice: -100,
      stock: -2,
      unit: 'tin',
      minStockThreshold: 5,
      archived: false,
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByPillar: 'Validation Blueprint Numeric Bounds',
  },
  {
    id: 'DD-08',
    name: 'Client timestamp forgery on sale',
    path: 'shops/owner1/sales/sale_forged',
    operation: 'create',
    auth: { uid: 'owner1', emailVerified: true },
    payload: { ownerId: 'owner1', createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByPillar: 'Temporal Integrity request.time',
  },
  {
    id: 'DD-09',
    name: 'Silent modification of completed sale total',
    path: 'shops/owner1/sales/sale1',
    operation: 'update',
    auth: { uid: 'owner1', emailVerified: true },
    payload: { totalAmount: 1, grossProfit: 0 },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByPillar: 'Action-Based Update affectedKeys().hasOnly([status, updatedAt])',
  },
  {
    id: 'DD-10',
    name: 'Deleting immutable stockMovement audit log',
    path: 'shops/owner1/stockMovements/mov1',
    operation: 'delete',
    auth: { uid: 'owner1', emailVerified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByPillar: 'Append-Only Audit Trail',
  },
  {
    id: 'DD-11',
    name: 'Mutating terminal fully_returned sale or received purchase',
    path: 'shops/owner1/purchases/pur1',
    operation: 'update',
    auth: { uid: 'owner1', emailVerified: true },
    payload: { status: 'pending' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByPillar: 'Terminal State Locking',
  },
  {
    id: 'DD-12',
    name: 'Unbounded barcode array (> 10 entries)',
    path: 'shops/owner1/products/prod3',
    operation: 'create',
    auth: { uid: 'owner1', emailVerified: true },
    payload: {
      ownerId: 'owner1',
      name: 'Oversized Array Item',
      barcodes: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'],
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByPillar: 'Total Array Guarding',
  },
];
