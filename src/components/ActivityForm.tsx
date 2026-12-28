import React, { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Linking, Platform, ScrollView, Switch, Text, View } from 'react-native';
import { router, useNavigation } from 'expo-router';
import { useApp } from '../app-state';
import { Button, Chip, Field, FieldError, Label, Loading, PickerField, Segmented } from './ui';
import { ALL_DAYS_MASK, maskHas, maskToggle, todayLocal, WEEKDAYS_SHORT } from '../domain/dates';
import type { ActivityType } from '../domain/model';
import { scheduleFor } from '../domain/model';
import { describeOffset, OFFSET_OPTIONS, validateEvent, validateHabit, validateTask, type Errors } from '../domain/validation';
import { requestPermission } from '../features/reminders/expoAdapter';
import { getFullScreenIntentGranted, getOverlayGranted } from '../features/reminders/fullScreenAlarm';
import { colors, radius, space, typeColor } from '../theme';

interface FormState {
  type: ActivityType;
  title: string;
  notes: string;
  date: string | null;
  time: string | null;
  endTime: string | null;
  mask: number;
  reminderOn: boolean;
  deliveryMode: 'notification' | 'alarm';
  offset: number;
  reminderTime: string | null;
}

const blank = (type: ActivityType, date: string | null): FormState => ({
  type, title: '', notes: '', date: type === 'habit' ? null : date, time: null, endTime: null, mask: ALL_DAYS_MASK, reminderOn: false, deliveryMode: 'notification', offset: 0, reminderTime: '09:00',
});

export function ActivityForm({ id, initialType, initialDate }: { id?: string; initialType?: ActivityType; initialDate?: string }) {
  const { repo, changed } = useApp();
  const navigation = useNavigation();
  const [form, setForm] = useState<FormState | null>(id ? null : blank(initialType ?? 'task', initialDate ?? null));
  const [original, setOriginal] = useState<FormState | null>(form);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const allowLeave = useRef(false);

  // Load existing activity for edit.
  useEffect(() => {
    if (!id) return;
    (async () => {
      const type = await repo.findActivityType(id);
      if (!type) {
        Alert.alert('Not found', 'This activity no longer exists.');
        allowLeave.current = true;
        router.back();
        return;
      }
      const rem = await repo.getReminder(type, id);
      const base = blank(type, null);
      let f: FormState = base;
      if (type === 'task') {
        const t = (await repo.getTask(id))!;
        f = { ...base, title: t.title, notes: t.notes ?? '', date: t.due_date, time: t.due_time };
      } else if (type === 'event') {
        const e = (await repo.getEvent(id))!;
        f = { ...base, title: e.title, notes: e.notes ?? '', date: e.event_date, time: e.start_time, endTime: e.end_time };
      } else {
        const h = (await repo.getHabit(id))!;
        const sch = await repo.listSchedules(id);
        const cur = scheduleFor(sch, todayLocal()) ?? sch[sch.length - 1];
        f = { ...base, title: h.title, notes: h.notes ?? '', mask: cur?.weekday_mask ?? ALL_DAYS_MASK };
      }
      if (rem) f = { ...f, reminderOn: !!rem.enabled, deliveryMode: rem.delivery_mode === 'alarm' ? 'alarm' : 'notification', offset: rem.offset_minutes ?? 0, reminderTime: rem.local_time ?? '09:00' };
      setOriginal(f);
      setForm(f);
    })().catch((e) => Alert.alert('Could not load', String(e)));
  }, [id, repo]);

  const dirty = !!form && JSON.stringify(form) !== JSON.stringify(original);

  // Unsaved changes prompt (also covers Android back).
  useEffect(() => {
    const unsub = (navigation as unknown as { addListener: (ev: string, cb: (e: { preventDefault: () => void; data: { action: unknown } }) => void) => () => void }).addListener('beforeRemove', (e) => {
      if (allowLeave.current || !dirty) return;
      e.preventDefault();
      Alert.alert('Discard changes?', 'You have unsaved changes.', [
        { text: 'Keep editing', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            allowLeave.current = true;
            navigation.dispatch(e.data.action as never);
          },
        },
      ]);
    });
    return unsub;
  }, [navigation, dirty]);

  if (!form) return <Loading />;
  const set = (p: Partial<FormState>) => setForm({ ...form, ...p });
  const o = original;
  const reminderTouched = !id || !o || !o.reminderOn || o.date !== form.date || o.time !== form.time || o.offset !== form.offset;

  const save = async () => {
    let errs: Errors = {};
    if (form.type === 'task') errs = validateTask({ title: form.title, notes: form.notes, due_date: form.date, due_time: form.time, reminder: { enabled: form.reminderOn, offset_minutes: form.offset } }, new Date(), reminderTouched);
    else if (form.type === 'habit') errs = validateHabit({ title: form.title, notes: form.notes, weekday_mask: form.mask, reminder: { enabled: form.reminderOn, local_time: form.reminderTime } });
    else errs = validateEvent({ title: form.title, notes: form.notes, event_date: form.date, start_time: form.time, end_time: form.endTime, reminder: { enabled: form.reminderOn, offset_minutes: form.offset } }, new Date(), reminderTouched);
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSaving(true);
    try {
      let permission: string = 'granted';
      if (form.reminderOn) permission = await requestPermission().catch(() => 'denied');
      let savedId: string;
      if (form.type === 'task') savedId = await repo.saveTask({ id, title: form.title, notes: form.notes, due_date: form.date, due_time: form.time }, { enabled: form.reminderOn, offset_minutes: form.offset, delivery_mode: form.deliveryMode });
      else if (form.type === 'habit') savedId = await repo.saveHabit({ id, title: form.title, notes: form.notes, weekday_mask: form.mask }, { enabled: form.reminderOn, local_time: form.reminderTime, delivery_mode: form.deliveryMode });
      else savedId = await repo.saveEvent({ id, title: form.title, notes: form.notes, event_date: form.date!, start_time: form.time!, end_time: form.endTime! }, { enabled: form.reminderOn, offset_minutes: form.offset, delivery_mode: form.deliveryMode });
      await changed();
      allowLeave.current = true;
      if (form.reminderOn) {
        const rem = await repo.getReminder(form.type, savedId);
        if (permission !== 'granted' || rem?.status === 'permission_blocked') {
          Alert.alert('Saved — reminder is off', 'Notifications are blocked for Day by Day, so this reminder cannot alert you. You can allow notifications in system settings.', [
            { text: 'Not now' },
            { text: 'Open settings', onPress: () => Linking.openSettings() },
          ]);
        } else if (rem?.status === 'failed') {
          Alert.alert('Saved — reminder failed', 'The activity was saved but the reminder could not be scheduled. Check Settings → Reminders.');
        } else if (form.deliveryMode === 'alarm') {
          const [fsOk, ovOk] = await Promise.all([getFullScreenIntentGranted(), getOverlayGranted()]);
          if (fsOk === false || ovOk === false) {
            Alert.alert(
              'Saved — enable full-screen permissions',
              'To ring full-screen over the lock screen and other apps, enable Full-screen alarms and Display over other apps in Settings → Reminders.',
              [
                { text: 'Later' },
                { text: 'Open Reminder Settings', onPress: () => router.push('/settings/notifications') },
              ],
            );
          }
        }
      }
      router.back();
    } catch (e) {
      Alert.alert('Could not save', e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const t = form.type;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: 48 }} keyboardShouldPersistTaps="handled">
        {!id && (
          <View style={{ marginBottom: space.xl }}>
            <Label>Type</Label>
            <Segmented
              options={[{ value: 'task', label: 'Task' }, { value: 'habit', label: 'Habit' }, { value: 'event', label: 'Event' }]}
              value={t}
              onChange={(v) => {
                const next = { ...form, type: v as ActivityType };
                if (v === 'habit') next.date = null;
                else if (!next.date && v === 'event') next.date = initialDate ?? todayLocal();
                setForm(next);
                setErrors({});
              }}
            />
          </View>
        )}
        <View style={{ height: 3, width: 36, backgroundColor: typeColor[t], borderRadius: 2, marginBottom: space.lg }} />
        <Field label="Title" value={form.title} onChangeText={(v) => set({ title: v })} placeholder={t === 'task' ? 'e.g. Renew passport' : t === 'habit' ? 'e.g. Read 20 pages' : 'e.g. Dentist'} error={errors.title} maxLength={200} autoFocus={!id} />

        {t === 'task' && (
          <>
            <PickerField label="Due date (optional)" mode="date" value={form.date} onChange={(v) => set({ date: v })} onClear={() => set({ date: null, time: null, reminderOn: false })} error={errors.due_date} />
            {form.date && <PickerField label="Due time (optional)" mode="time" value={form.time} onChange={(v) => set({ time: v })} onClear={() => set({ time: null, reminderOn: false })} error={errors.due_time} />}
          </>
        )}
        {t === 'event' && (
          <>
            <PickerField label="Date" mode="date" value={form.date} onChange={(v) => set({ date: v })} error={errors.event_date} />
            <View style={{ flexDirection: 'row', gap: space.md }}>
              <View style={{ flex: 1 }}><PickerField label="Starts" mode="time" value={form.time} onChange={(v) => set({ time: v })} error={errors.start_time} placeholder="Start" /></View>
              <View style={{ flex: 1 }}><PickerField label="Ends" mode="time" value={form.endTime} onChange={(v) => set({ endTime: v })} error={errors.end_time} placeholder="End" /></View>
            </View>
          </>
        )}
        {t === 'habit' && (
          <View style={{ marginBottom: space.lg }}>
            <Label>Repeat</Label>
            <Segmented
              options={[{ value: 'daily', label: 'Every day' }, { value: 'days', label: 'Selected days' }]}
              value={form.mask === ALL_DAYS_MASK ? 'daily' : 'days'}
              onChange={(v) => set({ mask: v === 'daily' ? ALL_DAYS_MASK : 0b0111110 })}
            />
            {form.mask !== ALL_DAYS_MASK && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.md }}>
                {[1, 2, 3, 4, 5, 6, 0].map((wd) => (
                  <Chip key={wd} label={WEEKDAYS_SHORT[wd].slice(0, 2)} accessibilityLabel={WEEKDAYS_SHORT[wd]} selected={maskHas(form.mask, wd)} onPress={() => set({ mask: maskToggle(form.mask, wd) })} />
                ))}
              </View>
            )}
            <FieldError error={errors.weekday_mask} />
            {id && <Text style={{ fontSize: 12, color: colors.inkFaint, marginTop: space.sm }}>Schedule changes apply from today; past days keep their original schedule.</Text>}
          </View>
        )}

        {/* Reminder editor */}
        <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: errors.reminder ? colors.danger : colors.line, padding: space.lg, marginBottom: space.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: '600', color: colors.ink }}>Reminder</Text>
              <Text style={{ fontSize: 13, color: colors.inkSoft }}>
                {t === 'task' && !(form.date && form.time) ? 'Add a due date and time to enable' : t === 'event' ? 'Before the event starts' : t === 'habit' ? 'On each scheduled day' : 'Before the task is due'}
              </Text>
            </View>
            <Switch
              accessibilityLabel="Reminder"
              value={form.reminderOn}
              disabled={t === 'task' && !(form.date && form.time)}
              onValueChange={(v) => set({ reminderOn: v })}
              trackColor={{ true: colors.accent, false: colors.line }}
              thumbColor={colors.white}
            />
          </View>
          {form.reminderOn && (
            <View style={{ marginTop: space.md }}>
              <Label>Alert style</Label>
              <Segmented
                options={[
                  { value: 'notification', label: 'Notification' },
                  { value: 'alarm', label: 'Full-screen alarm' },
                ]}
                value={form.deliveryMode}
                onChange={(v) => set({ deliveryMode: v })}
              />
              {form.deliveryMode === 'alarm' && (
                <Text style={{ fontSize: 12, color: colors.inkSoft, marginTop: 6 }}>
                  Wakes screen and rings over lock screen. Falls back to a standard notification if full-screen permission is off.
                </Text>
              )}
            </View>
          )}
          {form.reminderOn && t !== 'habit' && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.md }}>
              {OFFSET_OPTIONS.map((m) => <Chip key={m} label={describeOffset(m)} selected={form.offset === m} onPress={() => set({ offset: m })} />)}
            </View>
          )}
          {form.reminderOn && t === 'habit' && (
            <View style={{ marginTop: space.md }}>
              <PickerField label="Remind at" mode="time" value={form.reminderTime} onChange={(v) => set({ reminderTime: v })} />
            </View>
          )}
          <FieldError error={errors.reminder} />
        </View>

        <Field label="Notes (optional)" value={form.notes} onChangeText={(v) => set({ notes: v })} multiline maxLength={2000} />

        <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.sm }}>
          <Button title="Cancel" kind="secondary" onPress={() => router.back()} style={{ flex: 1 }} />
          <Button title={id ? 'Save changes' : `Add ${t}`} onPress={save} loading={saving} style={{ flex: 2 }} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
