import { createClient } from '@supabase/supabase-js'

// This publishable key is safe to include in the browser app. Access to rows is
// controlled by the database's per-user Row Level Security policies.
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL || 'https://example.invalid',
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'demo-only',
  { auth: { storageKey: 'side-quest-auth-v1', detectSessionInUrl: false } },
)
