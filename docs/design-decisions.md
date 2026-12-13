# Design decisions

Each section is a question a senior engineer would ask in a design review, the answer this codebase gives,
and where to find it.

## 1. Why a double-entry ledger instead of a `balance` column?

A balance column is a cached number. Every bug, race or failed half-update makes it drift from what really happened,
and you can't tell when or why.

Here, every money movement is a `JournalEntry` with `LedgerLine`s that **must sum to zero** (`validateLines` in
`src/ledger/ledger.rules.ts`). A wallet balance is computed as `SUM(amount)` of its lines. The consequences:

- The full history explains every halala. Support can answer "why is my balance X?" from the data alone.
- The system checks itself: the sum of every account in the system must be zero (the trial balance on the admin page).
- Fixing a mistake means posting a reversing entry, never editing history.

The cost is a `SUM` per balance read. It is indexed by `accountId`. At high volume you would add periodic balance
snapshots and only sum lines after the latest snapshot.

**Sign convention:** positive = value moves into the account, negative = value moves out. System accounts (revenue,
gateway clearing, cashback budget) may go negative; customer wallets may not (`LedgerService.post` enforces it).

## 2. How do you stop two requests spending the same balance?

Two checkouts for the same customer can arrive within milliseconds (double-tap, two devices). Both would read
"balance = 42.50" and both would spend it.

`LedgerService.lockAccount` runs `SELECT … FOR UPDATE` on the wallet row inside the transaction. The second
transaction waits until the first commits, then reads the new balance. The e2e test
`never lets two simultaneous checkouts spend the same wallet balance` fires both at once and asserts the total applied
equals the balance exactly. As a last line of defence, `post()` re-checks that no customer wallet went below zero.

Bookings are locked the same way (`PaymentsService.lockBooking`), so a webhook, a cancel and a refund on the same
booking are serialized.

## 3. What happens when the client retries a payment request?

Mobile networks drop responses. The client can't know whether "pay" went through, so it retries.

`POST /bookings/:id/checkout` and `POST /admin/bookings/:id/refunds` require an `Idempotency-Key` header
(`src/common/idempotency.interceptor.ts`):

1. The key is inserted under a unique `(userId, key)` primary key **before** the handler runs. A concurrent duplicate
   gets 409 "in progress" instead of running twice.
2. On success, the status and body are stored, and a retry gets exactly that response.
3. The same key with a different body is a client bug: 422.
4. On failure the key is released, so the client can retry.

## 4. What if the gateway sends the same webhook twice?

Gateways guarantee "at least once", not "exactly once". `WebhooksService.receive` inserts the event id under a
unique constraint **in the same database transaction** as the payment update and ledger entry:

- A second copy hits the constraint (Prisma `P2002`), and we answer 200 `duplicate: true` so the gateway stops retrying.
- If processing throws, the insert is rolled back with it, so the gateway's retry is processed normally.

Storing the event id in a separate step would break one of those two guarantees.

## 5. How do you know a webhook really came from the gateway?

`src/payments/webhook-signature.ts`: the gateway signs `${timestamp}.${rawBody}` with HMAC-SHA256 using a shared secret.

- The signature covers the **raw bytes** (Nest's `rawBody: true`). Re-serializing the parsed JSON could change the
  bytes and break the signature.
- Comparison uses `timingSafeEqual`, so response timing reveals nothing about the expected signature.
- Events older than 5 minutes are rejected, so a captured request can't be replayed later.

## 6. Why is checkout three steps and not one transaction?

Calling an external API inside a database transaction holds row locks for as long as the gateway takes, maybe seconds,
and blocks every other request on that wallet. So `BookingsService.checkout`:

1. **Transaction:** lock, reserve the wallet part (a real ledger entry), record the card/wallet split.
2. **Gateway call:** create the card payment.
3. **Record** the payment. If step 2 failed, a compensating transaction releases the wallet reservation.

If the card is later declined (webhook `payment.failed`), the same release runs. Refunds still call the sandbox gateway
inside the transaction because it answers instantly; with a real gateway that call moves to an outbox (see 10).

## 7. When is cashback earned, and what happens on refund?

Cashback is credited when the job is **completed**, not when it is paid. A paid booking can still be cancelled, and
paying cashback early just creates clawbacks.

On a refund after completion, the same share of cashback is taken back (`clawbackFor` in `cashback.rules.ts`). Two details:

- **No rounding drift:** we compute the cumulative share for everything refunded so far and subtract what was already
  taken. Three partial refunds take back exactly what one full refund would (there's a unit test for this).
- **No negative wallets:** if the customer has already spent the cashback, we take what is there and write off the rest
  (reported as `cashbackShortfallWrittenOff`), rather than pushing the wallet below zero.

## 8. How is a refund split between card and wallet?

`allocateRefund` in `refund.rules.ts`:

- **To wallet:** everything goes to the wallet as instant store credit.
- **To original method:** the card gets back what was charged to it first; anything beyond that was originally paid
  from the wallet, so it goes back to the wallet.

## 9. Why integer halalas?

`0.1 + 0.2 !== 0.3` in floating point. All amounts are integer halalas (1 SAR = 100). Percentages are basis points and
round down in one place (`percentOf`), so the platform never pays out more than a rule allows.

## 10. What would change for production scale?

- **Outbox pattern** for gateway calls (refunds, captures): write the intent in the transaction, and let a worker call
  the gateway with retries. This also removes the remaining gateway call inside the refund transaction.
- **Balance snapshots** so a balance read doesn't sum all history.
- **Reconciliation job** comparing gateway settlement reports with the `GATEWAY_CLEARING` account.
- **Multi-AZ** RDS and two or more tasks per service (see `infra/terraform/README.md`).
