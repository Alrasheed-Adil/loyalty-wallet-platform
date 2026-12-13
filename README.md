# Loyalty Wallet Platform

[![CI](https://github.com/Alrasheed-Adil/loyalty-wallet-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/Alrasheed-Adil/loyalty-wallet-platform/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![NestJS](https://img.shields.io/badge/NestJS-11-e0234e)
![Next.js](https://img.shields.io/badge/Next.js-15-black)
![Expo](https://img.shields.io/badge/Expo-SDK%2058-000020)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-336791)
![AWS](https://img.shields.io/badge/AWS-ECS%20Fargate%20%7C%20RDS-ff9900)

A home-services booking platform with a **customer wallet, card payments, cashback and refunds**, built on a
**double-entry ledger**. Customers book a service, pay by card, by wallet or both, and earn cashback when the job is done.
Operations staff complete jobs and issue full or partial refunds, and the books always balance.

It is the kind of system where small mistakes cost real money: a webhook processed twice, two requests spending the same
balance, a rounding error on every refund. The interesting part of this repo is how it prevents those, and how the tests prove it.

## What it does

- **Book and pay:** choose a service and time, then pay by card, from the wallet, or a mix of both
- **Card payments through a gateway adapter:** hosted payment page, signed webhooks, test cards for success and decline
- **Cashback:** a configurable rule (for example 5%, capped at SAR 25) credited to the wallet when the job is completed
- **Refunds:** full or partial, to the card or the wallet, with the matching share of cashback taken back automatically
- **Mobile app:** a React Native (Expo) customer app with the same flows as the web: book, pay with wallet and card, track bookings, see the wallet
- **Admin console:** complete jobs, issue refunds, change the cashback rule, and see the live ledger trial balance
- **Operable:** OpenAPI docs, health check, Prometheus metrics and a Grafana dashboard, Docker Compose, Terraform for AWS

## Architecture

```mermaid
flowchart LR
  subgraph Client
    W[Next.js web app]
    MA[Expo mobile app]
  end
  subgraph API[NestJS API]
    A[Auth + roles]
    B[Bookings and checkout]
    P[Payments + webhooks]
    R[Admin: complete, refunds, rules]
    L[(Double-entry ledger)]
    B --> L
    P --> L
    R --> L
  end
  G[Card gateway<br/>sandbox adapter]
  DB[(PostgreSQL)]
  M[Prometheus + Grafana]
  W -->|REST + JWT + Idempotency-Key| API
  MA -->|REST + JWT + Idempotency-Key| API
  B -->|create payment| G
  G -->|signed webhook| P
  API --> DB
  M -->|scrape /metrics| API
```

**Stack:** TypeScript (strict) · NestJS 11 · Prisma · PostgreSQL 16 · Next.js 15 (App Router) · Tailwind CSS 4 ·
React Native (Expo SDK 58, Expo Router, expo-secure-store) · Jest + Supertest + jest-expo · Docker Compose · GitHub Actions · Terraform (AWS ECS Fargate, RDS, ALB, Secrets Manager) · Prometheus · Grafana

## How money moves

Every money movement is one journal entry, and its lines always **sum to zero**: value moves between accounts and is never
created or lost. A wallet balance is never stored; it is always the sum of the wallet's ledger lines.

| Event | Lines |
|---|---|
| Card payment of SAR 120 | Gateway clearing −120 · Revenue +120 |
| SAR 30 paid from wallet | Customer wallet −30 · Revenue +30 |
| Cashback of SAR 7.50 earned | Cashback budget −7.50 · Customer wallet +7.50 |
| Refund SAR 50 to wallet | Revenue −50 · Customer wallet +50 |
| Refund SAR 100 to card | Revenue −100 · Gateway clearing +100 |
| Cashback taken back after a refund | Customer wallet −2.50 · Cashback budget +2.50 |

The admin console shows the trial balance (the sum of every account), which must always be exactly zero.

## Design decisions

These are the questions a reviewer asks about a payments system, and the answers this codebase gives.
[docs/design-decisions.md](docs/design-decisions.md) covers each one in more depth.

| Problem | Solution |
|---|---|
| Floating-point money errors | All amounts are integer halalas. Percentages round down in one helper |
| A balance column drifting from history | No balance column. Balance = sum of ledger lines; every entry is validated to sum to zero |
| Two requests spending the same wallet balance | `SELECT … FOR UPDATE` row lock on the wallet inside the transaction. An e2e test fires two checkouts at once |
| Client retries charging twice | `Idempotency-Key` header: the first response is stored and replayed. The same key with a different body gets 422 |
| Gateway sending the same webhook twice | Event ids stored under a unique constraint **in the same transaction** as the work they trigger |
| Forged or replayed webhooks | HMAC-SHA256 over `timestamp.body`, constant-time compare, 5-minute window |
| Holding a DB transaction open while calling the gateway | Checkout is three steps: reserve in a transaction, call the gateway, record. A gateway failure releases the reservation |
| A customer pays on an abandoned checkout page | The late payment is refunded automatically instead of being kept |
| Rounding drift across several partial refunds | Clawback is computed on the cumulative refunded amount minus what was already taken |
| Swapping payment providers | Bookings and refunds depend on a `PaymentProvider` interface, not on a gateway SDK |

## Run it

**With Docker (everything, one command):**

```bash
docker compose up --build
```

| | URL |
|---|---|
| Web app | http://localhost:3000 |
| API docs (Swagger) | http://localhost:4000/docs |
| Grafana dashboard | http://localhost:3001 |
| Prometheus | http://localhost:9090 |

Demo admin: `admin@example.com` / `Admin12345!` (seed data, local only). Register any email as a customer.
Sandbox cards: `4111 1111 1111 1111` succeeds, `4000 0000 0000 0002` is declined.

**Without Docker for the apps** (Postgres still needed):

```bash
cp .env.example .env           # then load it, or export the variables
npm install
cd apps/api && npx prisma migrate deploy && npx prisma db seed && cd ../..
npm run dev:api                # http://localhost:4000
npm run dev:web                # http://localhost:3000
```

## Mobile app

`apps/mobile` is the customer app in React Native with Expo and Expo Router. It talks to the same API as the web app, unchanged.

| Screen | What it does |
|---|---|
| Sign in / Create account | JWT stored in the iOS Keychain / Android Keystore through `expo-secure-store`; an expired token returns you to sign-in |
| Services | The catalog, with pull-to-refresh |
| Book | Pick a day and a time slot, enter the address |
| Checkout | "Use my wallet balance first" toggle with the live wallet/card split. Each tap on Pay sends a new `Idempotency-Key`. The card part opens the sandbox payment page in an in-app browser (`expo-web-browser`); the app then polls the booking until the signed webhook has confirmed or declined the payment |
| My bookings | Status, cashback and refunds; pay or cancel unpaid bookings |
| Wallet | Balance and ledger activity |

Every screen has loading, error (with retry) and empty states. Money is formatted from integer halalas, never floats.

**Run it** (start the API first, with Docker or `npm run dev:api`, and the web app, which hosts the sandbox payment page):

```bash
npm install
cp apps/mobile/.env.example apps/mobile/.env   # set EXPO_PUBLIC_API_URL
npm run dev:mobile                               # then press i (iOS simulator), a (Android emulator) or scan the QR code with Expo Go
```

Where the device finds your computer:

| Device | `EXPO_PUBLIC_API_URL` | Sandbox payment page |
|---|---|---|
| iOS simulator | `http://localhost:4000` | works as is |
| Android emulator or USB device | `http://localhost:4000` after `adb reverse tcp:4000 tcp:4000` | also run `adb reverse tcp:3000 tcp:3000` |
| Phone on the same Wi-Fi | `http://<your LAN IP>:4000` | start the API with `WEB_ORIGIN=http://<your LAN IP>:3000` so the payment link points at your computer |

```bash
npm run test:mobile                  # API client, money formatting, booking slots, payment polling
npm run typecheck -w apps/mobile
```

## Tests

```bash
npm test             # unit tests: ledger rules, cashback and clawback maths, refund split, webhook signatures
npm run test:e2e     # full flow against a real PostgreSQL (needs DATABASE_URL)
```

The end-to-end suite runs the real app against a real database and checks the things that matter:

- card payment confirmed through a signed webhook
- a retried checkout returns the stored response and creates no second payment
- a duplicate webhook is ignored; a forged one is rejected with 401
- a declined card gives the wallet reservation back
- partial and full refunds split correctly and claw back exactly the right cashback
- **two simultaneous checkouts can't spend the same balance**
- after every scenario, the ledger trial balance is zero

CI runs all of it on every push, alongside the web build, the mobile app's typecheck and unit tests, the Docker image builds and `terraform validate`.

## Project structure

```
apps/
  api/                 NestJS API
    prisma/            schema, migrations, seed
    src/
      ledger/          double-entry ledger + pure rules (unit-tested)
      payments/        provider adapter, sandbox gateway, signed webhooks
      bookings/        booking + checkout (wallet/card split)
      admin/           complete, refunds, cashback rule, trial balance
      cashback/ refunds/   pure money rules (unit-tested)
      common/          idempotency interceptor, money helpers
      metrics/         Prometheus metrics
    test/              end-to-end tests
  web/                 Next.js app (customer + admin)
  mobile/              Expo app (customer)
    src/app/           screens (Expo Router: auth group, tabs, book, checkout)
    src/lib/           typed API client, secure session, money, slots, payment polling (unit-tested)
infra/terraform/       AWS: VPC, ALB, ECS Fargate, RDS, ECR, Secrets Manager
ops/                   Prometheus config, Grafana dashboard
docs/                  design decisions
```

## What I would add next

- An outbox table and worker for gateway calls, so refunds survive a gateway outage
- A real gateway adapter (Moyasar or HyperPay) next to the sandbox one
- Wallet expiry for cashback, and per-customer monthly caps
- A React Native (Expo) app for field technicians, using the same API

## License

MIT
