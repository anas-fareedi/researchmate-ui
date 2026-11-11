## UI performance and cleanup

### User-facing changes
- Keep the current appearance and behavior while reducing unnecessary rerenders in the results list, agent activity, and streamed Q&A.
- Remove only code confirmed to be unused and clean up hook warnings that can cause stale values or extra work.

### Technical approach
- Stabilize callbacks and hook return values so memoized UI can actually skip renders.
- Avoid repeated list work and redundant per-item state where behavior can remain identical.
- Validate with the focused tests, TypeScript, lint, and preview build; inspect the rendered page where relevant.
