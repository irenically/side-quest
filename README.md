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

Production requires explicit demo opt-in. The build includes a manifest, original icons, standalone display, and an offline shell. Open the production preview online and let the map load before testing offline. Use the browser’s install action or Add to Home Screen. Vercel configuration supports client-side routes. No external deployment is configured.

## Project structure

| Path | Purpose |
| --- | --- |
| `src/game.ts` | Lifecycle, seeded world, releases, recurrence, XP, and achievements |
| `src/storage.ts` | Local world adapter and TanStack Query cache |
| `src/WorldMap.tsx`, `src/mapStyle.ts`, `src/realMapStyle.ts` | MapLibre viewport, fictional map geometry, mission markers |
| `src/App.tsx`, `src/MissionForm.tsx` | HUD, journal, mission creation, crew, reputation, settings |
| `public/` | Original portrait and icons, manifest, service worker |
| `supabase/migrations/` | Relational schema, access policies, invitations, transactional completion |
| `tests/`, `src/game.test.ts` | Playwright and Vitest scenarios |

## Database foundation

Run `npm run test:db` for a credential-free check with embedded PostgreSQL. To exercise the migration against a full development stack, install the Supabase CLI and start Docker, then run these commands in this project.

```sh
supabase init
supabase start
supabase migration up --local
```

Users need a profile before creating or joining a crew. The browser currently uses the demo adapter. The authenticated frontend, cross-device synchronization, and Web Push remain to be integrated. [Backend details](docs/architecture.md)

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

The Pages workflow builds the demo and publishes `dist/` on pushes to `main`. In a new repository, set **Settings → Pages → Source** to **GitHub Actions**. Builds under a repository path use hash routing so bookmarked screens reload on GitHub Pages. To build for a repository path locally, run `VITE_GAME_MODE=demo npm run build -- --base /side-quest/`.
