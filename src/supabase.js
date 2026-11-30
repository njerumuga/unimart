import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.REACT_APP_SUPABASE_URL;
const supabaseAnonKey = process.env.REACT_APP_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error("❌ Missing Supabase environment variables! Check your .env file.");
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,       // Replaces Firebase's browserLocalPersistence
    autoRefreshToken: true,     // Automatically refreshes expired login tokens
    detectSessionInUrl: true,   // Automatically handles Google OAuth redirect callbacks
  },
});

console.log("✅ Supabase connected successfully");