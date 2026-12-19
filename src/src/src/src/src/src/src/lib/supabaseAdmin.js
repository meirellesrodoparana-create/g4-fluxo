import { createClient } from "@supabase/supabase-js";

// shortcut: falls back to placeholder creds at build time so Next's route
// analysis doesn't throw when SUPABASE_SERVICE_ROLE_KEY isn't set yet;
// set the real env vars in Vercel for this to work at runtime.
export const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co",
  process.env.SUPABASE_SERVICE_ROLE_KEY || "placeholder-service-role-key"
);
