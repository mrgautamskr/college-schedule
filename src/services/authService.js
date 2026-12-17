
import { supabase } from "./supabase";

export async function signInUser(email, password) {
  return await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
}

export async function signUpUser(email, password) {
  return await supabase.auth.signUp({
    email: email.trim(),
    password,
  });
}

export async function signOutUser() {
  return await supabase.auth.signOut();
}

export async function getCurrentSession() {
  return await supabase.auth.getSession();
}
