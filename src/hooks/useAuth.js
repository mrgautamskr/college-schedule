
import { useEffect, useState } from "react";
import { supabase } from "../services/supabase";
import {
  getCurrentSession,
  signInUser,
  signUpUser,
  signOutUser,
} from "../services/authService";

export function useAuth() {
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      if (mounted) {
        setSession(currentSession);
        setAuthLoading(false);
      }
    });

    async function initializeAuth() {
      const { data, error } = await getCurrentSession();

      if (!mounted) return;

      if (error) {
        console.error("Session loading error:", error);
      }

      setSession(data?.session ?? null);
      setAuthLoading(false);
    }

    initializeAuth();

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  return {
    session,
    user: session?.user ?? null,
    userId: session?.user?.id ?? null,
    authLoading,
    signIn: signInUser,
    signUp: signUpUser,
    signOut: signOutUser,
  };
}
