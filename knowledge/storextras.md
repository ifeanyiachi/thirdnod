# Thirdnod — Store Credit & Gift Link System

## Overview

A platform-level store credit system that lets users purchase credits as gifts and spend credits at checkout. Built on two core mechanisms:

1. **Store Credit Wallet** — per-user NGN balance with full transaction ledger
2. **Gift Links** — general-purpose claimable links (token-based) for delivering store credits and physical gifts to recipients

### Entry Points

| Action | Where | Behavior |
|---|---|---|
| **Buy credit as gift** | Shop → Credits category | Always generates a shareable gift link |
| **Deposit credit for self** | Wallet page → Deposit button | Purchases credit, auto-claims immediately |
| **Spend credit** | Checkout | Apply wallet balance to reduce/eliminate card payment |
| **Claim a gift** | `/gift/claim/{token}` | Recipient claims credits and/or provides shipping address |

---

## Data Model

### New Enums

```
productTypeEnum        = ['physical', 'digital', 'store_credit']
storeCreditTxTypeEnum  = ['purchase_self', 'gift_claimed', 'checkout_spend', 'refund', 'admin_adjustment', 'expired']
giftLinkStatusEnum     = ['pending', 'claimed', 'expired', 'cancelled']
```

### Modified Enums

```
cartItemTypeEnum      += 'store_credit'
paymentProviderEnum   += 'store_credit'
```

### New Tables

#### `storeCreditWallets`

One wallet per user. NGN only (for now).

| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK |
| userId | uuid | FK → users, unique |
| balance | decimal(12,2) | default 0, CHECK >= 0 |
| currencyCode | varchar(3) | default 'NGN' |
| createdAt | timestamp | default now |
| updatedAt | timestamp | default now |

#### `storeCreditTransactions`

Immutable ledger. Every wallet mutation gets a row.

| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| walletId | uuid | FK → storeCreditWallets |
| type | storeCreditTxTypeEnum | |
| amount | decimal(12,2) | positive = credit, negative = debit |
| balanceAfter | decimal(12,2) | snapshot after this transaction |
| referenceType | varchar(50) | `order`, `gift_link`, `admin` |
| referenceId | uuid | links to the source record |
| description | varchar(500) | human-readable explanation |
| expiresAt | timestamp | 12 months from claim/deposit |
| createdAt | timestamp | default now |

#### `giftLinks`

General-purpose claimable links. Works for store credits, physical products, or mixed orders.

| Column | Type | Notes |
|---|---|---|
| id | uuid | PK |
| token | varchar(64) | unique, crypto-random |
| orderId | uuid | FK → orders |
| status | giftLinkStatusEnum | default 'pending' |
| claimPasswordHash | varchar(255) | nullable, bcrypt hashed |
| createdByUserId | uuid | FK → users (buyer) |
| claimedByUserId | uuid | nullable, FK → users (recipient) |
| claimedAt | timestamp | nullable |
| expiresAt | timestamp | link claim deadline |
| createdAt | timestamp | default now |

### Modified Tables

#### `products` — New columns

| Column | Type | Notes |
|---|---|---|
| productType | productTypeEnum | default 'physical' |
| isCustomAmount | boolean | default false; when true, buyer enters amount |
| customAmountMax | decimal(10,2) | nullable; max allowed custom credit amount |

#### `productCategories` — New column

| Column | Type | Notes |
|---|---|---|
| isSystemCategory | boolean | default false; system categories cannot be deleted |

#### `cartItems` — New column

| Column | Type | Notes |
|---|---|---|
| storeCreditAmount | decimal(10,2) | nullable; for custom-amount credit products |

#### `orderItems` — New column

| Column | Type | Notes |
|---|---|---|
| storeCreditAmount | decimal(10,2) | nullable; captures actual credit value |

#### `orders` — New column

| Column | Type | Notes |
|---|---|---|
| storeCreditApplied | decimal(12,2) | default 0; how much wallet credit was used |

### Platform Settings (existing `platformSettings` table)

| Key | Value | Purpose |
|---|---|---|
| `store_credit_max_balance` | `{ "amount": 500000, "currency": "NGN" }` | Maximum wallet balance per user |
| `gift_link_expiry_days` | `{ "days": 90 }` | Default claim deadline for gift links |

### System Seed Data

A `productCategories` row seeded on first migration:
- **name**: "Credits"
- **slug**: "credits"
- **isSystemCategory**: true
- Protected from admin deletion

---

## Flows

### Flow 1: Admin Creates Store Credit Product

1. Admin navigates to product management
2. Selects product type: "Store Credit"
3. Configures either:
   - **Fixed amount**: sets `basePrice` to the credit denomination (e.g., ₦5,000)
   - **Custom amount**: enables `isCustomAmount`, sets `customAmountMax` (e.g., ₦100,000)
4. Product auto-assigned to "Credits" system category
5. `productType = 'store_credit'` — no shipping, no stock tracking
6. Product appears in shop under Credits category

### Flow 2: User Purchases Store Credit as Gift (Shop)

1. User browses Shop → Credits category
2. Selects a credit product (fixed or custom amount)
3. If custom amount: enters desired value (validated against `customAmountMax`)
4. Adds to cart with `itemType = 'store_credit'`
5. Checks out — optionally sets a **claim password** for the gift link
6. Pays via Paystack
7. On payment confirmation (webhook):
   - Gift link created with crypto-random token
   - Link expiry set per `gift_link_expiry_days` platform setting
   - Store credit value held (not credited to any wallet yet)
8. Buyer receives the gift link URL: `/gift/claim/{token}`
9. Buyer shares the link with the intended recipient

### Flow 3: User Deposits Store Credit for Self (Wallet)

1. User navigates to Wallet page (clicks balance in sidebar)
2. Clicks **"Deposit"** button
3. Selects credit amount (from available credit products or custom amount)
4. Pays via Paystack
5. On payment confirmation:
   - Gift link created and **immediately auto-claimed** (claimedByUserId = buyer)
   - Wallet created if first deposit
   - Balance credited, ledger entry: `type = 'purchase_self'`
   - `expiresAt = now + 12 months`
6. Balance updates in sidebar immediately

### Flow 4: Recipient Claims Gift Link

1. Recipient opens `/gift/claim/{token}`
2. System validates: link exists, not expired, not already claimed
3. If **password-protected**: recipient enters claim password
4. If **not authenticated**: redirected to login/signup, then back to claim page
5. On claim:
   - **Store credit items** → check max balance cap. If would exceed: **reject claim, display reason**. Otherwise: create wallet if needed, credit amount, ledger entry `type = 'gift_claimed'`, `expiresAt = now + 12 months`
   - **Physical items** → collect recipient's shipping address, update order with fulfillment details, begin shipping process
   - **Mixed orders** → both of the above
6. Gift link updated: `status = 'claimed'`, `claimedByUserId`, `claimedAt`
7. Buyer notified that their gift was claimed

### Flow 5: Checkout with Store Credit

1. User proceeds to checkout with items in cart
2. If user has wallet balance > 0, checkout shows: **"Apply store credit (₦X,XXX available)"**
3. User toggles to apply credit
4. System calculates: `creditToApply = min(walletBalance, orderTotal)`
5. Three scenarios:
   - **Credit covers full total** → single `payments` row with `provider = 'store_credit'`, no Paystack
   - **Partial coverage** → two `payments` rows: `store_credit` + `paystack` for remainder
   - **No credit used** → standard Paystack flow (unchanged)
6. `orders.storeCreditApplied` records the credit amount used
7. Wallet debited atomically inside the order transaction
8. Ledger entry: `type = 'checkout_spend'`, negative amount

### Flow 6: Refund

1. Order cancelled or refunded
2. If `storeCreditApplied > 0`: credit returned to user's wallet
3. Ledger entry: `type = 'refund'`, positive amount, references original order
4. Card portion refunded via Paystack (existing flow)
5. New `expiresAt` set to 12 months from refund date

### Flow 7: Gift Link Expiry

1. Scheduled job runs periodically (e.g., daily)
2. Finds gift links where `status = 'pending'` and `expiresAt < now`
3. Marks them `status = 'expired'`
4. Store credit value from expired links → refunded to **buyer's** wallet
5. Ledger entry: `type = 'refund'`, references the expired gift link
6. Buyer notified that their gift link expired and credit was returned

### Flow 8: Credit Expiry

1. Scheduled job runs periodically (e.g., daily)
2. Finds `storeCreditTransactions` where `expiresAt < now` and positive amount not yet expired
3. Debits the expired amount from wallet
4. Ledger entry: `type = 'expired'`, negative amount
5. User notified of credit expiration

### Flow 9: Admin Adjustments

1. Admin navigates to user management → selects user → wallet
2. Can **grant** or **deduct** credit with a reason
3. Balance check on grant: respects max balance cap
4. Ledger entry: `type = 'admin_adjustment'`, references admin user ID
5. Description captures the admin's stated reason

---

## UI Components

### Sidebar (modified)

- Below the nav links, above the bottom section
- Shows wallet balance: **"₦X,XXX"** with a wallet icon
- Clickable → navigates to `/wallet`
- Only visible when user has a wallet (or always visible with ₦0?)

### Wallet Page (`/wallet`)

- **Header**: "Wallet" with current balance prominently displayed
- **Deposit button**: opens deposit flow (select amount → pay)
- **Transaction ledger**: paginated list showing:
  - Date
  - Type (with human-readable label: "Deposit", "Gift received", "Purchase", "Refund", etc.)
  - Amount (green for credit, red for debit)
  - Balance after
  - Description
  - Expiry date (if applicable)
- **Pending gifts**: list of unclaimed gift links the user has purchased, with:
  - Link URL (copyable)
  - Amount
  - Status (pending/claimed/expired)
  - Created date
  - Expiry date

### Gift Claim Page (`/gift/claim/{token}`)

- **Valid link**: shows gift details (what's included, who sent it)
- **Password prompt**: if protected, shows password input first
- **Auth gate**: if not logged in, shows login/signup buttons with return URL
- **Claim button**: processes the claim
- **Error states**: expired, already claimed, max balance exceeded
- **Success state**: shows what was claimed, link to wallet

### Shop — Credits Category

- Credits category appears in shop navigation
- Store credit products displayed with distinct visual treatment
- Custom-amount products show an amount input field
- No shipping information needed at checkout for credit-only orders

### Checkout Modifications

- Credit toggle appears when user has wallet balance
- Shows available balance and how much will be applied
- Updates order total in real-time
- If credit covers full amount, hides payment form

---

## New Files

### Main repo (`thirdnod`)

| File | Purpose |
|---|---|
| `src/lib/db/schema/store-credits.ts` | `storeCreditWallets` + `storeCreditTransactions` tables |
| `src/lib/db/schema/gift-links.ts` | `giftLinks` table |
| `src/lib/store-credit.functions.ts` | Wallet CRUD, balance checks, credit/debit operations |
| `src/lib/gift-link.functions.ts` | Create, validate, claim gift links |
| `src/routes/_protected/wallet.tsx` | Wallet page with balance + ledger + deposit |
| `src/routes/gift/claim/$token.tsx` | Gift claim page (works for auth + unauth) |
| `src/components/wallet/deposit-modal.tsx` | Deposit flow modal |
| `src/components/wallet/transaction-list.tsx` | Ledger display component |
| `src/components/wallet/gift-links-list.tsx` | Unclaimed gift links management |
| `src/components/shop/credit-amount-input.tsx` | Custom amount input for variable credits |
| `src/components/checkout/credit-toggle.tsx` | Apply store credit at checkout |

### Admin repo (`thirdnodadmin`)

| File | Purpose |
|---|---|
| `src/lib/admin-store-credit.functions.ts` | Admin CRUD for credit products, settings, adjustments |
| `src/lib/db/schema/store-credits.ts` | Schema mirror (same tables, kept in sync) |
| `src/lib/db/schema/gift-links.ts` | Schema mirror (same tables, kept in sync) |
| Admin UI routes/components | TBD — admin pages for credit product management, settings, user wallet views |

---

## Phased Implementation

### Phase 1: Foundation (Schema + Wallet Engine)

**Goal**: Database tables exist, wallet credit/debit works, platform settings configured.

**Tasks**:
1. Add new enums to `src/lib/db/schema/enums.ts`
2. Extend existing enums (`cartItemTypeEnum`, `paymentProviderEnum`)
3. Create `src/lib/db/schema/store-credits.ts` (wallets + transactions tables)
4. Create `src/lib/db/schema/gift-links.ts` (gift links table)
5. Add new columns to `products`, `productCategories`, `cartItems`, `orderItems`, `orders`
6. Update barrel export `src/lib/db/schema/index.ts`
7. Generate and run migration (`pnpm db:generate`, `pnpm db:push`)
8. Seed "Credits" system category
9. Seed platform settings (`store_credit_max_balance`, `gift_link_expiry_days`)
10. Build wallet engine in `src/lib/store-credit.functions.ts`:
    - `getWallet(userId)` — returns wallet or null
    - `getOrCreateWallet(userId)` — upsert
    - `creditWallet(userId, amount, txType, ref, description)` — with max balance check
    - `debitWallet(userId, amount, txType, ref, description)` — with sufficient balance check
    - `getWalletTransactions(userId, pagination)` — paginated ledger
11. Write unit tests for wallet engine (credit, debit, max balance rejection, concurrent safety)

**Deliverable**: Wallet engine works, all schema changes applied, can credit/debit programmatically.

---

### Phase 2: Store Credit Products + Admin

**Goal**: Admins can create/manage store credit products. Products appear in shop under Credits category.

**Tasks (main repo — `thirdnod`)**:
1. Update `getShopProducts` and `getShopProduct` to handle `productType = 'store_credit'` (no shipping info, amount display)
2. Update `getShopCategories` to include system categories
3. Build `src/components/shop/credit-amount-input.tsx` for custom-amount products
4. Update product card / product detail components to handle credit product display

**Tasks (admin repo — `thirdnodadmin`)**:
5. Sync schema: add `store-credits.ts` and `gift-links.ts` to `src/lib/db/schema/`, update enums, barrel export
6. Build admin CRUD for store credit products in `src/lib/admin-store-credit.functions.ts`:
    - `createStoreCreditProduct(name, amount | customAmountMax, imageUrl, ...)`
    - `updateStoreCreditProduct(id, fields)`
    - `deleteStoreCreditProduct(id)` — soft delete
    - `getStoreCreditSettings()` — read platform settings
    - `updateStoreCreditSettings(maxBalance, giftLinkExpiryDays)`
    - `adminAdjustCredit(userId, amount, reason)` — grant or deduct
7. Admin UI for store credit product management (routes + components)
8. Admin UI for platform settings (max balance, link expiry)

**Deliverable**: Store credit products visible in shop, admin can create/manage them.

---

### Phase 3: Gift Links + Claim Flow

**Goal**: Purchasing a store credit generates a gift link. Recipients can claim via URL.

**Tasks**:
1. Build `src/lib/gift-link.functions.ts`:
    - `createGiftLink(orderId, createdByUserId, claimPassword?)` — generates token, computes expiry
    - `getGiftLink(token)` — returns link details + order items (for claim page display)
    - `validateClaimPassword(token, password)` — bcrypt compare
    - `claimGiftLink(token, claimedByUserId, shippingAddress?)` — full claim logic:
      - Validate link (status, expiry)
      - For store credit items: check max balance, credit wallet
      - For physical items: save shipping address, update order fulfillment
      - Mark link as claimed
    - `getUserGiftLinks(userId)` — buyer's sent gift links with status
    - `expireGiftLinks()` — scheduled: expire old links, refund to buyer
2. Update `addToCart` to handle `itemType = 'store_credit'` with optional `storeCreditAmount`
3. Update `createOrder` / `processOrder`:
    - For orders containing store credit items: generate gift link after payment
    - Add optional `claimPassword` to checkout input
4. Update Paystack webhook handler:
    - After confirming payment on orders with credit items: create gift link
5. Build `/gift/claim/{token}` route:
    - Public page (no auth required to view)
    - Shows gift contents, sender name
    - Password input if protected
    - Login/signup gate before claim action
    - Shipping address form for physical items
    - Claim button + success/error states
6. Add gift link list to wallet page (buyer's sent links)
7. Notification to buyer when gift is claimed

**Deliverable**: Full gift link lifecycle — create on purchase, claim via URL, expiry handling.

---

### Phase 4: Self-Deposit (Wallet Page)

**Goal**: Users can deposit credit to their own wallet from the wallet page.

**Tasks**:
1. Build wallet page `src/routes/_protected/wallet.tsx`:
    - Balance display (prominent)
    - Deposit button
    - Transaction ledger (paginated, filterable)
    - Sent gift links list
2. Build `src/components/wallet/deposit-modal.tsx`:
    - Shows available credit products (fixed amounts)
    - Custom amount input (if custom-amount products exist)
    - Paystack payment integration
3. Build deposit flow in `src/lib/store-credit.functions.ts`:
    - `createSelfDeposit(userId, productId, amount?)` — creates order, processes payment
    - On payment confirmation: auto-create gift link + auto-claim
4. Update sidebar to show wallet balance:
    - Wallet icon + formatted balance
    - Click navigates to `/wallet`
    - Fetch balance via loader or lightweight query
5. Build `src/components/wallet/transaction-list.tsx`
6. Build `src/components/wallet/gift-links-list.tsx`

**Deliverable**: Users can deposit credit, view balance in sidebar, manage wallet.

---

### Phase 5: Checkout with Store Credit

**Goal**: Users can apply wallet balance at checkout to reduce or eliminate card payment.

**Tasks**:
1. Build `src/components/checkout/credit-toggle.tsx`:
    - Shows available balance
    - Toggle to apply credit
    - Real-time total recalculation
2. Update `createOrder` / `processOrder`:
    - Accept `useStoreCredit` flag
    - Calculate split: `creditToApply = min(balance, total)`
    - Debit wallet atomically within order transaction
    - Create `payments` row with `provider = 'store_credit'` for credit portion
    - If partial: also create Paystack payment for remainder
    - If full credit coverage: skip Paystack, mark order as confirmed immediately
    - Set `orders.storeCreditApplied`
3. Update checkout UI:
    - Show credit toggle when balance > 0
    - Hide Paystack form when credit covers full amount
    - Show split breakdown
4. Handle edge case: balance changes between page load and submission (re-validate in handler)

**Deliverable**: Users can pay with credit, split payment works, checkout handles all scenarios.

---

### Phase 6: Refunds, Expiry + Cleanup

**Goal**: Refund credits on cancellation, expire old credits, handle edge cases.

**Tasks**:
1. Update order cancellation/refund flow:
    - If `storeCreditApplied > 0`: refund credit to wallet
    - Ledger entry with `type = 'refund'`
    - Card portion: existing Paystack refund flow
2. Build credit expiry job:
    - Find transactions past `expiresAt`
    - Debit expired amounts
    - Ledger entry `type = 'expired'`
3. Build gift link expiry job:
    - Find unclaimed links past `expiresAt`
    - Mark `status = 'expired'`
    - Refund credit value to buyer's wallet
4. Add expiry notifications (email or in-app):
    - Upcoming expiry warning (e.g., 30 days before)
    - Expired notification
    - Gift link expired + refunded notification
5. Admin dashboard additions (in `thirdnodadmin` repo):
    - Total credits in circulation
    - Active gift links
    - Expiry report

**Deliverable**: Full lifecycle management — refunds, expiry, notifications, admin visibility.

---

## Security Considerations

- **Claim password**: bcrypt hashed, never stored in plain text
- **Gift link tokens**: 64-char crypto-random, URL-safe (use `crypto.randomBytes(32).toString('hex')`)
- **Balance manipulation**: all credit/debit operations use database-level `CHECK >= 0` constraint + row-level locking to prevent race conditions
- **Max balance enforcement**: checked before every credit operation, enforced at database level
- **Rate limiting**: gift link claim attempts rate-limited to prevent brute-force password guessing
- **Token enumeration**: claim page returns identical response for "not found" and "expired" to prevent token enumeration
- **Transaction atomicity**: wallet debits during checkout happen inside the same database transaction as order creation — no partial states

---

## Dependencies Between Phases

```
Phase 1 (Foundation)
  └─► Phase 2 (Products + Admin)
  └─► Phase 4 (Wallet Page) — can start after Phase 1
       └─► Phase 3 (Gift Links) — needs wallet + products
            └─► Phase 5 (Checkout with Credit) — needs gift links working
                 └─► Phase 6 (Refunds + Expiry) — needs checkout working
```

Phases 2 and 4 can run in parallel after Phase 1 is complete.
