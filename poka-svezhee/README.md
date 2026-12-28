# Пока свежее in Side Quest

This is the food inventory app from [irenically/poka-svezhee](https://github.com/irenically/poka-svezhee), hosted alongside Side Quest at `/poka-svezhee/`. It shares the Side Quest Supabase session and crew. Members of the same crew see and edit one inventory; saved barcode names remain personal.

The original app's independent account and family flows were replaced with Side Quest sign-in and crew membership. Existing data in the original app's separate Supabase project is not copied automatically. Shared sign-in works when both apps are served from the same origin, as they are on GitHub Pages.

## Local development

Use the same public Supabase URL and publishable key as Side Quest. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local`, then run:

```sh
npm ci
npm run dev
```

The Side Quest database schema for this app is in `../supabase/migrations/20261228103858_crew_inventory.sql`. Root `npm run test:db` verifies crew and outsider access. The Pages workflow builds the app with its subpath base and the same public Supabase settings as Side Quest.
