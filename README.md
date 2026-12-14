This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Development commands

Bun is the package manager and runtime for this project.

```bash
bun install          # install dependencies
bun run dev          # start the Next.js development server
bun run build        # create a production build
bun run start        # serve the production build
bun run typecheck    # TypeScript check
bun run lint         # ESLint
bun run lint:fix     # ESLint with automatic fixes
bun run format       # format files with Prettier
bun run format:check # check formatting
bun run test         # unit tests with Bun Test
bun run test:e2e     # browser tests with Playwright
bun run cdev         # Convex development server
bun run convex:typecheck
```

### Environment

If `.env.local` does not exist, copy `.env.example` to it and replace the public placeholders. Do not overwrite an existing `.env.local`; `bunx convex dev` manages the Convex values there. `.env.local` is gitignored and must never be committed.

### Tests

- `bun run test` runs unit and component tests with Bun Test, using happy-dom and Testing Library.
- `bun run test:e2e` runs Playwright against a temporary Next.js server started on port 3100.
- Generated Convex files in `convex/_generated` are excluded from ESLint and Prettier.

## Convex backend

Convex is the backend and database. Backend functions and generated types live in `convex/`. Do not edit files in `convex/_generated` by hand; the Convex CLI manages them.

### Required environment variables

| Variable                      | Runtime / reader                                                          | Purpose                                                                                  |
| ----------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_CONVEX_URL`      | Next.js browser/server code: `lib/convex.ts`, `lib/auth-server.ts`        | Public `.convex.cloud` URL used by the Convex client and Better Auth proxy.              |
| `NEXT_PUBLIC_CONVEX_SITE_URL` | Next.js server code: `lib/auth-server.ts`                                 | Public `.convex.site` URL used by the Better Auth Next.js proxy.                         |
| `NEXT_PUBLIC_SITE_URL`        | Official Better Auth Next.js guide; not currently read by this repository | Public application URL, normally `http://localhost:3000` locally.                        |
| `CONVEX_DEPLOYMENT`           | Convex CLI                                                                | Selects the deployment the CLI pushes to.                                                |
| `BETTER_AUTH_SECRET`          | Convex deployment; Better Auth reads it automatically                     | Secret used to sign/encrypt Better Auth data. Must be random and at least 32 characters. |
| `SITE_URL`                    | Convex deployment: `convex/auth.ts`                                       | Better Auth `baseURL` and trusted origin.                                                |
| `CONVEX_SITE_URL`             | Convex deployment; provided automatically by Convex                       | JWT issuer and JWKS base URL used by `getAuthConfigProvider()`.                          |

The first four values belong in `.env.local` or the Next.js hosting environment. `BETTER_AUTH_SECRET` and `SITE_URL` belong only in the Convex deployment environment. Do not manually set `CONVEX_SITE_URL`; Convex provides it to backend functions. Only names and placeholders are stored in `.env.example`.

### First-time setup

1. If `.env.local` is absent, copy `.env.example` to `.env.local`; otherwise leave the existing file intact.
2. Run `bunx convex dev` (or `bun run cdev`).
3. Sign in with your Convex account when prompted and create or select a development project.
4. Confirm that the CLI has written `CONVEX_DEPLOYMENT`, `NEXT_PUBLIC_CONVEX_URL`, and `NEXT_PUBLIC_CONVEX_SITE_URL` to `.env.local`.
5. Set the Convex deployment variables in a second terminal. Replace the secret placeholder with a locally generated random secret; do not commit it:

```bash
bunx convex env set BETTER_AUTH_SECRET PASTE_GENERATED_SECRET_HERE
bunx convex env set SITE_URL http://localhost:3000
```

Do not type the angle brackets shown in documentation placeholders. In PowerShell, you can generate and set a random secret without printing it:

```powershell
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
$secret = [Convert]::ToBase64String($bytes)
bunx convex env set BETTER_AUTH_SECRET $secret
$rng.Dispose()
Remove-Variable bytes, secret, rng
```

6. If the public application URL is needed by tooling that follows the official Better Auth guide, add `NEXT_PUBLIC_SITE_URL=http://localhost:3000` to `.env.local`. The current application does not read this variable directly.
7. Leave `bunx convex dev` running while you develop. It watches `convex/`, regenerates `convex/_generated`, and pushes function changes automatically.

### Running the app alongside Convex

Use two terminals:

```bash
# Terminal 1
bunx convex dev

# Terminal 2
bun run dev
```

Open http://localhost:3000. The root layout wraps the app in a single client-side provider using one shared `ConvexReactClient` instance. With Better Auth configured, that provider is `ConvexBetterAuthProvider`; without a Convex URL the homepage still renders and Convex/auth hooks are inert.

If `NEXT_PUBLIC_CONVEX_URL` is missing or invalid, the app still renders, and development builds print a clear warning in the browser console. Convex hooks will not work until the variable is configured.

### Verifying the connection

- `bunx convex dev` reports successful pushes to the configured development deployment.
- `bunx convex dashboard` opens the deployment dashboard.
- `bunx convex codegen --dry-run` validates code generation without writing generated files.
- `bun run convex:typecheck` typechecks Convex functions.
- `bun run typecheck`, `bun run lint`, `bun test`, and `bun run build` verify the Next.js side.

These checks confirm configuration and compilation. They do not prove that a deployed function returned data; that requires a real query once product functions exist.

### Deployment

Production requires manual developer action:

1. Create a production deployment with `bunx convex deploy`.
2. Set `CONVEX_DEPLOYMENT` and the public Convex environment variables in your Vercel project settings (and any other environment that runs the app).
3. Deploy the Next.js app to Vercel.

No deployment credentials or URLs are stored in this repository.

## Staff authentication (Better Auth)

Better Auth is used for cafe staff only. Customers can browse the menu and place QR orders without an account. Email/password sign-up is disabled for public registration: staff accounts are created only through an OWNER-generated invitation.

### Required configuration

| Variable                      | Where it is set                | Purpose                                                                                                            |
| ----------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `BETTER_AUTH_SECRET`          | Convex deployment              | Better Auth reads this automatically for signing/encryption. Keep it secret and use at least 32 random characters. |
| `SITE_URL`                    | Convex deployment              | `convex/auth.ts` reads this as Better Auth `baseURL` and trusted origin.                                           |
| `CONVEX_SITE_URL`             | Convex backend, automatic      | `getAuthConfigProvider()` reads the automatically provided value for JWT validation.                               |
| `NEXT_PUBLIC_CONVEX_URL`      | `.env.local` / Next.js hosting | `lib/convex.ts` and `lib/auth-server.ts` read the public Convex client URL.                                        |
| `NEXT_PUBLIC_CONVEX_SITE_URL` | `.env.local` / Next.js hosting | `lib/auth-server.ts` reads the public Convex site URL.                                                             |
| `NEXT_PUBLIC_SITE_URL`        | `.env.local` / Next.js hosting | Official-guide application URL; not directly read by the current repository.                                       |

Never put `BETTER_AUTH_SECRET` in client code or commit it. The repository contains only placeholders in `.env.example`.

### First-time setup

After `bunx convex dev` has created a deployment, run these commands without printing or committing the secret:

```bash
bunx convex env set BETTER_AUTH_SECRET PASTE_GENERATED_SECRET_HERE
bunx convex env set SITE_URL http://localhost:3000
```

Use your real production site URL instead of `http://localhost:3000` when deploying.

### Architecture

- `convex/convex.config.ts` registers the official Better Auth Convex component.
- `convex/auth.config.ts` configures Convex to accept Better Auth JWTs.
- `convex/auth.ts` creates the Better Auth server instance with the component adapter and Convex plugin.
- `convex/http.ts` mounts Better Auth routes on the Convex deployment.
- `app/api/auth/[...all]/route.ts` proxies auth requests from Next.js to Convex.
- `lib/auth-client.ts` creates the browser auth client with the Convex plugin.
- `lib/auth-server.ts` creates the Next.js server utilities lazily, so missing configuration does not break the build.
- `app/ConvexClientProvider.tsx` uses `ConvexBetterAuthProvider`, which replaces plain `ConvexProvider` because it supplies session-backed tokens to Convex.

If the Convex public URLs are missing, the app still renders, the auth route returns a clear error, and the development console explains what to configure.

### Verifying authentication

- `bun test` covers auth configuration, the auth client plugin, request proxying with header sanitization, missing configuration, and unauthenticated provider state.
- `bun run typecheck`, `bun run lint`, and `bun run build` validate the integration.
- `bunx convex typecheck` validates the Convex functions.
- Live sign-in, session retrieval, and sign-out require a deployed Convex development deployment with the variables above. They are not performed by the unit tests.

## Staff roles, cafe membership and authorization

### Role model

The only staff roles are `OWNER`, `WAITER` and `KITCHEN`. There is no separate MANAGER, CASHIER or generic ADMIN cafe role. The OWNER covers management and cashier responsibilities. These role values are validated in Convex; values supplied by a browser are never used for authorization.

### Data model

- `cafes`: `name`, unique `slug`, `ownerId` (Better Auth user ID), `isActive`, profile fields (description, logo URL, contact email/phone, address, city, state, postal code, country), `openingHours`, `currency` (default `INR`), `timezone` (default `Asia/Kolkata`), `createdAt`, `updatedAt`.
- `staffMemberships`: `cafeId`, `userId` (Better Auth user ID from the trusted Convex identity `subject`), `role`, `status` (`ACTIVE`/`INACTIVE`), `createdAt`, `updatedAt`.

Better Auth owns user storage. The app does not create a duplicate users table. A user can hold memberships in multiple cafes; a cafe can have many staff members. Uniqueness of `(cafeId, userId)` is enforced inside the provisioning mutation. Indexes support membership lookup by `(cafeId, userId)`, by `userId`, and by `(userId, status)`.

### Menu data foundation

Task 06.1 established the database foundation. Category and menu-item owner APIs are implemented separately; public menu queries, ordering flows and menu UI remain out of scope.

| Table             | Fields                                                                                                                                                                                                                                                                 | Ordered indexes                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `menuCategories`  | `cafeId`, `name`, optional `description`, `sortOrder`, `isActive`, timestamps                                                                                                                                                                                          | `cafeId_sortOrder`, `cafeId_isActive_sortOrder`          |
| `menuItems`       | `cafeId`, `categoryId`, `name`, optional `description` and Convex `imageStorageId`, optional `basePricePaise`, `hasVariants`, `isAvailable`, `status` (`ACTIVE`/`ARCHIVED`), optional `dietaryClassification` (`VEG`/`NON_VEG`/`VEGAN`/`EGG`), `sortOrder`, timestamps | `cafeId_categoryId_sortOrder`, `cafeId_status_sortOrder` |
| `menuVariants`    | `cafeId`, `menuItemId`, `name`, `pricePaise`, `isAvailable`, `sortOrder`, timestamps                                                                                                                                                                                   | `cafeId_menuItemId_sortOrder`                            |
| `menuAddonGroups` | `cafeId`, `menuItemId`, `name`, `selectionType` (`SINGLE`/`MULTIPLE`), `minSelections`, `maxSelections`, `sortOrder`, `isActive`, timestamps                                                                                                                           | `cafeId_menuItemId_sortOrder`                            |
| `menuAddons`      | `cafeId`, `addonGroupId`, `name`, `priceDeltaPaise`, `isAvailable`, `sortOrder`, timestamps                                                                                                                                                                            | `cafeId_addonGroupId_sortOrder`                          |

Every menu document stores its cafe tenant ID. Parent-scoped indexes require the cafe ID before the parent ID, so future reads can preserve the tenant boundary while returning ordered results.

### Menu business rules

The reusable rules in `convex/menuRules.ts` cover the constraints that can be shared by future mutations:

- Names must contain non-whitespace characters.
- Sort orders and all monetary values must be non-negative safe integers; money is stored in paise.
- Items without variants require `basePricePaise`. Items with variants use selected variant prices; a base price may be retained as an optional fallback/display value but is not the selected variant price.
- Variant prices and add-on price deltas cannot be negative.
- Add-on `minSelections` and `maxSelections` are non-negative, `minSelections` cannot exceed `maxSelections`, and `SINGLE` groups cannot have a maximum above one. A zero minimum represents an optional group.
- `isAvailable` controls current availability independently from item `status`; archiving does not delete variants or add-on configuration.
- `ACTIVE`/`ARCHIVED` and availability are stored separately so historical order snapshots can remain unchanged.

Convex schema validators enforce field types, enum values, IDs and required fields. Future category/item/variant/add-on mutations must additionally enforce trimmed names, integer/non-negative numeric values, item pricing rules, parent-child cafe equality, category/item/group parent existence, and valid selection configuration. They must also reject ordering of archived items, unavailable items/variants/add-ons, inactive categories and inactive add-on groups. These cross-document and orderability checks cannot be expressed by the schema alone.

Future order creation must copy item, variant and add-on names/prices into immutable order-item snapshots. Menu edits or archival must never rewrite those historical snapshots.

Category management is implemented in `convex/menuCategories.ts` for OWNER users only. It provides `list`, `get`, `create`, `update`, `setActive` and `reorder` operations. Category names are trimmed and compared case-insensitively within the cafe. New categories append after the highest existing sort order when no order is supplied. Reordering requires the complete category ID set, including inactive categories, and assigns contiguous orders from zero in one mutation.

Menu item management is implemented in `convex/menuItems.ts` for OWNER users only. It provides `list`, `get`, `create`, `update`, `setAvailability`, `archive` and `restore` operations. Items can be fixed-price or variant-based, but `hasVariants` is immutable after creation because variants are managed by a later module. Fixed-price items require a non-negative integer `basePricePaise`; variant-based items may omit the base price. Availability is independent from `ACTIVE`/`ARCHIVED` status, but archived items cannot be enabled and restoring an item requires its category to still exist and be active.

Variant management is implemented in `convex/menuVariants.ts` for OWNER users only. It provides `list`, `get`, `create`, `update`, `setAvailability`, `delete` and `reorder` operations. Variants require an active same-cafe item with `hasVariants` enabled. Variant deletion is a hard delete because the current schema has no order or historical snapshot references; future order creation must snapshot variant data and should establish a retention policy before deletion behavior is revisited.

Add-on management is implemented in `convex/menuAddonGroups.ts` and `convex/menuAddons.ts` for OWNER users only. Groups provide `list`, `get`, `create`, `update`, `setActive`, `delete` and `reorder`; add-ons provide `list`, `get`, `create`, `update`, `setAvailability`, `delete` and `reorder`. Group updates always validate the complete selection configuration. Group deletion is rejected while child add-ons exist, preserving the child records and avoiding an implicit cascade. Add-ons use hard deletion because the current schema has no historical order references; future order snapshots must be established before retention policy changes.

Effective menu availability is centralized in `convex/menuAvailability.ts`. Its reusable evaluators walk the category, item, variant, add-on group and add-on hierarchy and return `eligible`, `ownAvailable` and a non-sensitive reason. `api.menuAvailability.inspect` is OWNER-only and supports management inspection; it is not a public menu endpoint. Existing availability mutations remain the state-changing APIs and are not duplicated. Future public menu and order code should call these evaluators before accepting selections.

### Authorization approach

All backend authorization lives in `convex/authorization.ts`:

- `requireAuthenticatedUser` — resolves the user from `ctx.auth.getUserIdentity()`.
- `requireActiveMembership(ctx, cafeId)` — verifies the authenticated user has an active membership in that exact cafe and that the cafe is active.
- `requireRole(ctx, cafeId, role)` and `requireOwner` / `requireWaiter` / `requireKitchen` — enforce role boundaries.
- Internal `checkMembership` / `checkRole` queries let Convex actions authorize through `ctx.runQuery`.

Every operation receives only `{ userId, cafeId, role }`. Client-provided user IDs, roles and cafe IDs are never trusted as authorization.

### Initial owner onboarding

Public sign-up remains disabled. There is intentionally no public owner bootstrap endpoint and no bootstrap secret argument. Passing a secret as a function argument would expose it in shell history, process arguments and Convex execution history.

Instead, `internal.cafes.bootstrapOwner` is an internal-only Convex mutation. Only operators with Convex deployment access (a valid deploy key / CLI login) can invoke it via `bunx convex run`. Browsers cannot call internal functions. Operator access is therefore protected by the existing Convex deployment permissions, with no additional secret to distribute or rotate.

1. An operator creates the first Better Auth user through a trusted server-side flow and obtains its user ID.
2. The operator runs the internal function from their terminal: `bunx convex run cafes:bootstrapOwner '{"name":"My Cafe","slug":"my-cafe","ownerUserId":"..."}'`.
3. The function verifies that the Better Auth user exists, then creates the cafe, the OWNER membership and a one-time completion record in one atomic mutation.

The one-time guard is a `systemBootstrap` record with key `initial_owner`. If it exists, the function throws `CONFLICT` before doing anything else. A different slug or user ID cannot bypass the guard. Slug uniqueness also prevents overwriting an existing cafe's ownership. This guard applies **only** to initial system bootstrap; future authorized creation of additional cafes and owners through the normal product onboarding workflow is unaffected.

### Staff management and invitations

The `/dashboard/staff` page is OWNER-only. It calls `api.staff.listStaff` for the cafe-scoped directory, `api.staff.createInvitation` for WAITER/KITCHEN invitations, and `api.staff.setMembershipStatus` to activate or deactivate existing staff. OWNER/ADMIN is never selectable in this module, and the backend rejects attempts to change the Admin membership.

Invitation tokens are generated server-side, hashed with SHA-256, expire after seven days and are single-use. The raw token is returned only to the Admin that creates the invitation and is held in page state long enough to copy a link; it is not logged or persisted in browser storage. `/accept-invite` verifies the token, then `api.staff.acceptInvitation` creates the Better Auth account through Better Auth's server API and provisions the stored WAITER/KITCHEN role. The accepting request cannot supply or change the role. There is no email delivery integration yet, so the Admin must securely share the copied invitation link manually.

The existing `api.staff.provisionStaff` API remains available for trusted provisioning of an already-created Better Auth user. It still accepts only WAITER/KITCHEN and verifies the target user through the official component adapter. Membership creation is atomic, and an account without a membership has no cafe access.

### Verification

`bun test` runs Convex tests with `convex-test` against the real schema, helpers and functions. Tests register the actual Better Auth component, so user existence and deletion checks exercise the component adapter rather than mocks. Coverage includes unauthenticated rejection, active/inactive memberships and cafes, all three roles, cross-cafe isolation, role escalation, duplicate membership, status-change restrictions, multi-cafe behavior and one-time bootstrap invariants, plus cafe queries/mutations and dashboard/settings rendering.

### Table management and QR codes

`/dashboard/tables` is OWNER-only and manages the cafe-scoped `cafeTables` collection. The backend exposes `api.tables.list`, `get`, `create`, `update`, `setActive`, `generateQr`, `regenerateQr` and `revokeQr`. Table names are trimmed and case-insensitively unique within a cafe; capacity is a positive safe integer. Tables are deactivated rather than deleted.

Each table receives 32 cryptographically random bytes encoded as a 64-character token. The token is intentionally stored recoverably because an Admin must be able to reopen the dashboard and reprint the same QR code. It is a public locator, not an authorization credential: it resolves only an active table in an active cafe and returns the cafe slug, table label and capacity. Regeneration immediately replaces the stored token, while revocation clears it. QR URLs use `/cafe/{cafeSlug}/menu?table={opaqueToken}` and never include internal IDs. No public menu or ordering route is implemented yet.

## Cafe workspace and owner onboarding

### Architecture

- `/dashboard` is an App Router workspace wrapped by `app/dashboard/layout.tsx` in a client-side `DashboardShell`. The root layout stays a Server Component; Convex/Better Auth remain in `app/ConvexClientProvider.tsx`.
- The shell reads `api.cafes.listMyMemberships` from the trusted Convex identity, shows loading/no-membership/access-pending states, and requires explicit cafe selection when a user has multiple memberships.
- `/dashboard` (Overview) reads `api.cafes.getOwnerDetails` and shows only real cafe data. `/dashboard/settings/cafe` exposes five editable sections backed by OWNER-only mutations.
- Navigation items for Orders, Tables and Reports are clearly marked “Soon”; Staff now links to the OWNER-only staff management module.

### Owner onboarding procedure

Public owner registration does not exist. An operator performs these steps:

1. Create the first Better Auth user through the trusted server-side flow and obtain its user ID.
2. Run `bunx convex run cafes:bootstrapOwner '{"name":"My Cafe","slug":"my-cafe","ownerUserId":"..."}'` with Convex deploy access.
3. That internal mutation verifies the user exists, creates the cafe with default profile/settings, inserts an active OWNER membership and records the one-time `systemBootstrap` completion atomically.
4. Sign in as that user in the browser and open `/dashboard`. The OWNER membership resolves automatically when it is the user's only active membership.

Additional cafes and owners are a later product workflow; the one-time guard applies only to initial setup. Additional staff are provisioned with `api.staff.provisionStaff` as described above.

### Environment variables

The dashboard uses the same variables as Tasks 02–03: `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CONVEX_SITE_URL`, `NEXT_PUBLIC_SITE_URL`, plus Convex deployment variables `CONVEX_DEPLOYMENT`, `BETTER_AUTH_SECRET` and `SITE_URL`. No new secrets were introduced.

### Implemented cafe settings

- **Basic information:** name, slug (unique, validated), description, logo URL.
- **Contact information:** contact email and phone.
- **Business address:** street, city, state, postal code, country.
- **Opening hours:** basic per-weekday open/close times with closed toggles.
- **Regional settings:** currency (three-letter code) and timezone.

All changes are OWNER-only, cafe-scoped, validated on the backend, disable controls while saving, show success/error feedback, reset on cancel and warn about unsaved changes.

### Testing and limitations

Run `bun test`, `bun run test:e2e`, `bunx tsc --noEmit`, `bun run lint`, `bun run build`, `bunx convex typecheck` and `bunx convex codegen --dry-run`.

Known limitations: no image upload infrastructure (logo is a URL string), no live sign-in or deployment verification was performed, opening hours are a basic weekday structure, and shop-level multi-cafe creation/onboarding is a later task.
