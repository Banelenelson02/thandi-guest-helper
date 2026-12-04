# Cosy Corner Guest House & Spa: completion plan

> Prepared 4 December 2026. Target: 31 January 2027. This is a proposed scope, not a claim of completion or a guarantee of delivery. Check the latest branch and update this checklist as work progresses.

## Release objective

Release a secure owner dashboard for the existing guest house website, without disrupting WhatsApp bookings or the AI concierge.

## Audit baseline

The audited main branch has the TanStack Router website, Supabase migrations, owner dashboard components, booking and concierge tests. The connected dashboard is currently gated to development/preview. Website checks were successful on 4 December 2026; that is not a production security sign-off.

Start by inspecting:
- `src/routes/admin.tsx`
- `src/features/owner-dashboard/`
- `supabase/migrations/`
- `tests/database/security.mjs`
- `tests/owner-dashboard.test.mjs`

## Implementation checklist

### 1. Establish a safe baseline

- [ ] Review main and feature/cosy-owner-dashboard-integration, feature/owner-dashboard and feature/lindo-room-availability; compare changes and avoid duplicate work.
- [ ] Run the documented checks; inventory environment variables by name only. Confirm staging and production deployment/database boundaries.
- [ ] Review repository visibility with the owner, and confirm deployment integration access before changing visibility. Review history for accidentally committed secrets; rotate any exposed credentials.

**Acceptance criteria:** Clean baseline and documented environment separation; no real guest data in preview.

### 2. Production authentication and data access

- [ ] Keep the existing preview restriction until owner authentication and authorisation are verified in staging.
- [ ] Implement or verify server-enforced workspace access, owner/operator roles, session recovery and sign-out. Test anonymous and unrelated authenticated users against database policies and RPCs.
- [ ] Design a production-safe migration for genuine guest records with minimal necessary fields, input validation, retention and backups. Never weaken preview isolation merely to accept real data.

**Acceptance criteria:** Only authorised staff can read or modify their workspace, including direct API attempts; staging security checks pass.

### 3. Reservation and revenue workflows

- [ ] Validate availability using authoritative persisted records, including simultaneous booking attempts, overlaps, cancellations and local time.
- [ ] Exercise create/edit/cancel/check-in/check-out flows and partial/full payment recording. Verify balances and revenue calculations; payment recording is not payment processing.
- [ ] Verify Lindo and WhatsApp handover preserve current booking policies, room availability and approved pricing. Do not claim a booking is confirmed until it is actually recorded/confirmed.

**Acceptance criteria:** No double bookings in concurrency tests; consistent reservation and ledger state; existing public booking flow still works.

### 4. Release and handover

- [ ] Use synthetic fixtures to run mobile and desktop browser tests, including denied access, expired session and network errors.
- [ ] Document deployment, migration, rollback, backups, recovery, owner onboarding and privacy practices. Obtain owner approval before deploying or importing real records.
- [ ] Prepare a redacted portfolio case study and screenshots; do not publish customer details or credentials.

**Acceptance criteria:** Owner-approved staged rollout; verified restore/rollback path; no production deployment without explicit approval.

## Verification commands

```sh
Read package.json and .github/workflows/checks.yml first; use the repository's existing package manager and test scripts. Run database security tests only against an explicitly designated disposable test database.
```

## Out of scope for this release

Online payment processing, multi-property support and advanced marketing automation.

## Copy this prompt into Codex

```text
You are helping me finish Cosy Corner Guest House & Spa for my portfolio. Read COMPLETION_PLAN.md and the current repository instructions, README, tests, git status and relevant source files. Compare the plan against the actual current branch; do not repeat completed work. Start with the first incomplete phase only. Report the baseline and proposed files to change. Work on a feature branch, preserve existing behavior, and make small testable changes. Use installed skills only where useful: Agent Skills for engineering, Ponytail for simplicity, Graphify for architecture and Playwright for applicable browser checks. Do not install tools, use paid APIs, expose secrets, push, merge, deploy, change production data or perform destructive actions without my explicit approval. Use synthetic data and an isolated test environment. Run relevant tests, report exact commands and results (including failures or unavailable checks), update the checklist only for verified work, and explain your engineering decisions so I can learn. Stop after the phase and recommend the next step.
```

For later sessions: tell Codex to read this file again, review the current branch and continue from the first unchecked acceptance criterion. Never mark a task complete just because code exists.

## Definition of done

- [ ] The core workflow works from a fresh checkout using documented setup.
- [ ] Relevant automated tests pass and actual results are recorded.
- [ ] Known limitations and security/privacy considerations are documented.
- [ ] README, screenshots or demo accurately describe implemented functionality.
- [ ] No secrets, personal data or paid dependencies are needed for the portfolio demo.

## Progress log

| Date | Phase / commit | Tests and outcome | Next step |
| --- | --- | --- | --- |
| 2026-12-04 | Completion plan added | Implementation not started by this documentation change | Verify baseline |
