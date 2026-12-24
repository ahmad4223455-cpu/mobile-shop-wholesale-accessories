# Security Specification — SHAHZAD WEB DEVELOPER

## 1. Data Invariants
1. **Strict Multi-Tenant Isolation**: Every record in `products`, `customers`, `invoices`, `invoiceItems`, `payments`, and `stockTransactions` MUST carry an immutable `tenantId` matching the authenticated owner's assigned `shopId` in `users/{uid}`.
2. **Verified Super Admin Separation**: Only verified Super Admin emails (`ahmad4223455@gmail.com` / `ahmad4223455@mail.com` with `email_verified == true`) can create, edit, activate, deactivate, block, unblock, renew, or delete `shops` and `subscriptions`. Super Admin has NO access to shop business records (`products`, `customers`, `invoices`, `invoiceItems`, `payments`, `stockTransactions`).
3. **Server-Side Subscription & Status Enforcement**: Every read/write on tenant business collections verifies `shops/{shopId}.status == 'active'`, `subscriptions/{shopId}.status == 'active'`, and either `isLifetime == true` or `expiresAt > request.time`.
4. **No Self-Assigned Roles**: A user cannot create or update their own `users/{uid}` document to `super_admin` unless their verified token email matches the Super Admin list. A `shop_owner` can only link to a `shopId` whose `loginEmail` matches their verified email.
5. **Immutable Financial Ledgers**: `invoiceItems`, `payments`, `stockTransactions`, and `subscriptions/{shopId}/logs` are strictly append-only (no client update or delete). Invoices cannot have their line totals, discounts, or customer references altered after creation.
6. **Immutable Developer Branding**: Developer footer (`SHAHZAD WEB DEVELOPER / 03170670155`) is hardcoded into the receipt printer component and cannot be edited or removed via `shops` updates.

## 2. Adversarial "Dirty Dozen" Payloads (All Rejected with `PERMISSION_DENIED`)
1. **Cross-Tenant Read**: Shop A owner tries to read `products` where `tenantId == 'SHP_SHOP_B'`.
2. **Cross-Tenant Write**: Shop A owner creates a customer doc with `tenantId: 'SHP_SHOP_B'`.
3. **Role Escalation**: Shop owner writes `{ role: 'super_admin', shopId: '' }` to `users/{ownUid}`.
4. **Email Spoofing**: Unverified token (`email_verified: false`) with email `ahmad4223455@gmail.com` attempts to list `shops`.
5. **Expired Subscription Access**: Shop owner whose `subscriptions/{shopId}.expiresAt < request.time` attempts to create an invoice.
6. **Blocked Shop Access**: Shop owner whose `shops/{shopId}.status == 'blocked'` attempts to read `customers`.
7. **Self-Renewal Exploit**: Shop owner attempts to update `subscriptions/{shopId}` to `{ plan: 'lifetime', isLifetime: true }`.
8. **Shadow Field Injection**: Client creates a `Product` with an extra field `{ isAdminApproved: true }`.
9. **ID Poisoning**: Client writes a document with a 300-character ID or invalid symbols (`../evil`).
10. **Tampering Historic Payment**: Shop owner attempts to `update` or `delete` a `payments/{paymentId}` document.
11. **Backdated Invoice Timestamp**: Client attempts to create an invoice with a forged `createdAt` timestamp instead of `request.time`.
12. **Blanket Shop Listing**: Shop owner calls `list` on `shops` without filtering `loginEmail == ownEmail`.
