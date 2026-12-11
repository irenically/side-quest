# Architecture and scope

The primary application route is the world map. Online play uses OpenFreeMap vector tiles based on OpenStreetMap, rendered in Side Quest’s own MapLibre style. The map toggle selects between real geography and the bundled procedural demo map. Offline play and tile failures fall back to the bundled map. Seeded pins and the demo player dot represent fictional game data around Miami. My Location requests one browser position on demand and uses it to center the real map. Coordinates stay in map component memory and are not saved with the world or shared with other players. The map provider receives tiles for the visible viewport. The local map header selects a nearby town or city label and district from OpenStreetMap vector tiles. A lower-detail tile supplies locality labels outside the detailed tile, without a reverse-geocoding request. Labels are approximate and fall back to “Your area” if the map has no suitable name. `VITE_MAP_STYLE_URL` can replace the online MapLibre style with a licensed style that includes source attribution.

Browser storage is the local authority for the demo. TanStack Query exposes the current snapshot, and storage events refresh other tabs. Game rules are independent of React. Completion is idempotent by mission and player in a local world. A mobile sheet and reduced-motion-aware feedback keep the map context intact. The service worker caches only same-origin shell assets.

## Database migration

- Auth users own profiles. A many-to-many membership table supports independent crews with equal member capabilities. Invitations are single-use tokens redeemed in a transaction. Multiple pets and fixed places belong to a crew.
- Templates and mission occurrences are separate. Participant, objective, completion, and XP tables use foreign keys and uniqueness constraints. Mission reward values are bounded. Private mission reads are restricted to the owner.
- Database entry points are narrow authenticated RPCs. Privileged implementations live in a private schema with a fixed search path and explicit authorization checks. The completion RPC locks the occurrence row before checking state, applying contributions, and inserting rewards in one transaction.
- Migration adds the mission, notification, and XP tables to the Realtime publication. The authenticated client subscribes to crew-scoped mission and roster changes and refetches if Realtime is unavailable.

## Authenticated world

The login screen uses the `side-quest-auth` Edge Function. It resolves a normalized nickname to a private internal identity and delegates password verification, hashing, and session issuance to Supabase Auth. No email address is collected on the Side Quest login screen. The auth user provisioning trigger only acts on Side Quest users and does not change other project settings. There is no email recovery for nickname-only accounts.

After registration, the player creates or joins one household crew. The database enforces one membership per player and one-time invitations. Crew members have equal gameplay through the existing membership policies. Side Quest does not link its crew records to the existing shopping app’s household codes.

The live adapter reads normalized database tables. Mission creation and changes run through RPCs, and the XP ledger is written transactionally by the database. Demo progress is local and separate. Live schedules store one template per series and one mission instance per local occurrence. Supabase Cron advances due series every minute while apps are closed. Templates are locked during generation and the instance key is unique per series and local date. Scheduled background announcements and Web Push are deferred.

The current demo offers Anywhere, Home Base, map pins and reusable saved locations. Attachments and memories, procedural random events, live routes and clustering, and configurable mission chains are future work. The default seeded mystery mission is optional and can be hidden in settings.

For durable in-app announcements beyond the live feed, a trusted database operator can schedule `select private.enqueue_releases()` every minute. The job adds each eligible release to its recipient’s durable in-app queue once. Quiet-hour delivery and Web Push need a separate delivery worker. The embedded PostgreSQL test exercises the migration, isolation, invite redemption, scheduled queue idempotency, and XP RPCs. It does not exercise the Supabase gateway, Realtime transport, or multi-connection concurrency.
