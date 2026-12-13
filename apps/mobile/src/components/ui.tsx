import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode, Ref } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputInstance,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import type { BookingStatus } from '@/lib/api';
import { STATUS_META } from '@/lib/format';
import { colors, radius, spacing, tones } from '@/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityHint?: string;
}

export function Button({ title, onPress, variant = 'primary', loading = false, disabled = false, style, accessibilityHint }: ButtonProps) {
  const inactive = disabled || loading;
  const primary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [
        styles.button,
        primary ? styles.buttonPrimary : styles.buttonSecondary,
        pressed && !inactive && (primary ? styles.buttonPrimaryPressed : styles.buttonSecondaryPressed),
        inactive && styles.buttonDisabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={primary ? colors.white : colors.brand700} />
      ) : (
        <Text style={[styles.buttonText, primary ? styles.buttonTextPrimary : variant === 'danger' ? styles.buttonTextDanger : styles.buttonTextSecondary]}>
          {title}
        </Text>
      )}
    </Pressable>
  );
}

interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string | null | undefined;
  ref?: Ref<TextInputInstance>;
}

export function TextField({ label, error, style, ref, ...input }: TextFieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        style={[styles.input, error ? styles.inputError : null, style]}
        {...input}
      />
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

/** An inline error with an optional retry, for failed actions inside a screen. */
export function ErrorNote({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <View style={styles.errorNote} accessibilityRole="alert">
      <Ionicons name="alert-circle" size={18} color={colors.danger} />
      <Text style={styles.errorNoteText}>{message}</Text>
    </View>
  );
}

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={styles.centered} accessibilityLiveRegion="polite">
      <ActivityIndicator size="large" color={colors.brand600} />
      <Text style={styles.centeredText}>{label}</Text>
    </View>
  );
}

/** Full-screen error for when a screen's data could not be loaded at all. */
export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={styles.centered} accessibilityRole="alert">
      <Ionicons name="cloud-offline-outline" size={40} color={colors.muted} />
      <Text style={styles.centeredTitle}>Couldn't load this</Text>
      <Text style={styles.centeredText}>{message}</Text>
      <Button title="Try again" variant="secondary" onPress={onRetry} style={styles.centeredAction} />
    </View>
  );
}

export function EmptyState({ icon, title, message, action }: { icon: IconName; title: string; message: string; action?: ReactNode }) {
  return (
    <View style={styles.centered}>
      <Ionicons name={icon} size={40} color={colors.brand500} />
      <Text style={styles.centeredTitle}>{title}</Text>
      <Text style={styles.centeredText}>{message}</Text>
      {action ? <View style={styles.centeredAction}>{action}</View> : null}
    </View>
  );
}

export function StatusBadge({ status }: { status: BookingStatus }) {
  const meta = STATUS_META[status];
  const tone = tones[meta.tone];
  return (
    <View style={[styles.badge, { backgroundColor: tone.bg }]}>
      <Text style={[styles.badgeText, { color: tone.fg }]}>{meta.label}</Text>
    </View>
  );
}

export function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, strong && styles.rowStrong]}>{label}</Text>
      <Text style={[styles.rowValue, strong && styles.rowStrong]}>{value}</Text>
    </View>
  );
}

export function Banner({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <View style={styles.banner}>
      <Ionicons name={icon} size={18} color={colors.brand700} />
      <Text style={styles.bannerText}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  button: {
    minHeight: 48,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPrimary: { backgroundColor: colors.brand600 },
  buttonPrimaryPressed: { backgroundColor: colors.brand700 },
  buttonSecondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: '#cbd5e1' },
  buttonSecondaryPressed: { backgroundColor: colors.background },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { fontSize: 15, fontWeight: '600' },
  buttonTextPrimary: { color: colors.white },
  buttonTextSecondary: { color: '#334155' },
  buttonTextDanger: { color: colors.danger },
  field: { gap: spacing.xs + 2 },
  label: { fontSize: 14, fontWeight: '500', color: '#334155' },
  input: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md + 2,
    fontSize: 16,
    color: colors.ink,
  },
  inputError: { borderColor: colors.danger },
  fieldError: { fontSize: 13, color: colors.danger },
  errorNote: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
    backgroundColor: colors.dangerBg,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  errorNoteText: { flex: 1, fontSize: 14, color: colors.danger },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl, gap: spacing.sm },
  centeredTitle: { fontSize: 17, fontWeight: '600', color: colors.ink, marginTop: spacing.sm, textAlign: 'center' },
  centeredText: { fontSize: 14, color: colors.muted, textAlign: 'center' },
  centeredAction: { marginTop: spacing.md, alignSelf: 'stretch' },
  badge: { borderRadius: radius.pill, paddingHorizontal: spacing.sm + 2, paddingVertical: 3, alignSelf: 'flex-start' },
  badgeText: { fontSize: 12, fontWeight: '600' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  rowLabel: { fontSize: 14, color: colors.muted },
  rowValue: { fontSize: 14, color: colors.ink, fontVariant: ['tabular-nums'] },
  rowStrong: { fontSize: 16, fontWeight: '700', color: colors.ink },
  banner: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
    backgroundColor: colors.brand50,
    borderColor: colors.brand100,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  bannerText: { flex: 1, fontSize: 14, color: colors.brand700 },
});
