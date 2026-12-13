import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '@/auth/AuthProvider';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui';
import { useResource } from '@/hooks/useResource';
import { api, type Service } from '@/lib/api';
import { formatDuration } from '@/lib/format';
import { formatMoney } from '@/lib/money';
import { colors, radius, spacing } from '@/theme';

function ServiceCard({ service }: { service: Service }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Book ${service.name}, ${formatMoney(service.priceHalalas)}`}
      onPress={() => router.push({ pathname: '/book/[serviceId]', params: { serviceId: service.id } })}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.cardBody}>
        <Text style={styles.name}>{service.name}</Text>
        <Text style={styles.description}>{service.description}</Text>
        <View style={styles.meta}>
          <Ionicons name="time-outline" size={14} color={colors.muted} />
          <Text style={styles.metaText}>{formatDuration(service.durationMinutes)}</Text>
        </View>
      </View>
      <View style={styles.priceColumn}>
        <Text style={styles.price}>{formatMoney(service.priceHalalas)}</Text>
        <Ionicons name="chevron-forward" size={20} color={colors.brand600} />
      </View>
    </Pressable>
  );
}

export default function ServicesScreen() {
  const { user } = useAuth();
  const load = useCallback(() => api.services(), []);
  const { data, error, loading, refreshing, refresh, reload } = useResource(load);

  if (loading) return <LoadingState label="Loading services…" />;
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;

  return (
    <FlatList
      data={data}
      keyExtractor={(s) => s.id}
      renderItem={({ item }) => <ServiceCard service={item} />}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.brand600} />}
      ListHeaderComponent={
        <View style={styles.hero}>
          <Text style={styles.heroEyebrow}>Hi {user?.name.split(' ')[0] ?? 'there'}</Text>
          <Text style={styles.heroTitle}>Book a cleaner in a minute. Earn cashback in your wallet.</Text>
        </View>
      }
      ListEmptyComponent={<EmptyState icon="sparkles-outline" title="No services yet" message="Check back soon, new services are on the way." />}
    />
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.lg, gap: spacing.md },
  hero: { backgroundColor: colors.brand600, borderRadius: radius.lg, padding: spacing.xl, gap: spacing.sm, marginBottom: spacing.sm },
  heroEyebrow: { color: colors.brand100, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8 },
  heroTitle: { color: colors.white, fontSize: 20, fontWeight: '700', lineHeight: 27 },
  card: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardPressed: { backgroundColor: colors.brand50 },
  cardBody: { flex: 1, gap: spacing.xs },
  name: { fontSize: 16, fontWeight: '600', color: colors.ink },
  description: { fontSize: 14, color: colors.muted },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  metaText: { fontSize: 13, color: colors.muted },
  priceColumn: { alignItems: 'flex-end', justifyContent: 'space-between' },
  price: { fontSize: 16, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] },
});
