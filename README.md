# CreditSea — Loan Management System

CreditSea is a full-stack **loan management system (LMS)** for a lending workflow: borrowers apply and track loans on a self-service portal; internal teams move applications through **Sales → Sanction → Disbursement → Collection**, with admin oversight, audit logs, and fraud signals.

---

## Table of contents

1. [Overview](#overview)
2. [System architecture](#system-architecture)
3. [Loan lifecycle](#loan-lifecycle)
4. [Tech stack](#tech-stack)
5. [Project structure](#project-structure)
6. [Prerequisites](#prerequisites)
7. [Setup guide](#setup-guide)
8. [Environment variables](#environment-variables)
9. [Running the application](#running-the-application)
10. [Demo accounts & test walkthrough](#demo-accounts--test-walkthrough)
11. [Roles & access control](#roles--access-control)
12. [API overview](#api-overview)
13. [Frontend routes](#frontend-routes)
14. [Data model](#data-model)
15. [Business rules (BRE)](#business-rules-bre)
16. [Production build](#production-build)
17. [Troubleshooting](#troubleshooting)

---

## Overview

| Portal | Who uses it | Purpose |
|--------|-------------|---------|
| **Public landing** | Visitors | Marketing page, public stats |
| **Borrower portal** | `BORROWER` | Register, complete profile, upload documents, apply for loans, track status, repayments calendar, compare scenarios, manage bank accounts |
| **Operations dashboard** | `SALES`, `SANCTION`, `DISBURSEMENT`, `COLLECTION`, `ADMIN` | Role-specific queues, internal notes, priority tags, payments, exports, audit & fraud views |

The **backend** is a REST API (Express + MongoDB). The **frontend** is a Next.js 15 App Router app that talks to the API via Axios, stores JWT in `localStorage`, and uses Zustand + TanStack Query for state.

---

## System architecture

```mermaid
flowchart TB
  subgraph Client["Browser"]
    LP[Landing / Marketing]
    BP[Borrower Portal]
    OP[Operations Dashboard]
  end

  subgraph Frontend["Next.js 15 (port 3000)"]
    Pages[App Router pages]
    Stores[Zustand auth + app state]
    RQ[TanStack Query]
    API_CLIENT[Axios api.ts + JWT interceptor]
  end

  subgraph Backend["Express API (port 5000)"]
    MW[Helmet · CORS · Rate limit · Auth · RBAC · Zod validate]
    Routes[Route modules]
    SVC[Services: loan, BRE, payment, penalty, fraud, notifications, storage]
    CTRL[Controllers]
  end

  subgraph Data["Persistence"]
    MONGO[(MongoDB)]
    SUPA[(Supabase Storage — salary slips)]
  end

  LP --> Pages
  BP --> Pages
  OP --> Pages
  Pages --> Stores
  Pages --> RQ
  RQ --> API_CLIENT
  API_CLIENT -->|Bearer JWT| MW
  MW --> Routes --> CTRL --> SVC
  SVC --> MONGO
  SVC --> SUPA
```

### Request flow (authenticated)

1. User logs in → API returns JWT → frontend stores token (`localStorage`).
2. Every API call sends `Authorization: Bearer <token>`.
3. `protect` middleware verifies JWT and attaches `req.user`.
4. `authorize(...roles)` enforces role-based access.
5. Controllers use Mongoose models; responses use a consistent `{ success, message, data }` shape via `ApiResponse`.
6. On `401`, the frontend clears auth and redirects to login.

---

## Loan lifecycle

Loans move through explicit statuses. Operations teams only see loans in their queue.

```mermaid
stateDiagram-v2
  [*] --> APPLIED: Borrower submits application
  APPLIED --> SANCTIONED: Sanction approves
  APPLIED --> REJECTED: Sanction rejects
  SANCTIONED --> ACTIVE: Disbursement disburses funds
  ACTIVE --> CLOSED: Collection records full repayment
  REJECTED --> [*]
  CLOSED --> [*]
```

| Status | Meaning | Typical actor |
|--------|---------|----------------|
| `DRAFT` | Reserved for future draft applications | Borrower |
| `APPLIED` | Submitted, awaiting credit decision | Sanction queue |
| `SANCTIONED` | Approved, awaiting disbursement | Disbursement queue |
| `REJECTED` | Declined with `rejectionReason` | — |
| `DISBURSED` | Legacy/alternate disbursed state (payments still allowed) | — |
| `ACTIVE` | Funds disbursed; repayment tracked; penalties may apply | Collection queue |
| `CLOSED` | Outstanding balance is zero | — |

### End-to-end borrower journey

1. **Register / login** at `/register` or `/login`.
2. **Complete profile** (`/profile`): PAN, DOB, salary, employment — validated by **BRE** (see below).
3. **Upload salary slip** (requires Supabase) — stored in Supabase bucket `salary-slips`.
4. **Add bank account** (`/bank-account`) — required before disbursement.
5. **Apply for loan** (`/apply`): amount ₹50,000–₹5,00,000, tenure 30–365 days; interest computed at 12% p.a. simple interest.
6. **Track** on `/my-loans` and `/dashboard` — notifications and activity timeline.
7. After sanction → disbursement, loan becomes **ACTIVE** with a `dueDate` = disburse date + tenure.
8. Collection records payments (UTR + amount); when outstanding reaches 0, status becomes **CLOSED**.

### Operations pipeline

| Stage | Route (UI) | API prefix | Actions |
|-------|------------|------------|---------|
| Sales | `/dashboard/sales` | `/api/sales` | View leads/applications, stats, internal notes |
| Sanction | `/dashboard/sanction` | `/api/sanction` | Approve / reject `APPLIED` loans, set priority tags |
| Disbursement | `/dashboard/disbursement` | `/api/disbursement` | Disburse `SANCTIONED` loans → `ACTIVE` |
| Collection | `/dashboard/collection` | `/api/collection` | List `ACTIVE` loans, record payments, penalties auto-applied when overdue |
| Admin | `/dashboard/admin` | `/api/admin` | All loans, users, create ops users, audit logs, fraud alerts |

---

## Tech stack

| Layer | Technologies |
|-------|----------------|
| **API** | Node.js, Express 4, TypeScript, Mongoose 8 |
| **UI** | Next.js 15, React 19, Tailwind CSS 4, Radix UI, Framer Motion |
| **Database** | MongoDB |
| **Auth** | JWT (`jsonwebtoken`) + bcrypt password hashing |
| **Validation** | Zod (backend), Zod + react-hook-form (frontend) |
| **State / data** | Zustand, TanStack React Query, Axios |
| **File storage** | Supabase Storage (salary slip uploads) |
| **Security** | Helmet, CORS, express-rate-limit (100 req / 15 min per IP) |
| **Logging** | Morgan (HTTP), Pino (app) |

---

## Project structure

```
CreditSea/
├── package.json                 # Root scripts: dev, build, seed (runs concurrently)
├── README.md
│
├── backend/
│   ├── .env.example
│   ├── src/
│   │   ├── server.ts            # App entry, middleware, route mounting
│   │   ├── config/              # MongoDB, Supabase client
│   │   ├── models/              # User, BorrowerProfile, Loan, Payment, Document, etc.
│   │   ├── routes/              # auth, borrower, loans, sanction, disbursement, collection, public
│   │   ├── controllers/
│   │   ├── services/            # loan, BRE, payment, penalty, fraud, notification, storage
│   │   ├── middleware/          # auth, RBAC, validate, error handler
│   │   ├── validators/          # Zod schemas
│   │   ├── utils/               # JWT, ApiError, pagination, logger
│   │   └── seed/seed.ts         # Demo users for all roles
│   └── package.json
│
└── frontend/
    ├── .env.local               # NEXT_PUBLIC_API_URL (create from instructions below)
    ├── src/
    │   ├── app/                 # Next.js App Router
    │   │   ├── page.tsx         # Landing
    │   │   ├── (auth)/          # login, register
    │   │   ├── (borrower)/      # dashboard, apply, my-loans, profile, etc.
    │   │   ├── (dashboard)/     # operations modules
    │   │   └── operations/login/
    │   ├── components/          # UI, borrower, dashboard, landing
    │   ├── services/            # API clients per domain
    │   ├── store/               # Zustand (auth, application, dashboard)
    │   ├── hooks/
    │   └── lib/                 # validators, export utils, nav config
    └── package.json
```

---

## Prerequisites

| Requirement | Notes |
|-------------|--------|
| **Node.js 18+** | LTS recommended |
| **npm** | Comes with Node |
| **MongoDB** | Local install, Docker, or [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) |
| **Supabase** (optional but recommended) | Required for **salary slip upload**; app runs without it for other features |

---

## Setup guide

### 1. Clone and install dependencies

From the repository root:

```bash
npm install
npm install --prefix backend
npm install --prefix frontend
```

### 2. Configure MongoDB

**Option A — Local MongoDB**

Ensure MongoDB is running on `mongodb://localhost:27017`.

**Option B — MongoDB Atlas**

1. Create a free cluster at [mongodb.com/atlas](https://www.mongodb.com/atlas).
2. Create a database user and allow your IP (or `0.0.0.0/0` for dev only).
3. Copy the connection string, e.g. `mongodb+srv://user:pass@cluster.mongodb.net/creditsea`.

### 3. Backend environment

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env` — minimum required:

```env
PORT=5000
MONGO_URI=mongodb://localhost:27017/creditsea
JWT_SECRET=use_a_long_random_string_in_production
JWT_EXPIRES=7d
FRONTEND_URL=http://localhost:3000
NODE_ENV=development
```

For document uploads, also set:

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
```

**Supabase setup (salary slips)**

1. Create a project at [supabase.com](https://supabase.com).
2. **Settings → API** → copy Project URL and `service_role` key (keep secret; backend only).
3. **Storage** → create a **public** bucket named `salary-slips` (matches `SUPABASE_STORAGE_BUCKET` in code).

Without Supabase, profile and loan flows work; **upload** endpoints will error until keys are set.

### 4. Frontend environment

Create `frontend/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000
```

This must match the backend `PORT` and be allowed by `FRONTEND_URL` in CORS.

### 5. Seed demo users

```bash
npm run seed
```

Creates/updates six users (see [Demo accounts](#demo-accounts--test-walkthrough)). Default password: `Password@123`.

### 6. Start development servers

From the repo root:

```bash
npm run dev
```

This runs **API on port 5000** and **frontend on port 3000** via `concurrently`.

Verify:

| Check | URL |
|-------|-----|
| API health | http://localhost:5000/health |
| Landing | http://localhost:3000 |
| Borrower login | http://localhost:3000/login |
| Operations login | http://localhost:3000/operations/login |

---

## Environment variables

### Backend (`backend/.env`)

| Variable | Required | Description |
|----------|----------|-------------|
| `PORT` | No | API port (default `5000`) |
| `MONGO_URI` | **Yes** | MongoDB connection string |
| `JWT_SECRET` | **Yes** | Secret for signing access tokens |
| `JWT_EXPIRES` | No | Token TTL (default `7d`) |
| `FRONTEND_URL` | **Yes** | CORS origin (e.g. `http://localhost:3000`) |
| `NODE_ENV` | No | `development` or `production` |
| `SUPABASE_URL` | For uploads | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | For uploads | Service role key (never expose to browser) |

### Frontend (`frontend/.env.local`)

| Variable | Required | Description |
|----------|----------|-------------|
| `NEXT_PUBLIC_API_URL` | **Yes** | Backend base URL (e.g. `http://localhost:5000`) |

---

## Running the application

### Development (recommended)

| Command | Where | Description |
|---------|--------|-------------|
| `npm run dev` | Root | Starts API + web together |
| `npm run dev:api` | Root | Backend only (`ts-node-dev`) |
| `npm run dev:web` | Root | Frontend only (`next dev`) |

You can also run from subfolders:

```bash
npm run dev --prefix backend
npm run dev --prefix frontend
```

### Production build

```bash
npm run build
```

Then:

```bash
# Terminal 1 — API
npm run start --prefix backend

# Terminal 2 — Web (after build)
npm run start --prefix frontend
```

Set production env vars (`MONGO_URI`, `JWT_SECRET`, `FRONTEND_URL`, `NEXT_PUBLIC_API_URL`) to your deployed URLs.

---

## Demo accounts & test walkthrough

Password for all seeded users: **`Password@123`**

| Role | Email | Login URL |
|------|--------|-----------|
| Borrower | `borrower@lms.com` | http://localhost:3000/login |
| Sales | `sales@lms.com` | http://localhost:3000/operations/login |
| Sanction | `sanction@lms.com` | http://localhost:3000/operations/login |
| Disbursement | `disburse@lms.com` | http://localhost:3000/operations/login |
| Collection | `collection@lms.com` | http://localhost:3000/operations/login |
| Admin | `admin@lms.com` | http://localhost:3000/operations/login |

### Suggested full pipeline test

1. Log in as **borrower** → complete **Profile** → upload salary slip → add **bank account**.
2. **Apply** for a loan (e.g. ₹1,00,000, 90 days).
3. Log in as **sanction** → approve the application in **Sanction** dashboard.
4. Log in as **disbursement** → disburse the sanctioned loan (moves to `ACTIVE`).
5. Log in as **collection** → record a partial or full payment with a unique **UTR**.
6. Borrower checks **My Loans** / notifications for status updates.

---

## Roles & access control

| Role | Frontend home | API access (summary) |
|------|---------------|----------------------|
| `BORROWER` | `/dashboard`, `/apply`, … | `/api/borrower/*`, `/api/loans/apply`, `/api/loans/my-loans` |
| `SALES` | `/dashboard/sales` | Sales leads, stats, loan notes |
| `SANCTION` | `/dashboard/sanction` | Applied loans approve/reject, priority tags |
| `DISBURSEMENT` | `/dashboard/disbursement` | Sanctioned loans, disburse |
| `COLLECTION` | `/dashboard/collection` | Active loans, record payments |
| `ADMIN` | `/dashboard/admin` | All loans, users, audit, fraud; can access other modules |

JWT is sent as `Authorization: Bearer <token>`. Middleware: `protect` → `authorize("ROLE1", "ROLE2")`.

---

## API overview

Base URL: `http://localhost:5000` (or your `NEXT_PUBLIC_API_URL`).

### Public

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check |
| GET | `/api/public/stats` | Aggregated public stats for landing page |

### Auth (`/api/auth`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/register` | No | Borrower registration |
| POST | `/login` | No | Login (all roles); logs `LoginAttempt` |
| GET | `/me` | Yes | Current user |

### Borrower (`/api/borrower`) — `BORROWER` only

| Method | Path | Description |
|--------|------|-------------|
| GET/PATCH | `/profile`, `/credit-score` | Borrower profile & credit score |
| POST | `/upload` | Salary slip (multipart, Supabase) |
| GET/PATCH | `/notifications`, `/notifications/read` | In-app notifications |
| GET | `/repayment-calendar` | Calendar data for active loans |
| CRUD | `/bank-accounts` | Linked accounts for disbursement |

### Loans (`/api/loans`)

| Method | Path | Role | Description |
|--------|------|------|-------------|
| POST | `/apply` | BORROWER | Submit loan application |
| GET | `/my-loans` | BORROWER | List own loans |
| GET | `/:id/detail` | BORROWER | Loan detail + timeline |
| GET/POST/PATCH/DELETE | `/:loanId/notes` | Ops roles | Internal notes |
| PATCH | `/:loanId/priority` | SANCTION, ADMIN | Priority tags |
| GET | `/:loanId/penalty` | Ops roles | Penalty breakdown |

### Sales (`/api/sales`)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/stats` | Sales KPIs |
| GET | `/leads` | Borrower applications / leads |

### Sanction (`/api/sanction`)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/loans` | Paginated `APPLIED` loans + profile enrichment |
| PATCH | `/:id/approve` | → `SANCTIONED` |
| PATCH | `/:id/reject` | → `REJECTED` (body: `rejectionReason`) |

### Disbursement (`/api/disbursement`)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/loans` | `SANCTIONED` queue |
| PATCH | `/:id/disburse` | → `ACTIVE`, sets `dueDate`, links bank account |

### Collection (`/api/collection`)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/loans` | `ACTIVE` loans (optional `?priority=` filter) |
| POST | `/:loanId/payment` | Record payment (`utr`, `amount`) |

### Admin (`/api/admin`)

| Method | Path | Description |
|--------|------|-------------|
| GET | `/loans`, `/users` | Global lists |
| POST | `/users` | Create operations user |
| GET | `/audit-logs`, `/fraud-alerts` | Compliance & risk |

Responses generally follow:

```json
{
  "success": true,
  "statusCode": 200,
  "message": "…",
  "data": { }
}
```

Errors use the same shape with `success: false` and appropriate HTTP status.

---

## Frontend routes

| Path | Audience | Purpose |
|------|----------|---------|
| `/` | Public | Landing / marketing |
| `/login`, `/register` | Borrower | Auth |
| `/operations/login` | Operations | Staff login (redirects to role dashboard) |
| `/dashboard` | Borrower | Overview |
| `/apply` | Borrower | Loan application wizard |
| `/my-loans` | Borrower | Loan list & detail |
| `/profile` | Borrower | KYC profile & documents |
| `/bank-account` | Borrower | Disbursement accounts |
| `/compare` | Borrower | Loan comparison tool |
| `/calendar` | Borrower | Repayment calendar |
| `/dashboard/sales` | Sales | Leads & pipeline |
| `/dashboard/sanction` | Sanction | Underwriting queue |
| `/dashboard/disbursement` | Disbursement | Payout queue |
| `/dashboard/collection` | Collection | Active loans & payments |
| `/dashboard/admin` | Admin | System overview |

Protected routes use `ProtectedRoute` / `useRoleGuard` and `auth.store` for JWT and role redirects.

---

## Data model

| Collection | Purpose |
|------------|---------|
| **User** | Auth identity: name, email, password (hashed), `role` |
| **BorrowerProfile** | PAN, DOB, salary, employment, credit score, `profileComplete` |
| **Loan** | Amount, tenure, interest, status, priority tags, disbursement metadata |
| **Payment** | UTR, amount, `loanId`, `collectedBy` |
| **BankAccount** | Account details per borrower, `isDefault` |
| **Document** | Uploaded files (e.g. `SALARY_SLIP`) with Supabase URL |
| **InternalNote** | Ops notes on a loan |
| **Notification** | User notifications tied to loan events |
| **AuditLog** | Actor, action, target for compliance |
| **LoginAttempt** | Login success/failure + IP (fraud signals) |

### Loan calculation

Simple interest at **12% per annum**:

\[
\text{interest} = \frac{P \times 12 \times \text{tenureDays}}{365 \times 100}
\]

`totalRepayment = principal + interest`. Overdue **ACTIVE** loans accrue daily penalties (capped at 10% of principal) via `penalty.service`.

### Priority tags

`HIGH_PRIORITY`, `RISKY`, `VIP` — editable by Sanction/Admin on loans.

---

## Business rules (BRE)

Borrower profile validation (`bre.service`) before marking profile complete:

| Rule | Requirement |
|------|-------------|
| Age | 23–50 (from DOB) |
| Salary | ≥ ₹25,000 / month |
| PAN | Format `AAAAA9999A` |
| Employment | Cannot be `UNEMPLOYED` |

Loan application additionally requires `profileComplete === true` and amount/tenure within schema limits on the `Loan` model.

---

## Production build

```bash
npm run build          # compiles backend (tsc) + frontend (next build)
npm run start --prefix backend
npm run start --prefix frontend
```

Checklist for deployment:

- Strong `JWT_SECRET`, HTTPS, restricted CORS `FRONTEND_URL`
- MongoDB replica set / Atlas with backups
- Supabase bucket policies reviewed (public read for slips if using `getPublicUrl`)
- Set `NODE_ENV=production` on API
- Point `NEXT_PUBLIC_API_URL` to your API domain

---

## Troubleshooting

| Issue | What to check |
|-------|----------------|
| `ECONNREFUSED` on API calls | Backend running? `NEXT_PUBLIC_API_URL` correct? |
| CORS errors | `FRONTEND_URL` in `backend/.env` must match browser origin exactly |
| `JWT_SECRET is not configured` | Set `JWT_SECRET` in `backend/.env` and restart API |
| MongoDB connection failed | `MONGO_URI` valid; MongoDB running; Atlas IP whitelist |
| Seed fails | Same `MONGO_URI` as running API; network access to DB |
| Upload fails | `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`; bucket `salary-slips` exists |
| 401 after login | Token in localStorage; clock skew rare; try logout/login |
| Disbursement 400 “no bank account” | Borrower must add account at `/bank-account` |
| Duplicate UTR on payment | Each payment needs a unique UTR string |
| Rate limit (429) | 100 requests / 15 min per IP — wait or restart API in dev |

---

## Scripts reference

| Command | Description |
|---------|-------------|
| `npm run dev` | Run API + frontend concurrently (from root) |
| `npm run dev:api` | Backend only |
| `npm run dev:web` | Frontend only |
| `npm run build` | Production build (backend + frontend) |
| `npm run seed` | Seed/update demo users in MongoDB |

---

## License

Private / internal use unless otherwise specified by the repository owner.
