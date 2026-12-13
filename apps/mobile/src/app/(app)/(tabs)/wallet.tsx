import { Ionicons } from '@expo/vector-icons';
import { useCallback } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { EmptyState, ErrorNote, ErrorState, LoadingState } from '@/components/ui';
import { useResource } from '@/hooks/useResource';
import { api, type WalletTransaction } from '@/lib/api';
import { entryLabel, formatDateTime } from '@/lib/format';
import { formatMoney, formatSignedMoney } from '@/lib/money';
import { colors, radius, spacing } from '@/theme';

function TransactionRow({ tx }: { tx: WalletTransaction }) {
  const incoming = tx.amountHalalas > 0;
  return (
    <View style={styles.tx} accessible accessibilityLabel={`${entryLabel(tx.type)}, ${formatSignedMoney(tx.amountHalalas)}, ${formatDateTime(tx.createdAt)}`}>
      <View style={[styles.txIcon, { backgroundColor: incoming ? colors.brand50 : colors.background }]}>
        <Ionicons name={incoming ? 'arrow-down' : 'arrow-up'} size={16} color={incoming ? colors.brand600 : colors.muted} />
      </View>
      <View style={styles.txBody}>
        <Text style={styles.txLabel}>{entryLabel(tx.type)}</Text>
        <Text style={styles.txDate}>{formatDateTime(tx.createdAt)}</Text>
      </View>
      <Text style={[styles.txAmount, { color: incoming ? colors.brand700 : colors.ink }]}>{formatSignedMoney(tx.amountHalalas)}</Text>
    </View>
  );
}

export default function WalletScreen() {
  const load = useCallback(() => api.wallet(), []);
  const { data, error, loading, refreshing, refresh, reload } = useResource(load, { refetchOnFocus: true });

  if (loading) return <LoadingState label="Loading your wallet…" />;
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;

  return (
    <FlatList
      data={data?.transactions}
      keyExtractor={(t) => t.id}
      renderItem={({ item }) => <TransactionRow tx={item} />}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand600} />}
      ListHeaderComponent={
        <View style={styles.headerBlock}>
          <ErrorNote message={error} />
          <View style={styles.balanceCard} accessible accessibilityLabel={`Available balance ${formatMoney(data?.balanceHalalas ?? 0)}`}>
            <Text style={styles.balanceLabel}>Available balance</Text>
            <Text style={styles.balance}>{formatMoney(data?.balanceHalalas ?? 0)}</Text>
            <Text style={styles.balanceHint}>Cashback and refunds you can spend on your next booking.</Text>
          </View>
          <Text style={styles.sectionTitle}>Activity</Text>
        </View>
      }
      ListEmptyComponent={
        <EmptyState icon="gift-outline" title="No activity yet" message="Complete a booking to earn cashback. It lands here once the job is done." />
      }
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.lg },
  headerBlock: { gap: spacing.lg, marginBottom: spacing.md },
  balanceCard: { backgroundColor: colors.brand700, borderRadius: radius.lg, padding: spacing.xl, gap: spacing.xs },
  balanceLabel: { color: colors.brand100, fontSize: 14 },
  balance: { color: colors.white, fontSize: 36, fontWeight: '700', fontVariant: ['tabular-nums'] },
  balanceHint: { color: colors.brand100, fontSize: 13, marginTop: spacing.xs },
  sectionTitle: { fontSize: 17, fontWeight: '600', color: colors.ink },
  tx: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  txIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  txBody: { flex: 1, gap: 2 },
  txLabel: { fontSize: 15, fontWeight: '500', color: colors.ink },
  txDate: { fontSize: 13, color: colors.muted },
  txAmount: { fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
});
