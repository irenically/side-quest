# Side Quest

**Life is better in co-op.** Explore Vice District, pick up missions, trade side quests with a partner, and earn the approval of The Boss.

## Start locally

Requires Node 24 and npm.

```sh
npm ci
npm run dev
```

The local development server defaults to demo mode and requires no accounts, API keys, or paid services. The real map loads OpenStreetMap data through OpenFreeMap. Use the map toggle to switch to the bundled demo map, which also loads automatically offline. Chromium, Firefox, or Safari with WebGL can render the map. If WebGL is unavailable, play through the mission journal.

- Select a glowing mission pin for a preview. Use Home Base for location-independent missions and pet care.
- Open **New Mission** to create a request for the other player. Use **Advanced settings** to select a map position, recurrence, or timed release.
- Use the avatar menu to switch between Nova and Jax. Settings also contains the **Demo clock** with an exact date/time and +1 hour, +1 day, and +1 week shortcuts. Live time returns to the device clock. Moving backward hides occurrences with future releases and preserves recorded completions.
- Try **Operation: Caffeine** for a cinematic completion, **Hydration Check** for compact daily feedback, and **Partners in Crime** to submit both co-op contributions.

## Build and install

```sh
VITE_GAME_MODE=demo npm run build
npm run preview
```

A production build without Supabase configuration requires explicit demo opt-in. The build includes a manifest, original icons, standalone display, and an offline shell. Open the production preview online and let the map load before testing offline. Use the browser’s install action or Add to Home Screen. Vercel configuration supports client-side routes. GitHub Pages serves the hosted build.

## Project structure

| Path | Purpose |
| --- | --- |
| `src/game.ts` | Lifecycle, seeded world, releases, recurrence, XP, and achievements |
| `src/storage.ts`, `src/liveWorld.ts` | Separate local demo and authenticated database adapters |
| `src/LiveApp.tsx`, `supabase/functions/side-quest-auth/` | Login gate, household onboarding, and nickname authentication |
| `src/WorldMap.tsx`, `src/mapStyle.ts`, `src/realMapStyle.ts` | MapLibre viewport, fictional map geometry, mission markers |
| `src/App.tsx`, `src/MissionForm.tsx` | HUD, journal, mission creation, crew, reputation, settings |
| `public/` | Original portrait and icons, manifest, service worker |
| `supabase/migrations/` | Relational schema, access policies, invitations, transactional completion |
| `tests/`, `src/game.test.ts` | Playwright and Vitest scenarios |

## Accounts and database

Run `npm run test:db` for a credential-free check with embedded PostgreSQL. To exercise the migration against a full development stack, install the Supabase CLI and start Docker, then run these commands in this project.

```sh
supabase init
supabase start
supabase migration up --local
supabase functions serve side-quest-auth --no-verify-jwt
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from your Supabase project to use the authenticated frontend. A configured build opens at the login screen. To run the separate demo world, build with `VITE_GAME_MODE=demo` and leave Supabase credentials unset.

Register with a nickname and a password. Then create a household crew, or join with the invitation link another member generates in **Crew**. Each member uses a separate account. Open **My profile** to choose a display nickname and upload a JPG, PNG, or WebP avatar. Profile images are stored in a private Supabase bucket and are visible to crew members. Live missions support timed release and deadlines, plus daily, weekly, and selected-weekday repeats. In **New Mission → Advanced settings**, choose a recurrence, local release time, and time zone. Choose an optional start date and earlier cutoff. From an occurrence in the journal, the author can edit or stop future repeats without changing in-progress or past occurrences. One-time missions can be edited before anyone starts them. Nickname-only accounts can generate an optional one-time recovery code under **My profile → Settings → Manage account**. Save this code privately before you lose access. The same panel supports password changes, leaving a crew, and account deletion. [Backend details](docs/architecture.md)

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run test:db
npx playwright install chromium
npm run test:e2e
```

For offline coverage, build with `VITE_GAME_MODE=demo` and run `SIDE_QUEST_PWA=1 npm run test:e2e`.

Use `PLAYWRIGHT_CHROMIUM_EXECUTABLE` for an existing Chromium install. Set `SIDE_QUEST_TEST_URL` to run Playwright against a server already running.

[Gameplay rules](docs/gameplay.md) · [Architecture and scope](docs/architecture.md)

## GitHub Pages

The Pages workflow uses the configured public Supabase URL and publishable key when available and publishes `dist/` on pushes to `main`. In a new repository, set **Settings → Pages → Source** to **GitHub Actions**. Builds under a repository path use hash routing so bookmarked screens reload on GitHub Pages. To build for a repository path locally, run `VITE_GAME_MODE=demo npm run build -- --base /side-quest/`.

The workflow also builds the shopping list from `fellowship-of-the-cart/` and the food inventory from `poka-svezhee/` into their own paths under the same Pages site. The inventory uses Side Quest sign-in and shares its contents with the signed-in crew. Apply `supabase/migrations/20261228103858_crew_inventory.sql` to a new Side Quest database before publishing the inventory app; the Pages workflow does not run database migrations.

### Add Side Quest to your home screen

- **iPhone or iPad**. Open Side Quest in Safari, tap **Share → Add to Home Screen → Add**. If Safari shows **Open as Web App**, leave it on. Launch Side Quest from its new icon. Web Push needs iOS or iPadOS 16.4 or later.
- **Android**. Open Side Quest in Chrome, open the three-dot menu, and tap **Add to Home screen → Install** if offered. Confirm and open the new icon.

After signing in, open **My profile → Settings → Push notifications** to opt in on that device. Send an incoming side quest from a second account to try it. The delivery worker checks once a minute. Scheduled mission pushes also require the mission’s **Announce this mission** option. Notification text stays generic on the lock screen.

### Birthdays

Open **Crew → Important dates** to set your own date or add someone close to the crew. Only a name and month/day are needed for a loved one. Crew members can view the shared list. Each member manages their own birthday, and crew members can update shared contacts. Pick a reminder from 1, 3, 7, 14, or 30 days before the date. On each device, enable **Birthday reminders** in **Settings → Push notifications**. Reminders start at 09:00 in the device time zone and respect quiet hours. February 29 is observed on February 28 in ordinary years.

**Crew → Important dates** also supports annual anniversaries and custom holidays. An optional starting year displays the anniversary count. The Lithuanian calendar uses Europe/Vilnius to show the current or next Saturday and Sunday, and lists statutory holidays under [Article 123 of the Lithuanian Labour Code](https://e-seimas.lrs.lt/portal/legalAct/lt/TAD/10c6bfd07bd511e6a0f68fd135e6f40c/asr). Choose **Remind me** on any official holiday, and enable **Anniversary and holiday reminders** in device push settings.

### Interface design system

Side Quest uses `@irenically/design-system` for the MUI theme contract and shared spacing, surface, control, and accessibility rules. The vendored tarball keeps credential-free installs and Pages builds independent of access to the private design-system repository. It was packed from [design-system commit a7a3166](https://github.com/irenically/design-system/commit/a7a316692bf6121b2c2d55c2f5d630147ccbda38).

The Side Quest palette in `src/appearance.tsx` includes a night scheme, a light scheme, and category-specific mission accents. The appearance setting is local to the device and defaults to dark. The illustrated sign-in and map retain their scene lighting for readability. Inter covers English and Cyrillic UI text, while the display headings and Lucide icons retain the game's identity.

To update the library, pack the reviewed design-system revision with `npm run build:lib` and `npm pack`, replace the tarball reference in `package.json`, and regenerate the lockfile with `npm install`.

Interface reviews use [UI/UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/tree/dc798091282c826f85948d65968ac75492e62b9d) as a checklist for consistent field heights, clearly labeled controls, comfortable touch targets, responsive type, and progressive disclosure. Side Quest’s design-system preset supplies the tokens and preserves the game’s visual identity.
