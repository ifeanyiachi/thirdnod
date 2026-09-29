# Phase 0 staging fixture

The fixture is a deterministic, database-level dataset for authorization,
tenant-isolation, and concurrency tests. It contains two workspaces, six
users, a shared active user, and a suspended member. It does not create login
credentials or call payment providers.

## Seed

Use a disposable staging database only:

```powershell
$env:NODE_ENV = 'staging'
$env:PHASE0_FIXTURE_CONFIRM = 'I_UNDERSTAND'
pnpm phase0:seed-fixture
```

The command requires `DATABASE_URL`, refuses `NODE_ENV=production`, uses the
`phase0-*` slug/email namespace, and is idempotent. The marker
`thirdnod-phase0-fixture` is stored on the workspace description and member
job title so the records can be identified during cleanup. Cleanup is an
explicit staging-database operation approved by the staging owner; the seed
script never deletes rows.

## Dataset

| Workspace | Owner | Active members | Special case |
| --- | --- | --- | --- |
| `phase0-alpha` | Alpha Owner | Alpha Member, Shared Member | Suspended User is also present |
| `phase0-beta` | Beta Owner | Shared Member, Beta Member | Shared Member crosses the tenant boundary |

The fixed IDs are defined in `scripts/phase0-fixture.ts`. Tests should use the
exported constants instead of copying IDs.

## Required staging checks

- The seed output reports two workspaces with four Alpha memberships and three
  Beta memberships; confirm the exact counts from the command output before
  testing.
- A member from Alpha cannot read or mutate Beta by changing a workspace ID.
- The suspended member receives the same authorization denial as any inactive
  member.
- Two requests using the same fixture account can run concurrently without
  creating duplicate financial, points, gift, or notification effects.
- The fixture can be recreated from an empty staging database after migrations
  using `pnpm db:migrate` followed by the seed command.

The fixture has four Alpha memberships and three Beta memberships, while only
six of those memberships are active.
