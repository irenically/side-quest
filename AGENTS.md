# Side Quest workspace

Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:db`, `npm run test:e2e`, and `VITE_GAME_MODE=demo npm run build` before shipping gameplay changes. Install Playwright Chromium with `npx playwright install chromium` or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` for an existing installation.

Keep the credential-free world playable. Mission lifecycle, recurrence and XP rules belong in `src/game.ts`. Components should use the world data adapter. Demo data and any future authenticated data must stay separate. When changing server rules, update the migration or add a migration and verify authorization with crew members and an outsider.

Maintain equal player capabilities, optional time/location, no background location tracking, no XP penalties, and privacy for personal missions.

## Community review skills

Use `.agents/skills/impeccable/SKILL.md` for requested UI/UX audits and `.agents/skills/security-best-practices/SKILL.md` for requested security reviews. See `docs/community-skills.md` for versions and commands.
