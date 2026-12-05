import React, { useEffect, useState } from "react";
import { supabase } from "../supabase";
import { useNavigate, Link } from "react-router-dom";
import PasswordInput from "../components/PasswordInput";

export default function ResetPassword() {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const nav = useNavigate();

  useEffect(() => {
    // Check if Supabase already established a session from the recovery link
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || (event === "SIGNED_IN" && session)) {
        setReady(true);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (newPassword.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const { error: updateErr } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateErr) throw updateErr;

      setSuccess("✅ Password updated successfully! Redirecting to home...");
      setTimeout(() => nav("/"), 1500);
    } catch (err) {
      console.error("Update Password Error:", err);
      setError(err.message || "Failed to update password. Request a new link.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center bg-[#f9fffb] px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md rounded-[32px] border border-gray-100 bg-white p-8 sm:p-10 shadow-soft">
        <div className="text-center mb-8">
          <div className="inline-flex rounded-2xl bg-green-50 p-3 text-[#00a651] mb-3">
            <div className="rounded-xl bg-[#ffb800] px-2.5 py-1 text-xs font-black text-black">
              SH
            </div>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
            Set New Password 🔐
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-gray-500">
            Create a strong password for your SokoHub account
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-2xl bg-red-50 p-4 text-xs font-bold text-red-600 border border-red-100 flex items-center gap-2">
            <span>⚠️</span>
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="mb-5 rounded-2xl bg-green-50 p-4 text-xs font-bold text-[#00a651] border border-green-100 flex items-center gap-2">
            <span>✓</span>
            <span>{success}</span>
          </div>
        )}

        {!ready && !success ? (
          <div className="space-y-4 text-center">
            <p className="text-xs text-gray-600 leading-relaxed">
              Verifying your reset link... If this link has expired or already been used, request a new one from the login page.
            </p>
            <Link
              to="/login"
              className="inline-block rounded-2xl bg-[#00a651] px-6 py-3 text-xs font-black uppercase tracking-wider text-white"
            >
              Back to Login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleUpdatePassword} className="space-y-4">
            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-gray-700 mb-1.5">
                New Password
              </label>
              <PasswordInput
                placeholder="At least 6 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={6}
                className="w-full rounded-2xl border border-gray-200 px-4 py-3.5 pr-12 text-sm outline-none transition focus:border-[#00a651] focus:ring-2 focus:ring-[#00a651]/20"
              />
            </div>

            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-gray-700 mb-1.5">
                Confirm New Password
              </label>
              <PasswordInput
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={6}
                className="w-full rounded-2xl border border-gray-200 px-4 py-3.5 pr-12 text-sm outline-none transition focus:border-[#00a651] focus:ring-2 focus:ring-[#00a651]/20"
              />
            </div>

            <button
              type="submit"
              disabled={loading || Boolean(success)}
              className="w-full rounded-2xl bg-[#00a651] hover:bg-emerald-600 py-4 text-xs sm:text-sm font-black uppercase tracking-widest text-white shadow-md transition-all disabled:opacity-60"
            >
              {loading ? "Saving Password..." : "Update Password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}