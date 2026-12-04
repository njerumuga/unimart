import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { supabase } from "../supabase";

// Strictly recognized Administrator Email
export const ADMIN_EMAILS = [
  "knjeru13@gmail.com",
];

const AuthContext = createContext();
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);

  const checkEmailIsAdmin = useCallback((email) => {
    if (!email) return false;
    return ADMIN_EMAILS.some(
      (adm) => adm.toLowerCase() === email.trim().toLowerCase()
    );
  }, []);

  // Ensure user row exists in public.users and enforce strict admin rules
  const syncUserProfile = useCallback(
    async (authUser, fallbackName = "") => {
      if (!authUser) return {};

      try {
        const { data: existing } = await supabase
          .from("users")
          .select("*")
          .eq("id", authUser.id)
          .maybeSingle();

        const emailIsAdmin = checkEmailIsAdmin(authUser.email);

        if (existing) {
          // Ensure knjeru13@gmail.com always has isAdmin = true
          if (emailIsAdmin && !existing.isAdmin) {
            await supabase
              .from("users")
              .update({ isAdmin: true })
              .eq("id", authUser.id);
            return { ...existing, isAdmin: true };
          }

          // Strip admin status from any non-admin email
          if (!emailIsAdmin && existing.isAdmin) {
            await supabase
              .from("users")
              .update({ isAdmin: false })
              .eq("id", authUser.id);
            return { ...existing, isAdmin: false };
          }

          return existing;
        }

        const displayName =
          fallbackName ||
          authUser.user_metadata?.full_name ||
          authUser.user_metadata?.name ||
          authUser.email?.split("@")[0] ||
          "Comrade";

        const newProfile = {
          id: authUser.id,
          email: authUser.email,
          displayName,
          isAdmin: emailIsAdmin,
          plan: "free",
          maxListings: 0,
          isSuspended: false,
        };

        const { data: inserted, error } = await supabase
          .from("users")
          .insert([newProfile])
          .select()
          .single();

        if (error) {
          console.warn("Could not insert user profile:", error.message);
          return newProfile;
        }

        return inserted;
      } catch (err) {
        console.warn("Profile sync error:", err);
        return {};
      }
    },
    [checkEmailIsAdmin]
  );

  // Refresh current user's profile & subscription status from Supabase
  const refreshProfile = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const u = session?.user;
    if (!u) return null;

    const userData = await syncUserProfile(u);
    const userIsAdmin = checkEmailIsAdmin(u.email);

    const nameToDisplay =
      userData?.displayName ||
      u.user_metadata?.full_name ||
      u.user_metadata?.name ||
      u.email?.split("@")[0] ||
      "Comrade";

    const mergedUser = {
      uid: u.id,
      id: u.id,
      email: u.email,
      ...userData,
      displayName: nameToDisplay,
      businessName: u.user_metadata?.business_name || userData?.businessName || "",
      isAdmin: userIsAdmin,
    };

    setUser(mergedUser);
    setIsAdmin(userIsAdmin);
    return mergedUser;
  }, [syncUserProfile, checkEmailIsAdmin]);

  // Signup (Email + Password)
  const signup = async (email, password, displayName = "") => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: displayName, business_name: displayName },
      },
    });

    if (error) throw error;

    if (data?.user) {
      await syncUserProfile(data.user, displayName);
    }

    return data;
  };

  // Login (Email + Password)
  const login = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
    return data;
  };

  // Continue with Google
  const googleSignIn = async () => {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin,
        queryParams: {
          prompt: "select_account",
        },
      },
    });

    if (error) throw error;
    return data;
  };

  // Logout
  const logout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  };

  // Monitor Auth State & Session
  useEffect(() => {
    let isSubscribed = true;

    const handleSession = async (session) => {
      if (!isSubscribed) return;

      const u = session?.user;
      if (u) {
        const userData = await syncUserProfile(u);
        const userIsAdmin = checkEmailIsAdmin(u.email);

        const nameToDisplay =
          userData?.displayName ||
          u.user_metadata?.full_name ||
          u.user_metadata?.name ||
          u.email?.split("@")[0] ||
          "Comrade";

        if (isSubscribed) {
          setUser({
            uid: u.id,
            id: u.id,
            email: u.email,
            ...userData,
            displayName: nameToDisplay,
            businessName: u.user_metadata?.business_name || userData?.businessName || "",
            isAdmin: userIsAdmin,
          });
          setIsAdmin(userIsAdmin);
        }
      } else if (isSubscribed) {
        setUser(null);
        setIsAdmin(false);
      }

      if (isSubscribed) {
        setLoading(false);
      }
    };

    supabase.auth.getSession().then(({ data: { session } }) => {
      handleSession(session);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      handleSession(session);
    });

    return () => {
      isSubscribed = false;
      subscription.unsubscribe();
    };
  }, [syncUserProfile, checkEmailIsAdmin]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAdmin,
        signup,
        login,
        googleSignIn,
        logout,
        refreshProfile,
      }}
    >
      {!loading && children}
    </AuthContext.Provider>
  );
}