import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, space } from '../theme';
import { haptics } from '../haptics';

export function Fab({ date }: { date?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add activity"
      onPress={() => {
        haptics.light();
        router.push({ pathname: '/activity/new', params: date ? { date } : {} });
      }}
      style={({ pressed }) => ({
        position: 'absolute', right: space.lg, bottom: space.lg, height: 56, paddingHorizontal: space.xl, borderRadius: radius.pill,
        backgroundColor: colors.ink, flexDirection: 'row', alignItems: 'center', gap: space.sm,
        opacity: pressed ? 0.9 : 1, transform: [{ scale: pressed ? 0.96 : 1 }], elevation: 5,
      })}
    >
      <Ionicons name="add" size={22} color={colors.white} />
      <Text style={{ color: colors.white, fontWeight: '700', fontSize: 15 }}>Add</Text>
    </Pressable>
  );
}

/** Thin proportional progress bar with text label alongside (never colour alone). */
export function Bar({ value, color = colors.accent, height = 8 }: { value: number | null; color?: string; height?: number }) {
  return (
    <View style={{ height, borderRadius: height, backgroundColor: colors.surfaceAlt, overflow: 'hidden' }}>
      {value !== null && <View style={{ width: `${Math.round(value * 100)}%`, height, backgroundColor: color, borderRadius: height }} />}
    </View>
  );
}
