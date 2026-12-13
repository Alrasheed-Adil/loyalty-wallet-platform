import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { Button, Card, EmptyState, ErrorNote, ErrorState, LoadingState, StatusBadge } from '@/components/ui';
import { useResource } from '@/hooks/useResource';
import { api, errorMessage, type Booking } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { formatMoney } from '@/lib/money';
import { colors, spacing } from '@/theme';

function BookingCard({ booking, cancelling, onCancel }: { booking: Booking; cancelling: boolean; onCancel: () => void }) {
  const unpaid = booking.status === 'PENDING_PAYMENT';
  return (
    <Card>
      <View style={styles.header}>
        <Text style={styles.name}>{booking.service.name}</Text>
        <Text style={styles.total}>{formatMoney(booking.totalHalalas)}</Text>
      </View>
      <StatusBadge status={booking.status} />
      <View style={styles.detail}>
        <Ionicons name="calendar-outline" size={15} color={colors.muted} />
        <Text style={styles.detailText}>{formatDateTime(booking.scheduledAt)}</Text>
      </View>
      <View style={styles.detail}>
        <Ionicons name="location-outline" size={15} color={colors.muted} />
        <Text style={styles.detailText}>{booking.address}</Text>
      </View>
      {booking.cashbackHalalas > 0 || booking.refundedHalalas > 0 ? (
        <Text style={styles.extra}>
          {booking.cashbackHalalas > 0 ? `Cashback ${formatMoney(booking.cashbackHalalas)}. ` : ''}
          {booking.refundedHalalas > 0 ? `Refunded ${formatMoney(booking.refundedHalalas)}.` : ''}
        </Text>
      ) : null}
      {unpaid ? (
        <View style={styles.actions}>
          <Button title="Cancel" variant="danger" onPress={onCancel} loading={cancelling} style={styles.action} />
          <Button
            title="Pay"
            onPress={() => router.push({ pathname: '/checkout/[bookingId]', params: { bookingId: booking.id } })}
            disabled={cancelling}
            style={styles.action}
          />
        </View>
      ) : null}
    </Card>
  );
}

export default function BookingsScreen() {
  const load = useCallback(() => api.bookings(), []);
  const { data, error, loading, refreshing, refresh, reload } = useResource(load, { refetchOnFocus: true });
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const cancel = useCallback(
    (booking: Booking) => {
      Alert.alert('Cancel this booking?', `${booking.service.name}, ${formatDateTime(booking.scheduledAt)}`, [
        { text: 'Keep it', style: 'cancel' },
        {
          text: 'Cancel booking',
          style: 'destructive',
          onPress: async () => {
            setCancellingId(booking.id);
            setActionError(null);
            try {
              await api.cancelBooking(booking.id);
              await refresh();
            } catch (e) {
              setActionError(errorMessage(e));
            } finally {
              setCancellingId(null);
            }
          },
        },
      ]);
    },
    [refresh],
  );

  if (loading) return <LoadingState label="Loading your bookings…" />;
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;

  return (
    <FlatList
      data={data}
      keyExtractor={(b) => b.id}
      renderItem={({ item }) => <BookingCard booking={item} cancelling={cancellingId === item.id} onCancel={() => cancel(item)} />}
      contentContainerStyle={[styles.list, data?.length === 0 && styles.listEmpty]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand600} />}
      ListHeaderComponent={<ErrorNote message={actionError ?? error} />}
      ListEmptyComponent={
        <EmptyState
          icon="calendar-outline"
          title="No bookings yet"
          message="Your upcoming and past bookings will show up here."
          action={<Button title="Browse services" onPress={() => router.navigate('/')} />}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.lg, gap: spacing.md },
  listEmpty: { flexGrow: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  name: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.ink },
  total: { fontSize: 16, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] },
  detail: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  detailText: { flex: 1, fontSize: 14, color: colors.muted },
  extra: { fontSize: 13, color: colors.brand700 },
  actions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.xs },
  action: { flex: 1 },
});
