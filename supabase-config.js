const SUPABASE_URL = "https://sswkkkoidocrmnzlisox.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_K5HOAbpw-JVwjayD9vcw9w_JE0ie6lP";

if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(SUPABASE_PUBLISHABLE_KEY) &&
    !/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(SUPABASE_PUBLISHABLE_KEY)) {
  console.error("Supabase publishable (anon) key is not configured.");
  window.priestSupabase = null;
} else {
  window.priestSupabase = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
  );
}
