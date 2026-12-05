import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(
  supabaseUrl,
  supabaseKey
);

export async function getGuestUser() {
  const { data: { session }, error } =
    await supabase.auth.getSession();

  if (error) throw error;

  if (session) return session.user;

  const { data, error: signInError } =
    await supabase.auth.signInAnonymously();

  if (signInError) throw signInError;

  return data.user;
}