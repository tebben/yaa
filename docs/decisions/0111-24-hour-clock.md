# 0111 Times use the 24-hour clock

Status: accepted, 2026-12-07.

Context: times shown in the app follow the system locale, so an American locale gets 12-hour times with AM and PM. A 12-hour time is wider, so it wraps in narrow columns such as the list of recent failures, and the same moment reads differently from machine to machine.

Decision:
- Every time the app shows uses the 24-hour clock, such as 13:58 or 13:58:30, whatever the locale.
- No setting switches to the 12-hour clock. People can learn to read a clock like an adult.
- Code asks for this explicitly (`hourCycle: "h23"` in `Intl.DateTimeFormat` options) rather than relying on the locale's default.

Consequences: places that format with the locale's default clock change: `plugins/usage/lib/figures.ts` (`formatMoment`), `plugins/git/lib/StashRow.svelte` and `plugins/git/lib/CommitFacts.svelte`. Layouts can size time columns for the 24-hour width.
