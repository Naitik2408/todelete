# Progress log

## 2026-12-27 — V1 Implementation & Local Preview APK Build

### Completed work
- **M0 (Foundation):** Imported all 25 planning docs into the repository, initialized Expo SDK 58 + React Native 0.88 + TypeScript (strict mode) + Expo Router project, configured `app.json` (`com.daybyday.app`, `allowBackup: false`, notification permissions), `eas.json` (`development`, `preview` APK, `production` AAB), ESLint, and Jest.
- **M1 (Reminder feasibility):** Implemented pure reminder planner ([`src/features/reminders/plan.ts`](../../src/features/reminders/plan.ts)) with stable occurrence keys (preventing duplicates), idempotent serialized reconciliation ([`src/features/reminders/reconcile.ts`](../../src/features/reminders/reconcile.ts)), `expo-notifications` adapter ([`src/features/reminders/expoAdapter.ts`](../../src/features/reminders/expoAdapter.ts)) with runtime permission handling, Android exact-alarm status check/request, and a 15-second notification test trigger in Settings → Reminders. Added native Android full-screen alarm feasibility module (`FullScreenAlarmActivity`, `FullScreenAlarmReceiver`, `FullScreenAlarmModule`) and JS wrapper ([`src/features/reminders/fullScreenAlarm.ts`](../../src/features/reminders/fullScreenAlarm.ts)) with `USE_FULL_SCREEN_INTENT` permission status, lock-screen wake/alarm/vibration/Snooze/Dismiss, and a 15-second full-screen alarm test in Settings → Reminders.
- **M2 (Core domain & SQLite persistence):** Implemented versioned transactional SQLite migrations ([`src/db/schema.ts`](../../src/db/schema.ts)), repository CRUD ([`src/db/repo.ts`](../../src/db/repo.ts)) for one-time Tasks, recurring Habits (with prospective schedule versioning, check-in toggles, and archiving), and same-day Events (with cancellation).
- **M3 (UI/UX):** Implemented all V1 screens:
  - Onboarding (`app/onboarding.tsx`) with skippable intro and week-start preference.
  - Today (`app/(tabs)/today.tsx`) with week strip, pending/completed summary (tasks + habits only), overdue section, schedule, tasks, habits, undated tasks, and undo snackbar.
  - Calendar (`app/(tabs)/calendar.tsx`) with month navigation, today jump, type indicators, and selected-day agenda.
  - Manage (`app/(tabs)/manage.tsx`) with type tabs, search, and completed/archived/past toggles.
  - Activity Create/Edit (`app/activity/new.tsx`, `app/activity/[id]/edit.tsx`, `src/components/ActivityForm.tsx`) with inline validation, unsaved-changes confirmation, habit weekday selector, and reminder editor.
  - Activity Details (`app/activity/[id]/index.tsx`) with type-specific actions, task rescheduling, 6-week habit history grid with past-day correction, archive/restore, event cancel/restore, and confirmed hard delete.
  - Settings & Reminders (`app/settings/index.tsx`, `app/settings/notifications.tsx`).
- **M4 (Progress & Daily Review):** Implemented Progress (`app/(tabs)/progress.tsx`) and Daily Review (`app/review/[date].tsx`) with week/month task completion, habit consistency (using historical schedule versions), streaks, zero-denominator "No data" states, and event exclusion.

### Automated checks executed
- `npm run typecheck` (`tsc --noEmit`): **PASS** (0 errors)
- `npm run lint -- --quiet` (`expo lint`): **PASS** (0 errors)
- `npm test -- --watchAll=false` (`jest`): **PASS** (3 suites, 13/13 tests passed — dates, validation, historical habit schedules, streaks, zero denominators, event exclusion, transactional SQLite migration rollback, CRUD, reminder reconciliation, and full-screen alarm bridge)

### Technical decisions
- **Build method:** Built standalone release APK locally in the VM (`expo prebuild` + `./gradlew assembleRelease`) per owner instruction ("build it locally on your device and put it to drive"), while retaining `eas.json` for future EAS Cloud Builds.
- **Habit reminders:** Materialized 14 days ahead as one-shot alarms with stable occurrence keys, refreshed on app launch and foreground, suppressing already-checked-in occurrences.
- **Data retention:** `android.allowBackup` set to `false` in `app.json`; disclosed in Settings.

### Remaining risks & real-device testing required
- **Real-device reminder matrix NOT YET RUN:** Do not treat automated tests as device delivery proof. Owner must test the installed APK on a physical Android device for: foreground, background, swipe-away, offline, reboot, battery saver, timezone change, permission denial/revocation, exact-alarm toggle, and force-stop limitation.
- **Release signing:** Local `assembleRelease` uses the default Android debug keystore unless a release keystore is configured; sufficient for side-loaded preview testing, not Play Store distribution.
