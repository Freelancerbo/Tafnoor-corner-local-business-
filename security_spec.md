# Tafnoor Corner — Firestore Security Specification

## 1. Data Invariants
1. Public visitors can ONLY read `store_settings/default`, `categories`, active `products` (`isActive == true`), and approved `feedback` (`isApproved == true`).
2. Wholesale `costPrice` and `supplierId` live strictly inside `admin_product_meta` (admin read/write only) — never inside public `products`.
3. Public visitors can submit `demands` strictly with `status == 'New'`, bounded strings, and NO read/list/update/delete access.
4. Public visitors can submit `feedback` strictly with `isApproved == false`, rating `1..5`, bounded strings, and NO unapproved read/update/delete access.
5. `orders`, `customers`, `suppliers`, `coupons`, and `admin_product_meta` are strictly restricted to verified admin users (`email_verified == true` and owner email or `/admins/{uid}`).
6. All single-document operations enforce `isValidId(id)` (`^[a-zA-Z0-9_-]+$`, size `<= 128`).
7. All writes enforce strict `hasAll`/`hasOnly` key allowlists and explicit type + length bounds.

## 2. Adversarial "Dirty Dozen" Payloads (All MUST Return PERMISSION_DENIED)
1. Unauthenticated write to `/products/1` with `{ title: "Hacked", price: 1 }`.
2. Unauthenticated read of `/orders/1` or `/customers/1` or `/suppliers/1` or `/coupons/1` or `/admin_product_meta/1`.
3. Public `feedback` create attempting self-approval: `{ customerName: "Bot", rating: 5, message: "Fake review", isApproved: true }`.
4. Public `feedback` create with rating `99` or negative `-1`.
5. Public `feedback` create with extra shadow field `{ ..., role: "admin" }`.
6. Public `demand` create attempting forged status `{ itemName: "Item", customerName: "Bot", status: "Added" }`.
7. Public `list` query on `/demands` attempting to scrape customer phone numbers.
8. Public `list` query on `/products` without `where('isActive', '==', true)` attempting to view hidden drafts.
9. Public `list` query on `/feedback` without `where('isApproved', '==', true)` attempting to read pending reviews.
10. Spoofed admin email with `email_verified: false` attempting to write `/categories/1`.
11. Poisoned oversized document ID (`"a".repeat(200)`) on `/demands/{id}`.
12. Shadow update adding `costPrice: 1` onto `/products/1` even by an authenticated account.
