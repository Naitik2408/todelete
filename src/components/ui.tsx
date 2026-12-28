import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { colors, fonts, radius, space, typeColor, typeLabel } from '../theme';
import { haptics } from '../haptics';
import type { ActivityType } from '../domain/model';
import { formatDate, formatTime, parseLocalDate, toLocalDate, toTime } from '../domain/dates';

export function Display({ children, size = 30 }: { children: React.ReactNode; size?: number }) {
  return <Text accessibilityRole="header" style={{ fontFamily: fonts.display, fontSize: size, color: colors.ink, letterSpacing: -0.5 }}>{children}</Text>;
}

export function Label({ children, style }: { children: React.ReactNode; style?: object }) {
  return <Text style={[styles.label, style]}>{children}</Text>;
}

export function Body({ children, soft, style, numberOfLines }: { children: React.ReactNode; soft?: boolean; style?: object; numberOfLines?: number }) {
  return <Text numberOfLines={numberOfLines} style={[{ fontSize: 15, color: soft ? colors.inkSoft : colors.ink, lineHeight: 21 }, style]}>{children}</Text>;
}

export function Section({ title, count, children, right }: { title: string; count?: number; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={{ marginTop: space.xl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space.sm }}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
        {count !== undefined && <Text style={styles.sectionCount}>{count}</Text>}
        <View style={{ flex: 1 }} />
        {right}
      </View>
      {children}
    </View>
  );
}

/** Type indicator uses shape + colour (never colour alone): task = rounded square, habit = circle, event = bar. */
export function TypeMark({ type, size = 10 }: { type: ActivityType; size?: number }) {
  const c = typeColor[type];
  if (type === 'event') return <View style={{ width: 4, height: size * 2.2, borderRadius: 2, backgroundColor: c }} />;
  return <View style={{ width: size, height: size, borderRadius: type === 'habit' ? size : 3, backgroundColor: c }} />;
}

export function Check({ checked, onPress, type, label }: { checked: boolean; onPress: () => void; type: 'task' | 'habit'; label: string }) {
  const c = typeColor[type];
  const [scale] = useState(() => new Animated.Value(1));

  useEffect(() => {
    Animated.sequence([
      Animated.spring(scale, { toValue: checked ? 1.16 : 0.92, useNativeDriver: true, speed: 45, bounciness: 10 }),
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 35, bounciness: 6 }),
    ]).start();
  }, [checked, scale]);

  return (
    <Pressable
      onPress={() => {
        if (!checked) haptics.success();
        else haptics.tap();
        onPress();
      }}
      hitSlop={8}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
    >
      <Animated.View
        style={{
          width: 26, height: 26, borderRadius: type === 'habit' ? 13 : 7, borderWidth: 2, borderColor: c,
          backgroundColor: checked ? c : 'transparent', alignItems: 'center', justifyContent: 'center',
          transform: [{ scale }],
        }}
      >
        {checked && <Ionicons name="checkmark" size={17} color={colors.white} />}
      </Animated.View>
    </Pressable>
  );
}

export const ActivityRow = React.memo(function ActivityRow({
  type, title, meta, done, onPress, onToggle, muted, badge,
}: {
  type: ActivityType; title: string; meta?: string; done?: boolean; onPress: () => void; onToggle?: () => void; muted?: boolean; badge?: { text: string; tone: 'danger' | 'warn' | 'neutral' };
}) {
  return (
    <View style={[styles.row, muted && { opacity: 0.6 }]}>
      {onToggle && (type === 'task' || type === 'habit') ? (
        <Check checked={!!done} onPress={onToggle} type={type} label={`${done ? 'Mark not done' : 'Mark done'}: ${title}`} />
      ) : (
        <View style={{ width: 48, alignItems: 'center' }}><TypeMark type={type} /></View>
      )}
      <Pressable
        onPress={() => {
          haptics.tap();
          onPress();
        }}
        accessibilityRole="button"
        accessibilityLabel={`${typeLabel[type]}: ${title}${meta ? `, ${meta}` : ''}`}
        style={({ pressed }) => ({
          flex: 1, paddingVertical: space.md, paddingRight: space.md, minHeight: 56, justifyContent: 'center',
          backgroundColor: pressed ? colors.bg : 'transparent',
        })}
      >
        <Text style={[styles.rowTitle, done && { textDecorationLine: 'line-through', color: colors.inkFaint }]}>{title}</Text>
        {(meta || badge) && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: 2, flexWrap: 'wrap' }}>
            {badge && <Badge {...badge} />}
            {meta ? <Text style={styles.rowMeta}>{meta}</Text> : null}
          </View>
        )}
      </Pressable>
      <Ionicons name="chevron-forward" size={18} color={colors.inkFaint} style={{ marginRight: space.md }} />
    </View>
  );
});

export function Badge({ text, tone }: { text: string; tone: 'danger' | 'warn' | 'neutral' | 'accent' }) {
  const map = { danger: [colors.dangerSoft, colors.danger], warn: [colors.warnSoft, colors.warn], neutral: [colors.surfaceAlt, colors.inkSoft], accent: [colors.accentSoft, colors.accent] };
  const [bg, fg] = map[tone];
  return <Text style={{ backgroundColor: bg, color: fg, fontSize: 12, fontWeight: '600', paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, overflow: 'hidden' }}>{text}</Text>;
}

export function Group({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.group, style]}>
      {items.map((c, i) => (
        <View key={i} style={i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line } : undefined}>{c}</View>
      ))}
    </View>
  );
}

export function Button({ title, onPress, kind = 'primary', icon, disabled, loading, style }: { title: string; onPress: () => void; kind?: 'primary' | 'secondary' | 'danger' | 'ghost'; icon?: keyof typeof Ionicons.glyphMap; disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle> }) {
  const bg = { primary: colors.accent, secondary: colors.surfaceAlt, danger: colors.dangerSoft, ghost: 'transparent' }[kind];
  const fg = { primary: colors.white, secondary: colors.ink, danger: colors.danger, ghost: colors.accent }[kind];
  return (
    <Pressable
      onPress={() => {
        if (kind === 'danger') haptics.warning();
        else haptics.light();
        onPress();
      }}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!(disabled || loading) }}
      style={({ pressed }) => [{
        minHeight: 48, borderRadius: radius.pill, backgroundColor: bg, paddingHorizontal: space.xl,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm,
        opacity: disabled ? 0.5 : pressed ? 0.88 : 1,
        transform: [{ scale: pressed ? 0.98 : 1 }],
      }, style]}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Ionicons name={icon} size={18} color={fg} /> : null}
      <Text style={{ color: fg, fontSize: 15, fontWeight: '600' }}>{title}</Text>
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, color = colors.ink }: { icon: keyof typeof Ionicons.glyphMap; onPress: () => void; label: string; color?: string }) {
  return (
    <Pressable
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => ({ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, opacity: pressed ? 0.65 : 1 })}
    >
      <Ionicons name={icon} size={22} color={color} />
    </Pressable>
  );
}

export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: colors.surfaceAlt, borderRadius: radius.pill, padding: 3 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => {
              if (!on) haptics.tap();
              onChange(o.value);
            }}
            style={{ flex: 1, minHeight: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.surface : 'transparent' }}
          >
            <Text style={{ fontWeight: on ? '700' : '500', color: on ? colors.ink : colors.inkSoft }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, selected, onPress, accessibilityLabel }: { label: string; selected: boolean; onPress: () => void; accessibilityLabel?: string }) {
  return (
    <Pressable
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => ({
        minHeight: 44, minWidth: 44, paddingHorizontal: space.md, borderRadius: radius.pill, borderWidth: 1.5,
        borderColor: selected ? colors.accent : colors.line, backgroundColor: selected ? colors.accent : colors.surface,
        alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.96 : 1 }],
      })}
    >
      <Text style={{ color: selected ? colors.white : colors.ink, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={{ paddingVertical: space.xl, paddingHorizontal: space.lg, alignItems: 'flex-start', borderWidth: 1, borderStyle: 'dashed', borderColor: colors.line, borderRadius: radius.lg }}>
      <Text style={{ fontFamily: fonts.display, fontSize: 18, color: colors.ink }}>{title}</Text>
      {body && <Body soft style={{ marginTop: 4 }}>{body}</Body>}
      {action && <Button title={action.label} kind="secondary" icon="add" onPress={action.onPress} style={{ marginTop: space.md }} />}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={{ padding: space.xl, gap: space.md }}>
      <Display size={22}>Something went wrong</Display>
      <Body soft>Your data has not been changed. {message}</Body>
      <Button title="Try again" onPress={onRetry} icon="refresh" />
    </View>
  );
}

export function Loading() {
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xxl }}><ActivityIndicator color={colors.accent} /></View>;
}

export function Field({ label, error, ...props }: TextInputProps & { label: string; error?: string }) {
  return (
    <View style={{ marginBottom: space.lg }}>
      <Label>{label}</Label>
      <TextInput
        placeholderTextColor={colors.inkFaint}
        accessibilityLabel={label}
        {...props}
        style={[styles.input, props.multiline && { minHeight: 88, textAlignVertical: 'top' }, error && { borderColor: colors.danger }]}
      />
      {error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    </View>
  );
}

export function FieldError({ error }: { error?: string }) {
  return error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null;
}

/** Date/time selector. Android uses the native dialog. */
export function PickerField({ label, mode, value, onChange, onClear, error, placeholder }: { label: string; mode: 'date' | 'time'; value: string | null; onChange: (v: string) => void; onClear?: () => void; error?: string; placeholder?: string }) {
  const open = () => {
    const current = value ? (mode === 'date' ? parseLocalDate(value) : new Date(`2000-01-01T${value}:00`)) : new Date();
    DateTimePickerAndroid.open({
      value: current,
      mode,
      is24Hour: false,
      onChange: (e, d) => {
        if (e.type === 'set' && d) onChange(mode === 'date' ? toLocalDate(d) : toTime(d));
      },
    });
  };
  const text = value ? (mode === 'date' ? formatDate(value) : formatTime(value)) : placeholder ?? (mode === 'date' ? 'No date' : 'No time');
  return (
    <View style={{ marginBottom: space.lg }}>
      <Label>{label}</Label>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`${label}: ${text}. Change`} style={[styles.input, { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, justifyContent: 'flex-start' }, error && { borderColor: colors.danger }]}>
          <Ionicons name={mode === 'date' ? 'calendar-outline' : 'time-outline'} size={18} color={colors.inkSoft} />
          <Text style={{ fontSize: 16, color: value ? colors.ink : colors.inkFaint }}>{text}</Text>
        </Pressable>
        {value && onClear && <IconButton icon="close-circle" label={`Clear ${label}`} onPress={onClear} color={colors.inkFaint} />}
      </View>
      <FieldError error={error} />
    </View>
  );
}

// ---------- Snackbar with undo ----------
type Snack = { message: string; action?: { label: string; onPress: () => void } };
const SnackCtx = createContext<(s: Snack) => void>(() => undefined);
export const useSnack = () => useContext(SnackCtx);

export function SnackbarProvider({ children }: { children: React.ReactNode }) {
  const [snack, setSnack] = useState<Snack | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((s: Snack) => {
    if (timer.current) clearTimeout(timer.current);
    setSnack(s);
    timer.current = setTimeout(() => setSnack(null), 4500);
  }, []);
  return (
    <SnackCtx.Provider value={show}>
      {children}
      {snack && (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: space.lg, right: space.lg, bottom: 96 }}>
          <View accessibilityLiveRegion="polite" style={{ backgroundColor: colors.ink, borderRadius: radius.md, paddingLeft: space.lg, minHeight: 52, flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ color: colors.white, flex: 1, fontSize: 15 }}>{snack.message}</Text>
            {snack.action && (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  snack.action?.onPress();
                  setSnack(null);
                }}
                style={{ paddingHorizontal: space.lg, minHeight: 48, justifyContent: 'center' }}
              >
                <Text style={{ color: '#9FD3BF', fontWeight: '700' }}>{snack.action.label}</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}
    </SnackCtx.Provider>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '600', color: colors.inkSoft, marginBottom: 6, letterSpacing: 0.2 },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: colors.inkSoft, textTransform: 'uppercase', letterSpacing: 1.1 },
  sectionCount: { fontSize: 13, color: colors.inkFaint, marginLeft: space.sm, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface },
  rowTitle: { fontSize: 16, color: colors.ink, fontWeight: '500' },
  rowMeta: { fontSize: 13, color: colors.inkSoft },
  group: { backgroundColor: colors.surface, borderRadius: radius.lg, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  input: { minHeight: 50, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, paddingHorizontal: space.md, fontSize: 16, color: colors.ink, justifyContent: 'center' },
  error: { color: colors.danger, fontSize: 13, marginTop: 4 },
});
