# Dime: Architecture, Security, and Codebase Study Guide

> **Scope**: Read-only codebase audit and comprehensive technical reference for the **Dime** personal and shared finance platform.  
> **Audience**: Full-stack engineers, software architects, and security auditors.  
> **Repository Root**: `c:\dev\personal-projects\dime`

---

## Table of Contents
1. [Architecture Overview](#1-architecture-overview)
   - [1.1 Tech Stack Breakdown](#11-tech-stack-breakdown)
   - [1.2 Database Architecture & Dynamic Proxies](#12-database-architecture--dynamic-proxies)
   - [1.3 Folder & Directory Structure](#13-folder--directory-structure)
   - [1.4 System Communication Flow](#14-system-communication-flow)
2. [Full CRUD Trace: Transaction Creation & Wallet Balance Update](#2-full-crud-trace-transaction-creation--wallet-balance-update)
   - [2.1 Sequence Diagram](#21-sequence-diagram)
   - [2.2 Step-by-Step Code Trace (UI to DB)](#22-step-by-step-code-trace-ui-to-db)
3. [Authentication & Security Check](#3-authentication--security-check)
   - [3.1 Better Auth Architecture](#31-better-auth-architecture)
   - [3.2 Authentication Flows & Passkeys](#32-authentication-flows--passkeys)
   - [3.3 Sessions, Cookies & Next.js 16 Proxy](#33-sessions-cookies--nextjs-16-proxy)
   - [3.4 Two-Layer RBAC: Platform vs. Spaces](#34-two-layer-rbac-platform-vs-spaces)
4. [Database & Data Integrity](#4-database--data-integrity)
   - [4.1 Collections & Relationship Mapping](#41-collections--relationship-mapping)
   - [4.2 Scoping & Multi-Tenant Isolation](#42-scoping--multi-tenant-isolation)
   - [4.3 Soft Deletes & Audit Trails](#43-soft-deletes--audit-trails)
   - [4.4 Multi-Step Saves & ACID Transactions Assessment](#44-multi-step-saves--acid-transactions-assessment)
5. [Top 5 Weak Spots & Production Fixes](#5-top-5-weak-spots--production-fixes)
   - [Weak Spot 1: Non-Transactional Multi-Document Operations](#weak-spot-1-non-transactional-multi-document-operations-data-desynchronization)
   - [Weak Spot 2: Broken Object-Level Authorization (BOLA/IDOR)](#weak-spot-2-broken-object-level-authorization-bolaidor-in-settings--settlements)
   - [Weak Spot 3: Regular Expression Denial of Service (ReDoS)](#weak-spot-3-regular-expression-denial-of-service-redos--syntaxerror-crash)
   - [Weak Spot 4: Unbounded In-Memory Data Loading (OOM Under Load)](#weak-spot-4-unbounded-in-memory-data-loading-oom-under-load)
   - [Weak Spot 5: Ineffective "Invite-Only" Approval & Stale Banned Sessions](#weak-spot-5-ineffective-invite-only-approval--stale-banned-sessions)

---

## 1. Architecture Overview

### 1.1 Tech Stack Breakdown

| Layer | Technology | Version | Purpose in Dime |
| :--- | :--- | :--- | :--- |
| **Framework** | Next.js (App Router) | `16.4.3` | Server-first application engine. Uses React Server Components (RSC) by default and Next.js 16's unified caching model (`cacheComponents: true`). |
| **UI Library** | React | `19.3.1` | Concurrent rendering engine. `"use client"` directives pushed strictly to leaf form components. |
| **Language** | TypeScript | `5.9.3` | Strict type safety across database documents, domain math, and client payloads. |
| **Database** | MongoDB Native Driver | `^7.7.0` | Native Node driver (`mongodb`). No heavy ORM/ODM (no Mongoose/Prisma) to maintain lean connection footprints in serverless runtime. |
| **Authentication**| Better Auth | `^1.7.14` | Comprehensive auth framework supporting Passkeys (`@better-auth/passkey`), 2FA, Magic Links, Admin management, and Organization spaces. |
| **Validation** | Zod | Integrated | Schema validation at all network boundaries (Server Actions, API routes, forms). |
| **Styling** | Tailwind CSS v4 & Base UI | `^4.3.3` / `^1.9.0`| Design token styling with `@tailwindcss/postcss` and pristine `@base-ui/react` / `shadcn` primitives. |
| **URL State** | Nuqs | `^2.10.2` | Type-safe URL query-string management for filter sheets, tabs, and pagination (`useQueryState`). |
| **Animation** | GSAP | `^3.15.0` | High-fidelity micro-interactions and dashboard transitions. |
| **Edge Interceptor**| Next.js 16 Proxy | Native | File convention `proxy.ts` replaces legacy `middleware.ts` for fast cookie validation. |

---

### 1.2 Database Architecture & Dynamic Proxies

Database access is centralized in [`lib/db/`](file:///c:/dev/personal-projects/dime/lib/db) through three primary files:

1. **[`lib/db/client.ts`](file:///c:/dev/personal-projects/dime/lib/db/client.ts)**:
   - Configures connection pooling suited for serverless lambdas (`maxPoolSize: 5`, `minPoolSize: 0`, `maxIdleTimeMS: 30000`, `serverSelectionTimeoutMS: 15000`).
   - Exports dynamic JavaScript `Proxy` objects (`db` and `client`) wrapping the underlying `MongoClient` and `Db` instances.
   - Listens to `"topologyClosed"` events. If a connection socket dies during a serverless freeze/thaw cycle, the proxy invalidates the cached client and transparently initializes a new connection.

2. **[`lib/db/collections.ts`](file:///c:/dev/personal-projects/dime/lib/db/collections.ts)**:
   - Wraps every typed collection (e.g. `walletsCollection`, `transactionsCollection`, `budgetsCollection`) in an auto-healing dynamic proxy (`createDynamicCollection<T>`).
   - If an operation throws `MongoTopologyClosedError`, the proxy catches the failure, calls `invalidateClient()`, creates a fresh client, and automatically retries the query or cursor read (`toArray()`) once before raising an error.

3. **[`lib/db/indexes.ts`](file:///c:/dev/personal-projects/dime/lib/db/indexes.ts)**:
   - Lazily invoked via `initDatabase()` when `getDb()` is called.
   - Ensures compound indexes (e.g., `{ userId: 1, date: -1 }`, `{ organizationId: 1, date: -1 }`, `{ walletId: 1, symbol: 1 }`).
   - Sets TTL indexes on ephemeral data (e.g., read notifications purge after 30 days, coach messages purge after 30 days).
   - Seeds baseline system categories (Food, Transport, Housing, Utilities, etc.) if the collection is empty.

---

### 1.3 Folder & Directory Structure

```text
dime/
├── app/                              # Next.js App Router root
│   ├── (auth)/                       # Authentication pages (sign-in, sign-up, 2fa, passkey, reset)
│   ├── (dashboard)/                  # Authenticated application workspaces
│   │   ├── admin/                    # Platform administration (users, bans, roles)
│   │   ├── budgets/                  # Category spending limits & progress
│   │   ├── dashboard/                # Central financial overview
│   │   ├── net-worth/                # Asset valuation & liabilities
│   │   ├── recurring/                # Subscriptions & recurring bill schedules
│   │   ├── shared-expenses/          # Split-bill calculation & settlements
│   │   ├── transactions/             # Ledger view, search filters & exports
│   │   └── wallets/                  # Multi-currency accounts & balances
│   ├── @modal/                       # Parallel & intercepting routes for transaction modal overlays
│   ├── api/                          # HTTP endpoints (auth catchall & cron workers)
│   │   ├── auth/[...all]/route.ts    # Better Auth route handler
│   │   └── cron/                     # Secured scheduled workers (process-recurring, process-loans)
│   └── proxy.ts                      # Next.js 16 Edge proxy (replaces legacy middleware.ts)
├── components/                       # UI component library
│   ├── ui/                           # Pristine, untouched Shadcn/Base-UI primitives
│   ├── shared/                       # Composite UI (responsive dialogs, date pickers, empty states)
│   └── [feature]/                    # Feature-specific views (transactions, wallets, admin, etc.)
├── lib/                              # Core application business logic
│   ├── actions/                      # "use server" Server Actions (Write mutations)
│   ├── calculations/                 # Pure domain math (asset valuation, split calculation, forecasting)
│   ├── db/                           # MongoDB client, proxy wrappers, and index initialization
│   ├── queries/                      # React Server Component fetchers (Read queries + cache tags)
│   ├── schemas/                      # Zod validation schemas for forms, inputs, and database docs
│   ├── services/                     # Background automation engine, email delivery, price sync
│   ├── access.ts                     # Better Auth Access Control configuration
│   ├── auth-guard.ts                 # Server-side authentication & role assertion helpers
│   ├── auth.ts                       # Better Auth server instance & plugin registration
│   ├── permissions.ts                # Organization/Space capability matrix (RBAC)
│   └── scope.ts                      # Multi-tenant scoping logic (Personal vs. Organization)
├── public/                           # Static assets & public images
├── types/                            # Strict TypeScript interfaces & database entity definitions
├── next.config.ts                    # Next.js configuration (cacheComponents, serverExternalPackages)
└── package.json                      # Dependency manifests and run scripts
```

---

### 1.4 System Communication Flow

Dime cleanly separates **Read** pathways from **Write** pathways:

```mermaid
flowchart TD
    subgraph Browser ["Client Browser"]
        UI["React 19 Leaf Components\n('use client')"]
        RHF["React Hook Form + Zod"]
        URLState["Nuqs URL Query State"]
    end

    subgraph Edge ["Next.js 16 Edge Layer"]
        Proxy["proxy.ts\n(Fast Cookie Cache Check)"]
    end

    subgraph Server ["Next.js Server Runtime"]
        RSC["Server Components (RSC)\napp/(dashboard)/**/page.tsx"]
        Actions["Server Actions ('use server')\nlib/actions/*.ts"]
        Queries["Query Functions ('use cache')\nlib/queries/*.ts"]
        AuthGuard["Auth & Scope Guards\nlib/auth-guard.ts & lib/scope.ts"]
        Engine["Automation Rules Engine\nlib/services/automation-engine.ts"]
    end

    subgraph DataLayer ["Data & Storage Layer"]
        DBProxy["Dynamic Collection Proxy\nlib/db/collections.ts"]
        Mongo[("MongoDB Database")]
        BetterAuth["Better Auth Engine\n(Sessions & Users)"]
    end

    %% Read Flow
    Browser -->|1. HTTP GET Navigation| Proxy
    Proxy -->|Pass Through| RSC
    RSC -->|2. Direct Server Call| Queries
    Queries -->|3. Query with Scoping| DBProxy
    DBProxy -->|4. Wire Protocol| Mongo
    Mongo -->|5. Raw Documents| Queries
    Queries -->|6. Serialized Data Stream| RSC
    RSC -->|7. Hydrated HTML/RSC Payload| Browser

    %% Write Flow
    UI -->|A. User Submits Form| RHF
    RHF -->|B. Action RPC POST| Actions
    Actions -->|C. Session & Perm Check| AuthGuard
    AuthGuard -->|Verify Session| BetterAuth
    Actions -->|D. Execute Rules Engine| Engine
    Actions -->|E. Native Mutations| DBProxy
    DBProxy -->|F. insertOne / updateOne| Mongo
    Actions -->|G. Invalidate Tags| Actions
    Actions -->|H. Typed Result { success: true }| UI
    URLState -.->|Filter Sync| RSC
```

1. **Read Path (Server Components)**:
   - When a user navigates to a dashboard route (e.g. `/transactions`), [`proxy.ts`](file:///c:/dev/personal-projects/dime/proxy.ts) validates session presence via cookie cache.
   - The Server Component ([`app/(dashboard)/transactions/page.tsx`](file:///c:/dev/personal-projects/dime/app/(dashboard)/transactions/page.tsx)) directly calls read fetchers in [`lib/queries/transactions.ts`](file:///c:/dev/personal-projects/dime/lib/queries/transactions.ts).
   - The query automatically retrieves the active scope ([`getFinancialScope()`](file:///c:/dev/personal-projects/dime/lib/scope.ts#L5-L16)), injects the isolation filter, and executes MongoDB queries.
   - Data is serialized and streamed to the client without exposing API endpoints.

2. **Write Path (Server Actions)**:
   - User inputs data into a `"use client"` form component using React Hook Form.
   - Form submission dispatches a Next.js Server Action in [`lib/actions/`](file:///c:/dev/personal-projects/dime/lib/actions).
   - The action verifies credentials ([`requireApprovedUser()`](file:///c:/dev/personal-projects/dime/lib/auth-guard.ts#L16)), validates input via Zod schemas, executes domain rules, and writes to MongoDB.
   - On completion, it calls Next.js cache revalidators (`updateTag("transactions")`, `revalidatePath("/transactions")`) and returns `{ success: true, id: "..." }`.

3. **Background & Cron Jobs**:
   - HTTP routes located in [`app/api/cron/`](file:///c:/dev/personal-projects/dime/app/api/cron) process recurring rules and loan reminder alerts.
   - Protected by `CRON_SECRET` bearer token verification.

---

## 2. Full CRUD Trace: Transaction Creation & Wallet Balance Update

Here is a trace of one user action: **creating an expense transaction** (with wallet balance reduction and automation rule trigger).

### 2.1 Sequence Diagram

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Dialog as AddTransactionDialog
    participant Form as TransactionForm (Client)
    participant Action as createTransaction (Server Action)
    participant Guard as requireApprovedUser & getFinancialScope
    participant Zod as transactionSchema (Server)
    participant Engine as executeAutomationRules
    participant DB as MongoDB Collections
    participant Cache as Next.js Cache & Client UI

    User->>Dialog: Clicks "Add Transaction" Button
    Dialog->>Form: Opens Responsive Dialog with Form
    User->>Form: Enters Amount ($50), Category, Wallet, Description
    User->>Form: Clicks "Create Transaction"
    Form->>Form: Client Zod Validation (clientSchema.safeParse)
    Form->>Action: Invokes createTransaction(payload) [RPC POST]
    
    rect rgb(240, 248, 255)
        note right of Action: Server Execution Boundary
        Action->>Guard: Verify session & active workspace scope
        Guard-->>Action: Returns FinancialScope { userId, organizationId }
        Action->>Zod: Validate payload with transactionSchema.safeParse()
        Zod-->>Action: Returns validated data (amountInCents: 5000)
        Action->>DB: walletsColl.findOne({ _id: walletId, ...scopeFilter })
        DB-->>Action: Source Wallet Verified
        Action->>DB: automationRulesColl.find({ status: "active" })
        DB-->>Action: Active rules retrieved
        Action->>Engine: Run rules against transaction draft
        Engine-->>Action: Return modifiedTransaction + appliedRules
        Action->>DB: transactionsColl.insertOne(transactionDoc)
        Action->>DB: walletsColl.updateOne({ _id: walletId }, { $inc: { balance: -5000 } })
        Action->>Cache: updateTag("transactions"), updateTag("wallets")
    end

    Action-->>Form: Returns { success: true, id: "6727..." }
    Form->>Cache: router.refresh() & refreshNotifications()
    Form->>User: Displays Success Toast & Closes Modal
```

---

### 2.2 Step-by-Step Code Trace (UI to DB)

#### Step 1: UI Trigger
- **File**: [`components/transactions/add-transaction-dialog.tsx`](file:///c:/dev/personal-projects/dime/components/transactions/add-transaction-dialog.tsx#L25-L42)
- **Code**:
  ```tsx
  <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger render={
      <Button className="w-full rounded-xl font-bold bg-primary ...">
        <Plus className="size-4" /> Add Transaction
      </Button>
    } />
    <DialogContent className="max-w-lg ...">
      <TransactionForm
        categories={categories}
        wallets={wallets}
        onSuccess={() => setOpen(false)}
      />
    </DialogContent>
  </Dialog>
  ```

#### Step 2: Client Form Submission & Validation
- **File**: [`components/transactions/transaction-form.tsx`](file:///c:/dev/personal-projects/dime/components/transactions/transaction-form.tsx#L354-L450)
- **Code**:
  ```tsx
  const onSubmit = async (data: ClientFormInput) => {
    // 1. Convert decimal dollars to integer cents
    const amountInCents = Math.round(data.amount * 100)
    
    // 2. Prepare typed payload
    const payload = {
      walletId: data.walletId,
      categoryId: data.categoryId === "uncategorized" ? undefined : data.categoryId,
      type: data.type,
      amount: amountInCents,
      currency: walletCurrency,
      description: data.description,
      notes: data.notes || undefined,
      date: new Date(format(data.date, "yyyy-MM-dd") + "T00:00:00.000Z"),
      tags: tagsArray,
      isRecurring: data.isRecurring,
    }

    // 3. Dispatch Server Action
    const result = await createTransaction(payload)
    if (result && !result.success) throw new Error(result.error)
    router.refresh()
    if (onSuccess) onSuccess()
  }
  ```

#### Step 3: Server Action Invocation & Authentication Guard
- **File**: [`lib/actions/transactions.ts`](file:///c:/dev/personal-projects/dime/lib/actions/transactions.ts#L31-L50)
- **Code**:
  ```typescript
  export async function createTransaction(input: TransactionInput) {
    // 1. Session verification
    await requireApprovedUser()

    // 2. Server input validation
    const validationResult = transactionSchema.safeParse(input)
    if (!validationResult.success) {
      return { success: false, error: validationResult.error.issues[0].message }
    }
    const validated = validationResult.data

    // 3. Financial Scope & RBAC check
    const scope = await getFinancialScope()
    if (scope.isOrganization) {
      const member = await db.collection("member").findOne({
        userId: scope.userId,
        organizationId: scope.organizationId,
      })
      const role = (member?.role as Role) || "member"
      if (!canCreateTransactions(role)) {
        return { success: false, error: "Unauthorized" }
      }
    }
  ```

#### Step 4: Database Validation & Automation Rules Engine
- **File**: [`lib/actions/transactions.ts`](file:///c:/dev/personal-projects/dime/lib/actions/transactions.ts#L55-L95)
- **Code**:
  ```typescript
    const walletsColl = await getCollection<Wallet>("wallets")
    const transactionsColl = await getCollection<Transaction>("transactions")

    // Verify wallet ownership within scope
    const wallet = await walletsColl.findOne({
      _id: new ObjectId(validated.walletId),
      ...getScopeFilter(scope)
    })
    if (!wallet) throw new Error("Source wallet not found")

    // Fetch and execute automation rules (e.g. auto-tagging or categorizing)
    const rulesColl = await getCollection<AutomationRule>("automation_rules")
    const activeRules = await rulesColl.find({ ...getScopeFilter(scope), status: "active" }).toArray()

    const engineResult = executeAutomationRules(
      { ...validated, tags: validated.tags || [] },
      activeRules,
      { trigger: "manual", wallet }
    )
    const modTx = engineResult.modifiedTransaction
  ```

#### Step 5: Database Mutations & Cache Invalidation
- **File**: [`lib/actions/transactions.ts`](file:///c:/dev/personal-projects/dime/lib/actions/transactions.ts#L121-L179)
- **Code**:
  ```typescript
    // Construct database document
    const tx: Omit<Transaction, "_id"> = {
      userId: scope.userId,
      organizationId: scope.organizationId,
      ownerUserId: scope.userId,
      walletId: modTx.walletId || validated.walletId,
      categoryId: modTx.categoryId || validated.categoryId,
      type: modTx.type || validated.type,
      amount: modTx.amount || validated.amount,
      currency: modTx.currency || validated.currency,
      description: modTx.description || validated.description,
      date: validated.date,
      tags: modTx.tags || [],
      createdAt: new Date(),
      updatedAt: new Date(),
      version: 1,
    }

    // 1. Insert transaction document
    const result = await transactionsColl.insertOne(tx as Transaction)

    // 2. Decrement wallet balance
    const balanceChange = tx.type === "income" ? tx.amount : -tx.amount
    await updateWalletBalance(scope, tx.walletId, balanceChange)

    // 3. Cache tag invalidation
    updateTag("transactions")
    updateTag("wallets")
    updateTag("dashboard")
    revalidatePath("/transactions")

    return { success: true, id: result.insertedId.toString() }
  }
  ```

---

## 3. Authentication & Security Check

### 3.1 Better Auth Architecture

Dime uses **Better Auth** (`1.7.14`) integrated directly with MongoDB via [`better-auth/adapters/mongodb`](file:///c:/dev/personal-projects/dime/lib/auth.ts#L2-L23).

- **Server Config**: [`lib/auth.ts`](file:///c:/dev/personal-projects/dime/lib/auth.ts)
- **Client SDK**: [`lib/auth-client.ts`](file:///c:/dev/personal-projects/dime/lib/auth-client.ts) (exports `authClient` with `passkeyClient`, `twoFactorClient`, `adminClient`, `organizationClient`).
- **HTTP Catchall**: [`app/api/auth/[...all]/route.ts`](file:///c:/dev/personal-projects/dime/app/api/auth/[...all]/route.ts) delegates `GET` and `POST` directly to `toNextJsHandler(auth)`.

```typescript
// lib/auth.ts (Lines 21-25)
export const auth = betterAuth({
  appName: "Dime",
  database: mongodbAdapter(db),
  baseURL: process.env.NEXT_PUBLIC_APP_URL || process.env.BETTER_AUTH_URL,
  ...
```

---

### 3.2 Authentication Flows & Passkeys

| Auth Method | Plugin / Provider | Implementation Details |
| :--- | :--- | :--- |
| **Email + Password** | Core (`emailAndPassword`) | Min 8 chars, max 256 chars. Token expires in 30 mins. Password reset revokes all active sessions. |
| **Usernames** | `username()` plugin | Unique username mapping for frictionless login and user-to-user transfers. |
| **Google OAuth** | `socialProviders.google` | Account linking enabled with `encryptOAuthTokens: true`. |
| **Magic Links** | `magicLink()` plugin | Passwordless email login via cryptographically signed single-use URLs sent with Resend. |
| **Passkeys / WebAuthn**| `@better-auth/passkey` | Hardware tokens / biometric sign-in. Configured in `lib/auth.ts` (lines 84-88) with `rpID: process.env.NEXT_PUBLIC_APP_DOMAIN` and stored in `passkey` collection. |
| **Two-Factor (2FA)** | `twoFactor()` plugin | RFC 6238 TOTP (6-digit, 30s step), encrypted email OTP (5-minute window), and 10 encrypted single-use backup codes. |

---

### 3.3 Sessions, Cookies & Next.js 16 Proxy

1. **Session Storage & Lifespan**:
   - Sessions are persisted in the `session` collection with a 7-day TTL (`expiresIn: 60 * 60 * 24 * 7`).
   - Sliding session window refreshes every 24 hours (`updateAge: 60 * 60 * 24`).
   - Cookies use `Secure; HttpOnly; SameSite=Lax` flags in production (`useSecureCookies: true`).

2. **Next.js 16 Proxy (`proxy.ts`)**:
   - In Next.js 16, [`proxy.ts`](file:///c:/dev/personal-projects/dime/proxy.ts) executes at the edge before route handling.
   - Utilizes Better Auth's `getCookieCache(request)` (5-minute cached JWT token) to avoid database lookups on every page hit:
   ```typescript
   // proxy.ts (Lines 21-27)
   let session = null
   try {
     session = await getCookieCache(request)
   } catch (error) {
     console.error("Failed to read cookie cache in proxy:", error)
   }
   ```
   - Redirects unauthenticated requests to `/sign-in` and prevents non-admins from hitting `/admin` routes.

---

### 3.4 Two-Layer RBAC: Platform vs. Spaces

Dime enforces two distinct layers of access control:

```mermaid
graph TD
    subgraph Layer1 ["Layer 1: Global Platform Roles (lib/access.ts)"]
        UserRole["user (Default)"]
        AdminRole["admin (System Administrator)"]
        AdminRole -->|Can perform| AdminPerms["Ban / Impersonate / Delete Users / System Metrics"]
    end

    subgraph Layer2 ["Layer 2: Organization / Space Roles (lib/permissions.ts)"]
        Owner["owner"] --> AdminSpace["admin"]
        AdminSpace --> Member["member"]
        Member --> Viewer["viewer"]
    end

    AdminRole -.->|Guard: requireAdmin| AdminPages["/admin/**"]
    Owner -.->|All Capabilities| SpaceOps["Transactions, Wallets, Budgets, Space Settings, Invites"]
    AdminSpace -.->|Most Capabilities| SpaceOps2["Transactions, Wallets, Budgets, Invites"]
    Member -.->|Read/Write Ledger| SpaceOps3["View, Create, Edit, Delete Transactions"]
    Viewer -.->|Read Only| SpaceOps4["View Transactions Only"]
```

1. **Platform Roles**: Defined in [`lib/access.ts`](file:///c:/dev/personal-projects/dime/lib/access.ts) via `createAccessControl`. Admins have explicit capabilities for user impersonation, role adjustment, and banning. Enforced by [`requireAdmin()`](file:///c:/dev/personal-projects/dime/lib/auth-guard.ts#L18-L22).
2. **Organization / Space Roles**: Defined in [`lib/permissions.ts`](file:///c:/dev/personal-projects/dime/lib/permissions.ts) with four roles (`owner`, `admin`, `member`, `viewer`) mapped to fine-grained capabilities (`canCreateTransactions`, `canManageWallets`, `canManageBudgets`, `canManageSpaceSettings`).

---

## 4. Database & Data Integrity

### 4.1 Collections & Relationship Mapping

Dime uses a **normalized document reference model** across 29 MongoDB collections defined in [`lib/db/collections.ts`](file:///c:/dev/personal-projects/dime/lib/db/collections.ts):

| Collection | Key Foreign Keys | Purpose |
| :--- | :--- | :--- |
| `user` | `id` / `_id` | Account identity, email, username, role, banned status. |
| `wallets` | `userId`, `organizationId` | Bank, cash, investment, and card balance records. |
| `transactions` | `walletId`, `categoryId`, `userId`, `organizationId`, `linkedTransactionId` | Individual income, expense, and transfer debit/credit entries. |
| `categories` | `userId`, `organizationId`, `parentId` | Hierarchical spending and income categories. |
| `budgets` | `categoryId`, `categoryIds`, `userId`, `organizationId` | Spending limit thresholds with cycle periods (monthly, yearly). |
| `recurring_rules`| `walletId`, `categoryId`, `userId`, `organizationId` | Automated schedule definitions for subscriptions and bills. |
| `bill_instances`| `ruleId`, `transactionId`, `userId`, `organizationId` | Concrete occurrences of scheduled recurring bills. |
| `loans` | `contactId`, `walletId`, `userId` | Personal debts, lending records, interest tracking. |
| `shared_expenses`| `walletId`, `transactionId`, `participants[].participantId` | Split expense ledger among contacts or users. |
| `shared_settlements`| `expenseId`, `fromParticipantId`, `toParticipantId`, `transactionId` | Debt payoff logs between participants. |

---

### 4.2 Scoping & Multi-Tenant Isolation

Data multi-tenancy is enforced through **financial scoping** in [`lib/scope.ts`](file:///c:/dev/personal-projects/dime/lib/scope.ts):

```typescript
// lib/scope.ts (Lines 18-26)
export function getScopeFilter(scope: FinancialScope) {
  if (scope.isOrganization) {
    return { organizationId: scope.organizationId };
  }
  return {
    userId: scope.userId,
    $or: [{ organizationId: null }, { organizationId: { $exists: false } }],
  };
}
```

Every query and write operation merges this scope filter to prevent cross-tenant data leakage between a user's personal finances and their shared organization spaces.

---

### 4.3 Soft Deletes & Audit Trails

- **Soft Deletes**:
  - The codebase **does not use soft deletes for financial records**. `transactions`, `wallets`, `categories`, `budgets`, and `loans` are immediately deleted from disk via `deleteOne()` or `deleteMany()`.
  - The only collection using soft deletion is `notifications` ([`lib/actions/notifications.ts`](file:///c:/dev/personal-projects/dime/lib/actions/notifications.ts#L100-L101)), which stamps `deletedAt: new Date()` and filters via `{ deletedAt: { $exists: false } }`.
- **Audit Trails**:
  - There is no separate `audit_logs` collection.
  - Domain documents record lightweight inline provenance: `createdBy: string`, `updatedBy: string`, `createdAt: Date`, `updatedAt: Date`, and an integer `version: 1` designed for optimistic concurrency.

---

### 4.4 Multi-Step Saves & ACID Transactions Assessment

> [!CAUTION]
> **Zero Multi-Document ACID Transactions**: Across the entire codebase, **no operations use MongoDB client sessions (`startSession()`) or transaction wrappers (`withTransaction()`)**.

Every complex multi-step save (such as wallet-to-wallet transfers, balance adjustments, or cascading wallet deletions) executes as multiple independent database roundtrips. If the application server crashes or network breaks between step 1 and step 2, partial state is permanently committed.

---

## 5. Top 5 Weak Spots & Production Fixes

### Weak Spot 1: Non-Transactional Multi-Document Operations (Data Desynchronization)

- **Location**: [`lib/actions/transactions.ts`](file:///c:/dev/personal-projects/dime/lib/actions/transactions.ts#L246-L251) & [`lib/actions/wallets.ts`](file:///c:/dev/personal-projects/dime/lib/actions/wallets.ts#L242-L258)
- **The Problem**: When executing a wallet-to-wallet transfer or deleting a wallet, multiple database writes occur independently without an ACID transaction.
  ```typescript
  // Current Vulnerable Code in lib/actions/transactions.ts (Lines 246-250)
  await transactionsColl.insertMany([debitTx, creditTx])

  // If the server crashes or times out HERE, the transactions exist,
  // but wallet balances will never be adjusted!
  await updateWalletBalance(scope, validated.walletId, -validated.amount)
  // If this second update fails, source wallet lost money, but target wallet never received it!
  await updateWalletBalance(scope, validated.targetWalletId, targetAmount)
  ```
- **Consequence**: Broken financial double-entry invariants, phantom money loss, and out-of-sync wallet totals.

#### The Exact Fix
Wrap multi-document mutations in a native MongoDB transaction session:

```typescript
// Remediated lib/actions/transactions.ts
import { client } from "@/lib/db/client"

export async function createTransaction(input: TransactionInput) {
  // ... validation & scope resolution ...
  
  if (validated.type === "transfer") {
    const session = client.startSession()
    try {
      let resultId = ""
      await session.withTransaction(async () => {
        // 1. Insert debit and credit transaction documents
        await transactionsColl.insertMany([debitTx, creditTx], { session })

        // 2. Decrement source wallet
        const resSource = await walletsColl.updateOne(
          { _id: new ObjectId(validated.walletId), ...getScopeFilter(scope) },
          { $inc: { balance: -validated.amount, version: 1 }, $set: { updatedAt: new Date(), updatedBy: scope.userId } },
          { session }
        )
        if (resSource.matchedCount === 0) throw new Error("Source wallet update failed")

        // 3. Increment destination wallet
        const resTarget = await walletsColl.updateOne(
          { _id: new ObjectId(validated.targetWalletId), ...getScopeFilter(scope) },
          { $inc: { balance: targetAmount, version: 1 }, $set: { updatedAt: new Date(), updatedBy: scope.userId } },
          { session }
        )
        if (resTarget.matchedCount === 0) throw new Error("Target wallet update failed")

        resultId = debitOid.toString()
      })
      
      updateTag("transactions")
      updateTag("wallets")
      return { success: true, id: resultId }
    } finally {
      await session.endSession()
    }
  }
}
```

---

### Weak Spot 2: Broken Object-Level Authorization (BOLA/IDOR) in Settings & Settlements

- **Location 1**: [`lib/actions/organization.ts`](file:///c:/dev/personal-projects/dime/lib/actions/organization.ts#L8-L36) (`updateOrganizationSettings`)
- **Location 2**: [`lib/actions/shared-expenses.ts`](file:///c:/dev/personal-projects/dime/lib/actions/shared-expenses.ts#L295-L300) (`recordSettlementAction`)
- **The Problem**:
  1. `updateOrganizationSettings` verifies that the caller is inside an organization space, but **fails to check if the caller possesses the `manage_space_settings` capability**. Any low-privilege `member` or `viewer` can change the space's base currency, fiscal year, and workspace type.
  2. In `recordSettlementAction`, when `parsed.expenseId` is provided, it updates the expense status to `"settled"` using only `{ _id: new ObjectId(parsed.expenseId) }` without verifying tenant scope or user participation.
- **Consequence**: Privilege escalation and unauthorized tampering with another user's or organization's expenses.

#### The Exact Fix

**1. Add Permission Check in `lib/actions/organization.ts`**:
```typescript
// Remediated lib/actions/organization.ts
import { requireApprovedUser } from "@/lib/auth-guard"
import { canManageSpaceSettings, Role } from "@/lib/permissions"
import { db } from "@/lib/db/client"

export async function updateOrganizationSettings(input: unknown) {
  const session = await requireApprovedUser()
  const data = organizationSettingsSchema.parse(input)
  const scope = await getFinancialScope()
  
  if (!scope.isOrganization || !scope.organizationId) {
    throw new Error("Not inside an organization space")
  }

  // Enforce Space Admin / Owner Role
  const member = await db.collection("member").findOne({
    userId: session.user.id,
    organizationId: scope.organizationId,
  })
  const role = (member?.role as Role) || "viewer"
  if (!canManageSpaceSettings(role)) {
    throw new Error("Forbidden: You do not have permission to modify workspace settings")
  }

  // Proceed with update...
}
```

**2. Scope Settlement Status Update in `lib/actions/shared-expenses.ts`**:
```typescript
// Remediated lib/actions/shared-expenses.ts (Lines 295-300)
if (parsed.expenseId && ObjectId.isValid(parsed.expenseId)) {
  await sharedExpensesCollection.updateOne(
    {
      _id: new ObjectId(parsed.expenseId),
      ...getScopeFilter(scope), // Prevent cross-tenant IDOR
      "participants.participantId": session.user.id, // Ensure caller is a participant
    },
    { $set: { status: "settled", updatedAt: now } }
  )
}
```

---

### Weak Spot 3: Regular Expression Denial of Service (ReDoS) & SyntaxError Crash

- **Location**: [`lib/queries/transactions.ts`](file:///c:/dev/personal-projects/dime/lib/queries/transactions.ts#L136-L150) & [`lib/actions/user.ts`](file:///c:/dev/personal-projects/dime/lib/actions/user.ts#L82)
- **The Problem**: Raw, unescaped user inputs are passed directly to `new RegExp()` and MongoDB `$regex` filters:
  ```typescript
  // lib/queries/transactions.ts (Line 136)
  if (operators.tag) {
    query.tags = { $in: [new RegExp(operators.tag, "i")] }
  }

  // lib/queries/transactions.ts (Lines 145-146)
  if (textQuery) {
    andConditions.push({
      $or: [
        { description: { $regex: textQuery, $options: "i" } },
        { notes: { $regex: textQuery, $options: "i" } },
      ],
    })
  }
  ```
- **Consequence**:
  1. **Unhandled Process Crash**: If a user searches for an unclosed parenthesis `(`, `[` or `*`, JavaScript throws an unhandled `SyntaxError: Invalid regular expression`, producing a 500 server crash.
  2. **ReDoS / CPU Hang**: A crafted query like `(a+)+$` locks the single-threaded Node.js event loop in catastrophic backtracking.
  3. **Full Table Scans**: Unanchored case-insensitive `$regex` queries cannot use standard B-Tree indexes, degrading query performance on large collections.

#### The Exact Fix
Create a regex-escaping utility and apply it before compiling queries:

```typescript
// lib/utils.ts
export function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}
```

```typescript
// Remediated lib/queries/transactions.ts (Lines 135-150)
import { escapeRegex } from "@/lib/utils"

if (operators.tag) {
  const safeTag = escapeRegex(operators.tag.trim())
  query.tags = { $in: [new RegExp(`^${safeTag}$`, "i")] }
}

if (textQuery && textQuery.trim().length > 0) {
  const safeText = escapeRegex(textQuery.trim())
  andConditions.push({
    $or: [
      { description: { $regex: safeText, $options: "i" } },
      { notes: { $regex: safeText, $options: "i" } },
    ],
  })
}
```

---

### Weak Spot 4: Unbounded In-Memory Data Loading (OOM Under Load)

- **Location 1**: [`lib/queries/admin.ts`](file:///c:/dev/personal-projects/dime/lib/queries/admin.ts#L35-L41) (`getAdminUsers`)
- **Location 2**: [`app/api/cron/process-recurring/route.ts`](file:///c:/dev/personal-projects/dime/app/api/cron/process-recurring/route.ts#L41-L49)
- **Location 3**: [`lib/actions/wallets.ts`](file:///c:/dev/personal-projects/dime/lib/actions/wallets.ts#L247)
- **The Problem**: Unbounded `.find().toArray()` queries load entire database collections into the V8 process heap:
  ```typescript
  // lib/queries/admin.ts (Lines 35-38)
  export const getAdminUsers = cache(async (): Promise<AdminUser[]> => {
    const usersColl = await getCollection<AdminUser>("user")
    // Vulnerable: Loads ALL system users with no limit or cursor pagination!
    const users = await usersColl.find().sort({ createdAt: -1 }).toArray()
    ...
  ```
  ```typescript
  // app/api/cron/process-recurring/route.ts (Line 49)
  // Vulnerable: Loads every single automation rule in the entire database at once!
  const activeRules = await automationRulesColl.find({ status: "active" }).toArray()
  ```
- **Consequence**: Severe Node.js heap spikes, serverless Lambda timeouts, and process crashes via `JavaScript heap out of memory`.

#### The Exact Fix

**1. Paginate `getAdminUsers` in `lib/queries/admin.ts`**:
```typescript
// Remediated lib/queries/admin.ts
export const getAdminUsers = cache(
  async (options?: { limit?: number; skip?: number }): Promise<{ users: AdminUser[]; total: number }> => {
    const limit = Math.min(Math.max(options?.limit ?? 50, 1), 100) // Bound page size
    const skip = Math.max(options?.skip ?? 0, 0)

    const usersColl = await getCollection<AdminUser>("user")
    const [users, total] = await Promise.all([
      usersColl.find().sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
      usersColl.countDocuments()
    ])

    return {
      users: users.map((user) => ({
        ...user,
        id: user.id || (user._id ? user._id.toString() : ""),
      })),
      total,
    }
  }
)
```

**2. Scope Rules in Cron Runner**:
Instead of loading all automation rules across all users, load rules scoped to the specific user/organization inside the processing loop, or stream through cursor batches:
```typescript
// In app/api/cron/process-recurring/route.ts
const userRules = await automationRulesColl.find({
  status: "active",
  ...(rule.organizationId ? { organizationId: rule.organizationId } : { userId: rule.userId, organizationId: null })
}).toArray()
```

---

### Weak Spot 5: Ineffective "Invite-Only" Approval & Stale Banned Sessions

- **Location**: [`lib/auth-guard.ts`](file:///c:/dev/personal-projects/dime/lib/auth-guard.ts#L10-L16) & [`lib/auth.ts`](file:///c:/dev/personal-projects/dime/lib/auth.ts#L153-L165)
- **The Problem**:
  1. **Documentation vs. Code Mismatch**: The project README specifies: *"Dime operates on an invite-only approval flow. New sign-ups enter a pending queue, and admins can approve, reject, or ban users."* However, in [`lib/auth-guard.ts`](file:///c:/dev/personal-projects/dime/lib/auth-guard.ts#L16), the approval check is completely non-existent:
     ```typescript
     // lib/auth-guard.ts (Line 16)
     export const requireApprovedUser = requireAuth // Simply an alias! No approval check!
     ```
  2. **Stale Banned User Window**: User ban checks are executed **only** in the `session.create.before` database hook ([`lib/auth.ts`](file:///c:/dev/personal-projects/dime/lib/auth.ts#L153-L165)). If an administrator bans an active user from `/admin/users`, that user's existing session cookie (valid for 7 days, cached for 5 minutes) remains authorized to invoke Server Actions and modify data until their cookie expires.
- **Consequence**: Unapproved users gain immediate access upon signing up, and banned malicious users retain access to modify data.

#### The Exact Fix
Harden [`lib/auth-guard.ts`](file:///c:/dev/personal-projects/dime/lib/auth-guard.ts) to verify live user status and approval state against the database:

```typescript
// Remediated lib/auth-guard.ts
import { cache } from "react"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db/client"
import { ObjectId } from "mongodb"

export const getCachedSession = cache(async () => {
  return await auth.api.getSession({ headers: await headers() })
})

export const requireAuth = cache(async () => {
  const session = await getCachedSession()
  if (!session) redirect("/sign-in")
  return session
})

export const requireApprovedUser = cache(async () => {
  const session = await requireAuth()
  const userId = session.user.id

  // Verify live status directly in database to immediately revoke banned or pending users
  const user = await db.collection("user").findOne(
    ObjectId.isValid(userId)
      ? { $or: [{ _id: new ObjectId(userId) }, { id: userId }] }
      : { id: userId },
    { projection: { banned: 1, isApproved: 1, role: 1 } }
  )

  if (!user || user.banned) {
    redirect("/sign-in?error=account_suspended")
  }

  // Enforce invite-only approval gate (allow admins to bypass)
  if (user.role !== "admin" && user.isApproved === false) {
    redirect("/pending-approval")
  }

  return session
})

export const requireAdmin = cache(async () => {
  const session = await requireApprovedUser()
  if (session.user.role !== "admin") redirect("/")
  return session
})
```

---

## 6. Summary Checklist

| Domain | Status | Key Recommendation |
| :--- | :---: | :--- |
| **Server Actions** | ✅ Implemented | Ensure all multi-step balance and ledger updates use `client.startSession()` with `withTransaction()`. |
| **Data Scoping** | ⚠️ Partial | Scope filters are properly applied in main transaction queries, but missing in `shared-expenses` settlement updates and `bills.ts`. |
| **Edge Proxy** | ✅ Modernized | Correctly utilizes Next.js 16 `proxy.ts` convention with cookie caching. |
| **Input Sanitization** | ⚠️ Risky | Sanitize search parser operators before compiling `$regex` queries to protect against ReDoS and syntax errors. |
| **Pagination** | ⚠️ Missing | Add mandatory pagination (`limit` / `skip`) to `getAdminUsers` and batch processing in cron workers. |
| **Authorization** | ⚠️ Incomplete | Add `canManageSpaceSettings` check to `updateOrganizationSettings` and enforce live account approval validation in `requireApprovedUser`. |
