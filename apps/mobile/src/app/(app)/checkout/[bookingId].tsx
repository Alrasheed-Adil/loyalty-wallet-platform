import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Banner, Button, Card, ErrorNote, ErrorState, LoadingState, Row, StatusBadge } from '@/components/ui';
import { useResource } from '@/hooks/useResource';
import { api, errorMessage } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { formatMoney, splitPayment } from '@/lib/money';
import { paymentOutcome, pollUntil } from '@/lib/payment';
import { colors, spacing } from '@/theme';

/** Where the checkout is. The card part is paid on the gateway's hosted page, then we wait for its webhook. */
type Phase =
  | { kind: 'review' }
  | { kind: 'submitting' }
  | { kind: 'confirming'; paymentId: string; url: string }
  | { kind: 'paid' }
  | { kind: 'unconfirmed'; paymentId: string; url: string };

export default function CheckoutScreen() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const load = useCallback(() => Promise.all([api.booking(bookingId), api.wallet()]), [bookingId]);
  const { data, error, loading, reload, refresh } = useResource(load);
  const [useWallet, setUseWallet] = useState(true);
  const [phase, setPhase] = useState<Phase>({ kind: 'review' });
  const [actionError, setActionError] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);
  const unmounted = useRef(false);

  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
    };
  }, []);

  const [booking, wallet] = data ?? [];
  const balance = wallet?.balanceHalalas ?? 0;

  // Default the toggle from the balance once it's known: on if there is anything to spend.
  useEffect(() => {
    if (wallet) setUseWallet(wallet.balanceHalalas > 0);
  }, [wallet]);

  /** Polls the booking until the API has processed the gateway's webhook for this payment. */
  const confirm = useCallback(
    async (paymentId: string, url: string) => {
      setPhase({ kind: 'confirming', paymentId, url });
      const { value, done } = await pollUntil(
        () => api.booking(bookingId),
        (b) => paymentOutcome(b, paymentId) !== 'pending',
        { intervalMs: 2000, timeoutMs: 45_000, isCancelled: () => unmounted.current },
      );
      if (unmounted.current) return;
      if (!done || !value) {
        setPhase({ kind: 'unconfirmed', paymentId, url });
      } else if (paymentOutcome(value, paymentId) === 'paid') {
        setPhase({ kind: 'paid' });
      } else {
        // The API has already returned any wallet amount: reload the balance and let the customer try again.
        await refresh();
        if (unmounted.current) return;
        setDeclined(true);
        setPhase({ kind: 'review' });
      }
    },
    [bookingId, refresh],
  );

  const openPaymentPage = useCallback(
    async (paymentId: string, url: string) => {
      try {
        // Resolves when the customer closes the page, whether they paid or not; the webhook decides the outcome.
        await WebBrowser.openBrowserAsync(url, { dismissButtonStyle: 'done', toolbarColor: colors.surface, controlsColor: colors.brand700 });
      } catch (e) {
        setActionError(errorMessage(e));
      }
      await confirm(paymentId, url);
    },
    [confirm],
  );

  async function pay() {
    setActionError(null);
    setDeclined(false);
    setPhase({ kind: 'submitting' });
    try {
      // The client sends a new Idempotency-Key on every tap: a retry after a dropped response is safe on the API side.
      const result = await api.checkout(bookingId, useWallet);
      if (result.providerPaymentId && result.checkoutUrl) await openPaymentPage(result.providerPaymentId, result.checkoutUrl);
      else setPhase({ kind: 'paid' }); // covered in full by the wallet
    } catch (e) {
      setActionError(errorMessage(e));
      setPhase({ kind: 'review' });
    }
  }

  if (loading) return <LoadingState />;
  if (error || !booking || !wallet) return <ErrorState message={error ?? 'Booking not found.'} onRetry={reload} />;

  if (phase.kind === 'paid') {
    return (
      <View style={styles.result}>
        <Ionicons name="checkmark-circle" size={64} color={colors.brand600} />
        <Text style={styles.resultTitle}>Booking confirmed</Text>
        <Text style={styles.resultText}>
          {booking.service.name} on {formatDateTime(booking.scheduledAt)}. Cashback is added to your wallet once the job is completed.
        </Text>
        <Button title="View my bookings" onPress={() => router.dismissTo('/bookings')} style={styles.resultAction} />
      </View>
    );
  }

  if (phase.kind === 'confirming') {
    return (
      <View style={styles.result} accessibilityLiveRegion="polite">
        <ActivityIndicator size="large" color={colors.brand600} />
        <Text style={styles.resultTitle}>Confirming your payment…</Text>
        <Text style={styles.resultText}>Waiting for the payment provider to confirm. This usually takes a few seconds.</Text>
      </View>
    );
  }

  if (phase.kind === 'unconfirmed') {
    return (
      <View style={styles.result}>
        <Ionicons name="time-outline" size={56} color={colors.muted} />
        <Text style={styles.resultTitle}>No confirmation yet</Text>
        <Text style={styles.resultText}>
          If you finished paying, it can take a moment to come through. If you closed the page early, you can open it again.
        </Text>
        <ErrorNote message={actionError} />
        <Button title="Check again" onPress={() => void confirm(phase.paymentId, phase.url)} style={styles.resultAction} />
        <Button title="Open payment page" variant="secondary" onPress={() => void openPaymentPage(phase.paymentId, phase.url)} style={styles.resultAction} />
      </View>
    );
  }

  if (booking.status !== 'PENDING_PAYMENT') {
    return (
      <View style={styles.result}>
        <StatusBadge status={booking.status} />
        <Text style={styles.resultTitle}>Nothing to pay</Text>
        <Text style={styles.resultText}>This booking doesn't need a payment any more.</Text>
        <Button title="View my bookings" onPress={() => router.dismissTo('/bookings')} style={styles.resultAction} />
      </View>
    );
  }

  const { fromWallet, byCard } = splitPayment(booking.totalHalalas, balance, useWallet);
  const submitting = phase.kind === 'submitting';

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {declined ? (
        <Banner icon="information-circle-outline">
          Your card was declined. Any wallet amount you used has been returned, so you can try again.
        </Banner>
      ) : null}

      <Card>
        <Text style={styles.service}>{booking.service.name}</Text>
        <Text style={styles.meta}>{formatDateTime(booking.scheduledAt)}</Text>
        <Text style={styles.meta}>{booking.address}</Text>
      </Card>

      <Card>
        <Row label="Service total" value={formatMoney(booking.totalHalalas)} />
        <Row label="Wallet balance" value={formatMoney(balance)} />
        <View style={styles.toggle}>
          <Text style={[styles.toggleLabel, balance === 0 && styles.toggleLabelDisabled]}>Use my wallet balance first</Text>
          <Switch
            accessibilityLabel="Use my wallet balance first"
            value={useWallet && balance > 0}
            onValueChange={setUseWallet}
            disabled={balance === 0 || submitting}
            trackColor={{ true: colors.brand500, false: colors.border }}
          />
        </View>
        <View style={styles.divider} />
        <Row label="From wallet" value={formatMoney(fromWallet)} />
        <Row label="To pay by card" value={formatMoney(byCard)} strong />
      </Card>

      <ErrorNote message={actionError} />
      <Button
        title={byCard > 0 ? `Pay ${formatMoney(byCard)} by card` : 'Pay with wallet'}
        onPress={() => void pay()}
        loading={submitting}
      />
      {byCard > 0 ? <Text style={styles.note}>You'll finish paying on the secure payment page, then come back here.</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.lg },
  service: { fontSize: 17, fontWeight: '600', color: colors.ink },
  meta: { fontSize: 14, color: colors.muted, marginTop: -spacing.sm },
  toggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, paddingVertical: spacing.xs },
  toggleLabel: { flex: 1, fontSize: 15, color: colors.ink },
  toggleLabelDisabled: { color: colors.muted },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  note: { fontSize: 13, color: colors.muted, textAlign: 'center' },
  result: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl, gap: spacing.md },
  resultTitle: { fontSize: 20, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  resultText: { fontSize: 15, color: colors.muted, textAlign: 'center', lineHeight: 21 },
  resultAction: { alignSelf: 'stretch' },
});
