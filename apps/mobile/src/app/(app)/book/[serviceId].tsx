import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, Card, EmptyState, ErrorNote, ErrorState, LoadingState, TextField } from '@/components/ui';
import { useResource } from '@/hooks/useResource';
import { api, errorMessage } from '@/lib/api';
import { formatDuration } from '@/lib/format';
import { formatMoney } from '@/lib/money';
import { firstAvailableSlot, isSlotAvailable, slotStart, TIME_SLOTS, upcomingDays, type TimeSlot } from '@/lib/schedule';
import { colors, radius, spacing } from '@/theme';

function Chip({ label, selected, disabled = false, onPress }: { label: string; selected: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected, disabled && styles.chipDisabled]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

export default function BookServiceScreen() {
  const { serviceId } = useLocalSearchParams<{ serviceId: string }>();
  const load = useCallback(() => api.services(), []);
  const services = useResource(load);
  const service = services.data?.find((s) => s.id === serviceId);

  // Computed once per visit: the slots shouldn't shift while the customer is choosing.
  const [now] = useState(() => new Date());
  const days = useMemo(() => upcomingDays(now), [now]);
  const initial = useMemo(() => firstAvailableSlot(days, now), [days, now]);
  const [dayKey, setDayKey] = useState(initial?.dayKey ?? days[0]?.key);
  const [slot, setSlot] = useState<TimeSlot | undefined>(initial?.slot);
  const [address, setAddress] = useState('');
  const [addressError, setAddressError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const day = days.find((d) => d.key === dayKey);

  function selectDay(key: string) {
    setDayKey(key);
    const next = days.find((d) => d.key === key);
    // Keep the chosen time if it's still bookable on the new day, otherwise pick the first one that is.
    if (next && !(slot && isSlotAvailable(next.date, slot, now))) setSlot(TIME_SLOTS.find((s) => isSlotAvailable(next.date, s, now)));
  }

  async function submit() {
    const trimmed = address.trim();
    if (trimmed.length < 5) {
      setAddressError('Enter the full address: building, street and district.');
      return;
    }
    if (!service || !day || !slot) return;
    setAddressError(null);
    setError(null);
    setBusy(true);
    try {
      const booking = await api.createBooking({
        serviceId: service.id,
        scheduledAt: slotStart(day.date, slot).toISOString(),
        address: trimmed,
      });
      router.replace({ pathname: '/checkout/[bookingId]', params: { bookingId: booking.id } });
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  if (services.loading) return <LoadingState />;
  if (services.error && !services.data) return <ErrorState message={services.error} onRetry={services.reload} />;
  if (!service) {
    return <EmptyState icon="help-circle-outline" title="Service not found" message="It may no longer be offered." action={<Button title="Back to services" onPress={() => router.back()} />} />;
  }

  const daySlots = day ? TIME_SLOTS.filter((s) => isSlotAvailable(day.date, s, now)) : [];

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={100}>
      <Stack.Screen options={{ title: service.name }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card style={styles.summary}>
          <Text style={styles.description}>{service.description}</Text>
          <Text style={styles.price}>
            {formatMoney(service.priceHalalas)} · {formatDuration(service.durationMinutes)}
          </Text>
        </Card>

        <Text style={styles.section}>Day</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {days.map((d) => (
            <Chip
              key={d.key}
              label={d.label}
              selected={d.key === dayKey}
              disabled={!TIME_SLOTS.some((s) => isSlotAvailable(d.date, s, now))}
              onPress={() => selectDay(d.key)}
            />
          ))}
        </ScrollView>

        <Text style={styles.section}>Start time</Text>
        {daySlots.length === 0 ? (
          <Text style={styles.hint}>No times left on this day. Pick another day.</Text>
        ) : (
          <View style={styles.grid}>
            {daySlots.map((s) => (
              <Chip key={s} label={s} selected={s === slot} onPress={() => setSlot(s)} />
            ))}
          </View>
        )}

        <TextField
          label="Address"
          value={address}
          onChangeText={setAddress}
          error={addressError}
          placeholder="Building, street, district"
          autoComplete="street-address"
          textContentType="fullStreetAddress"
          maxLength={200}
          returnKeyType="done"
        />

        <ErrorNote message={error} />
        <Button title="Continue to payment" onPress={submit} loading={busy} disabled={!slot} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.lg },
  summary: { gap: spacing.xs },
  description: { fontSize: 15, color: colors.muted },
  price: { fontSize: 17, fontWeight: '700', color: colors.ink },
  section: { fontSize: 15, fontWeight: '600', color: colors.ink, marginBottom: -spacing.sm },
  chips: { gap: spacing.sm, paddingRight: spacing.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    minHeight: 40,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipSelected: { backgroundColor: colors.brand600, borderColor: colors.brand600 },
  chipDisabled: { opacity: 0.4 },
  chipText: { fontSize: 14, fontWeight: '500', color: colors.ink },
  chipTextSelected: { color: colors.white },
  hint: { fontSize: 14, color: colors.muted },
});
