import React, { useEffect, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { supabase } from "../supabase";
import { useNavigate, Link } from "react-router-dom";

const PLANS = [
  {
    key: "single",
    name: "Quick Pass",
    price: 50,
    duration: "15 Days",
    limitText: "1 Active Listing",
    badge: "One-Time Sale",
    features: [
      "Post 1 item immediately",
      "Active on feed for 15 days",
      "Direct WhatsApp & Call buttons",
    ],
  },
  {
    key: "starter",
    name: "Comrade Starter",
    price: 100,
    duration: "30 Days",
    limitText: "Up to 10 Listings",
    badge: "Most Popular",
    highlight: true,
    features: [
      "Post up to 10 items per month",
      "Instant publishing (no waiting)",
      "Verified Seller storefront link",
    ],
  },
  {
    key: "pro",
    name: "Campus Pro Store",
    price: 200,
    duration: "30 Days",
    limitText: "Unlimited Listings",
    badge: "Best for Shops",
    features: [
      "Unlimited active listings",
      "Priority placement in By Seller view",
      "Full store analytics & reviews",
    ],
  },
];

export default function Subscribe() {
  const { user, isAdmin, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [selectedPlan, setSelectedPlan] = useState("starter");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusType, setStatusType] = useState("info"); // "info" | "success" | "error"
  const [statusMsg, setStatusMsg] = useState("");
  const [checkoutId, setCheckoutId] = useState(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const apiUrl = (
    process.env.REACT_APP_API_URL || "https://api.sokohubonline.co.ke"
  ).replace(/\/$/, "");

  // Live elapsed timer while STK Push is active
  useEffect(() => {
    if (!loading) {
      setElapsedSeconds(0);
      return;
    }

    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [loading]);

  // Listen via Supabase Realtime + 3-second active status polling
  useEffect(() => {
    if (!checkoutId) return;
    let isHandled = false;

    const handlePaymentResult = async (updated) => {
      if (isHandled || !updated) return;

      if (updated.status === "completed") {
        isHandled = true;
        setLoading(false);
        setCheckoutId(null);
        setStatusType("success");
        const receiptText = updated.mpesaReceiptNumber
          ? ` (Receipt: ${updated.mpesaReceiptNumber})`
          : "";
        setStatusMsg(
          `✅ Payment confirmed${receiptText}! Redirecting to Post Item...`
        );
        if (refreshProfile) await refreshProfile();
        setTimeout(() => navigate("/post"), 1500);
      } else if (updated.status === "failed") {
        const desc = String(updated.resultDesc || "");
        // Never treat Safaricom's "still under processing" as a failure
        if (/still under processing/i.test(desc)) return;

        isHandled = true;
        setLoading(false);
        setCheckoutId(null);
        setStatusType("error");

        const isCancelled =
          String(updated.resultCode) === "1032" || /cancel/i.test(desc);

        setStatusMsg(
          isCancelled
            ? "❌ Payment cancelled on your phone. Click below to try again."
            : `❌ Payment failed: ${desc || "Request could not be completed. Try again."}`
        );
      }
    };

    // 1. Supabase Realtime listener
    const channel = supabase
      .channel(`payment-${checkoutId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "payments",
          filter: `checkoutRequestId=eq.${checkoutId}`,
        },
        (payload) => handlePaymentResult(payload.new)
      )
      .subscribe();

    // 2. Active polling fallback every 3 seconds
    const pollInterval = setInterval(async () => {
      if (isHandled) return;
      try {
        const res = await fetch(`${apiUrl}/api/payment/status/${checkoutId}`);
        if (res.ok) {
          const data = await res.json();
          await handlePaymentResult(data);
        }
      } catch (_err) {
        // Ignore transient network errors while polling
      }
    }, 3000);

    // 3. Safety timeout after 90 seconds if Safaricom never responds
    const timeoutId = setTimeout(() => {
      if (isHandled) return;
      isHandled = true;
      setLoading(false);
      setCheckoutId(null);
      setStatusType("error");
      setStatusMsg(
        "❌ Payment timed out (90s) without confirmation. If you entered your PIN, refresh the page or click Post Item."
      );
    }, 90000);

    return () => {
      isHandled = true;
      clearInterval(pollInterval);
      clearTimeout(timeoutId);
      supabase.removeChannel(channel);
    };
  }, [checkoutId, apiUrl, navigate, refreshProfile]);

  if (!user) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center p-6 text-center">
        <h2 className="text-2xl font-black text-gray-900 dark:text-white mb-2">
          Log in to Choose a Seller Plan
        </h2>
        <Link
          to="/login"
          className="mt-4 rounded-2xl bg-[#00a651] px-8 py-3.5 text-xs font-black uppercase text-white"
        >
          Go to Login
        </Link>
      </div>
    );
  }

  const handlePayMpesa = async (e) => {
    e.preventDefault();
    if (!phone.trim()) {
      setStatusType("error");
      setStatusMsg("❌ Please enter your Safaricom M-Pesa phone number.");
      return;
    }

    setLoading(true);
    setElapsedSeconds(0);
    setCheckoutId(null);
    setStatusType("info");
    setStatusMsg("Sending M-Pesa STK prompt to your phone...");

    try {
      const res = await fetch(`${apiUrl}/api/payment/initiate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: user.uid,
          userEmail: user.email,
          phone: phone.trim(),
          planKey: selectedPlan,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "STK Push request failed");

      setCheckoutId(data.checkoutRequestId);
      setStatusType("info");
      setStatusMsg(
        "📲 Check your phone and enter your M-Pesa PIN to complete payment..."
      );
    } catch (err) {
      setLoading(false);
      setStatusType("error");
      setStatusMsg("❌ " + (err.message || "Failed to send M-Pesa prompt."));
    }
  };

  const activePlanObj = PLANS.find((p) => p.key === selectedPlan);

  const bannerStyles = {
    info: "bg-green-50 dark:bg-green-900/30 border-green-200 text-gray-800 dark:text-gray-200",
    success:
      "bg-emerald-100 dark:bg-emerald-900/40 border-emerald-400 text-emerald-950 dark:text-emerald-100",
    error:
      "bg-red-50 dark:bg-red-900/30 border-red-300 text-red-800 dark:text-red-200",
  };

  return (
    <div className="min-h-screen bg-[#f9fffb] dark:bg-[#111827] pb-24">
      <div className="bg-[#00a651] text-white px-4 py-8 text-center">
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
          Choose Your Seller Plan
        </h1>
        <p className="text-xs sm:text-sm text-green-100 mt-1 max-w-lg mx-auto">
          Pay via M-Pesa STK Push and your items go live on SokoHub instantly—no waiting for approval.
        </p>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 -mt-5 space-y-8">
        {isAdmin && (
          <div className="rounded-2xl bg-amber-100 border border-amber-300 p-4 text-center text-xs font-bold text-amber-900">
            👑 You are logged in as Admin — you already have unlimited free posting!{" "}
            <Link to="/post" className="underline font-black">
              Go straight to Post Item →
            </Link>
          </div>
        )}

        {/* Pricing Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {PLANS.map((plan) => {
            const isSelected = selectedPlan === plan.key;
            return (
              <div
                key={plan.key}
                onClick={() => !loading && setSelectedPlan(plan.key)}
                className={`cursor-pointer rounded-[28px] p-6 transition-all border-2 flex flex-col justify-between ${
                  isSelected
                    ? "border-[#00a651] bg-white dark:bg-gray-800 shadow-xl scale-[1.02]"
                    : "border-gray-200 dark:border-gray-700 bg-white/90 dark:bg-gray-800/70 hover:border-[#00a651]/50"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span
                      className={`rounded-full px-3 py-1 text-[10px] font-black uppercase ${
                        plan.highlight
                          ? "bg-[#ffb800] text-black"
                          : "bg-green-100 text-[#00a651]"
                      }`}
                    >
                      {plan.badge}
                    </span>
                    <span className="text-xs font-bold text-gray-400">
                      {plan.duration}
                    </span>
                  </div>

                  <h3 className="text-lg font-black text-gray-900 dark:text-white">
                    {plan.name}
                  </h3>

                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl font-black text-[#00a651]">
                      KSh {plan.price}
                    </span>
                    <span className="text-xs font-bold text-gray-400">
                      / {plan.duration}
                    </span>
                  </div>

                  <p className="text-xs font-black text-gray-700 dark:text-gray-200 bg-gray-100 dark:bg-gray-700/60 px-3 py-1.5 rounded-xl inline-block">
                    📦 {plan.limitText}
                  </p>

                  <ul className="space-y-2 pt-2 text-xs text-gray-600 dark:text-gray-300">
                    {plan.features.map((f, i) => (
                      <li key={i} className="flex items-center gap-2">
                        <span className="text-[#00a651] font-black">✓</span>
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setSelectedPlan(plan.key)}
                  className={`mt-6 w-full rounded-2xl py-3 text-xs font-black uppercase tracking-wider transition ${
                    isSelected
                      ? "bg-[#00a651] text-white"
                      : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200"
                  }`}
                >
                  {isSelected ? "✓ Selected Plan" : "Select Plan"}
                </button>
              </div>
            );
          })}
        </div>

        {/* M-Pesa Payment Box */}
        <form
          onSubmit={handlePayMpesa}
          className="max-w-md mx-auto rounded-[28px] bg-white dark:bg-gray-800 p-6 sm:p-8 border border-gray-200 dark:border-gray-700 shadow-lg space-y-4"
        >
          <div className="text-center space-y-1">
            <span className="text-xs font-black uppercase tracking-wider text-[#00a651]">
              Lipa Na M-Pesa Express
            </span>
            <h4 className="text-base font-black text-gray-900 dark:text-white">
              Pay KSh {activePlanObj?.price} for {activePlanObj?.name}
            </h4>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
              Safaricom M-Pesa Number *
            </label>
            <input
              type="tel"
              placeholder="e.g. 0712345678"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              disabled={loading}
              required
              className="w-full rounded-2xl border-2 border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-4 py-3.5 text-sm font-bold outline-none focus:border-[#00a651] disabled:opacity-60"
            />
          </div>

          {statusMsg && (
            <div
              className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 ${bannerStyles[statusType]}`}
            >
              <span>{statusMsg}</span>
              {loading && (
                <span className="shrink-0 rounded-full bg-white/80 dark:bg-gray-900/80 px-2.5 py-0.5 text-[11px] font-black tabular-nums text-[#00a651]">
                  {elapsedSeconds}s
                </span>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-2xl bg-[#00a651] hover:bg-emerald-600 py-4 text-xs font-black uppercase tracking-widest text-white shadow-md transition disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                <span>
                  {checkoutId
                    ? `Waiting for M-Pesa PIN... (${elapsedSeconds}s)`
                    : `Sending Prompt... (${elapsedSeconds}s)`}
                </span>
              </>
            ) : (
              `Pay KSh ${activePlanObj?.price} via M-Pesa`
            )}
          </button>
        </form>
      </div>
    </div>
  );
}