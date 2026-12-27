import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp, useData } from '../../src/app-state';
import { dayAgenda, dayMarkers, loadAll } from '../../src/features/agenda';
import { AgendaList } from '../../src/components/AgendaList';
import { Fab } from '../../src/components/bits';
import { Display, ErrorState, IconButton, Loading } from '../../src/components/ui';
import { addDays, addMonths, endOfMonth, formatLongDate, monthLabel, parseLocalDate, startOfMonth, startOfWeek, todayLocal, WEEKDAYS_SHORT } from '../../src/domain/dates';
import { colors, radius, space, typeColor } from '../../src/theme';

export default function Calendar() {
  const { weekStart } = useApp();
  const today = todayLocal();
  const [month, setMonth] = useState(startOfMonth(today));
  const [selected, setSelected] = useState(today);
  const { data, error, reload } = useData(loadAll);

  const cells = useMemo(() => {
    const first = startOfWeek(month, weekStart);
    const last = endOfMonth(month);
    const out: string[] = [];
    for (let d = first; d <= last || out.length % 7 !== 0; d = addDays(d, 1)) out.push(d);
    return out;
  }, [month, weekStart]);
  const headers = Array.from({ length: 7 }, (_, i) => WEEKDAYS_SHORT[(weekStart + i) % 7].slice(0, 1));

  const goToday = () => {
    setMonth(startOfMonth(today));
    setSelected(today);
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: 120 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}><Display>{monthLabel(month)}</Display></View>
          <IconButton icon="chevron-back" label="Previous month" onPress={() => setMonth(addMonths(month, -1))} />
          <IconButton icon="chevron-forward" label="Next month" onPress={() => setMonth(addMonths(month, 1))} />
        </View>
        <Pressable onPress={goToday} accessibilityRole="button" style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ color: colors.accent, fontWeight: '700' }}>Jump to today</Text>
        </Pressable>

        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !data ? (
          <Loading />
        ) : (
          <>
            <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.sm, borderWidth: 1, borderColor: colors.line }}>
              <View style={{ flexDirection: 'row' }}>
                {headers.map((h, i) => (
                  <Text key={i} style={{ flex: 1, textAlign: 'center', fontSize: 12, color: colors.inkFaint, fontWeight: '700', paddingVertical: space.sm }}>{h}</Text>
                ))}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {cells.map((d) => {
                  const inMonth = d.slice(0, 7) === month.slice(0, 7);
                  const sel = d === selected;
                  const m = dayMarkers(data, d);
                  const marks = (['task', 'habit', 'event'] as const).filter((t) => m[t]);
                  return (
                    <Pressable
                      key={d}
                      onPress={() => {
                        setSelected(d);
                        if (!inMonth) setMonth(startOfMonth(d));
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: sel }}
                      accessibilityLabel={`${formatLongDate(d)}${marks.length ? `, has ${marks.join(', ')}` : ''}`}
                      style={{ width: `${100 / 7}%`, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: sel ? colors.ink : 'transparent', borderWidth: d === today && !sel ? 1.5 : 0, borderColor: colors.ink }}>
                        <Text style={{ color: sel ? colors.white : inMonth ? colors.ink : colors.inkFaint, fontWeight: d === today ? '800' : '500' }}>{parseLocalDate(d).getDate()}</Text>
                      </View>
                      <View style={{ flexDirection: 'row', gap: 3, height: 6, marginTop: 2 }}>
                        {marks.map((t) => (
                          <View key={t} style={{ width: 5, height: 5, borderRadius: t === 'task' ? 1 : 3, backgroundColor: typeColor[t] }} />
                        ))}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: space.lg, marginTop: space.sm, paddingHorizontal: space.sm }}>
              {(['task', 'habit', 'event'] as const).map((t) => (
                <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 7, height: 7, borderRadius: t === 'task' ? 1 : 4, backgroundColor: typeColor[t] }} />
                  <Text style={{ fontSize: 12, color: colors.inkSoft, textTransform: 'capitalize' }}>{t}s</Text>
                </View>
              ))}
            </View>

            <View style={{ marginTop: space.xl }}>
              <Display size={22}>{formatLongDate(selected)}</Display>
            </View>
            <AgendaList agenda={dayAgenda(data, selected, today)} date={selected} today={today} all={data} />
          </>
        )}
      </ScrollView>
      <Fab date={selected} />
    </SafeAreaView>
  );
}
