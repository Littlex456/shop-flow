# ShopFlow Firestore Security Specification

## 1. Data Invariants
1. **Owner-Only Isolation**: Every document in `/shops/{shopId}` and its subcollections must belong exclusively to `request.auth.uid == shopId` with `email_verified == true` and `ownerId == request.auth.uid`.
2. **Master Gate Relational Sync**: Every single-document `get`, `create`, `update`, and `delete` on subcollections verifies the parent `/shops/{shopId}` document exists and is owned by `request.auth.uid`.
3. **Immutable Historical Sales & Movements**: Completed sales (`sales`, `saleItems`) cannot have prices, totals, or items silently modified; only `status` / `returnedQuantity` may transition forward during a verified return. `stockMovements`, `returnRecords`, and `returnItems` are strictly append-only (never updated or deleted).
4. **Non-Negative Financials & Inventory**: Product `purchasePrice`, `sellingPrice`, and `stock` cannot be negative. Sale totals and line quantities must be positive.
5. **Barcode Uniqueness & Bounded Arrays**: Product `barcodes` is bounded to 1–10 strings (`<= 64` chars each), and `barcodeIndex` documents tie each barcode key uniquely to its product.
6. **Temporal Integrity & Immutable Ownership**: `createdAt` equals `request.time` on create and never changes; `updatedAt` equals `request.time` on update; `ownerId` is immutable.
7. **PII Isolation**: Shop contact details and supplier phone/email/address are strictly locked to the verified shop owner (`isShopOwner(shopId)`).

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Unauthenticated Read/Write**: `{}` without `request.auth` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Valid UID with `email_verified: false` creating `/shops/{uid}` -> `PERMISSION_DENIED`.
3. **Cross-Tenant Access**: Authenticated user B reading `/shops/{userA_uid}/products/p1` -> `PERMISSION_DENIED`.
4. **OwnerId Spoofing**: Authenticated user A writing `/shops/{userA_uid}/products/p1` with `ownerId: "userB_uid"` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: Creating a product with `{ ...validProduct, isAdmin: true }` -> `PERMISSION_DENIED` (`hasOnly` check fails).
6. **ID Poisoning**: Writing to `/shops/{uid}/products/` with a 200-char or `$bad!id` document ID -> `PERMISSION_DENIED` (`isValidId` fails).
7. **Negative Stock / Price Bypass**: Creating a product with `stock: -5` or `sellingPrice: -100` -> `PERMISSION_DENIED`.
8. **Client Timestamp Forgery**: Creating a sale with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
9. **Silent Sale Tampering**: Updating `totalAmount` or `grossProfit` on an existing `/shops/{uid}/sales/{saleId}` -> `PERMISSION_DENIED` (only `status`, `updatedAt` allowed via return transition).
10. **Stock Movement Deletion**: Deleting `/shops/{uid}/stockMovements/{id}` -> `PERMISSION_DENIED` (append-only audit log).
11. **Terminal State Mutation**: Updating a `received` purchase back to `pending` or modifying a `fully_returned` sale -> `PERMISSION_DENIED`.
12. **Unbounded Array / Resource Exhaustion**: Writing a product with 25 barcodes or 200KB description -> `PERMISSION_DENIED`.
