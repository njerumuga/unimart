import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import axios from "axios";
import { createClient } from "@supabase/supabase-js";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const supabase = createClient(
  (process.env.SUPABASE_URL || "").trim(),
  (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim()
);

const DARAJA_BASE =
  (process.env.DARAJA_ENV || "").trim() === "production"
    ? "https://api.safaricom.co.ke"
    : "https://sandbox.safaricom.co.ke";

const PLANS = {
  single: { name: "Quick Pass (1 Item)", amount: 50, days: 15, maxListings: 1 },
  starter: { name: "Comrade Starter (10 Items)", amount: 100, days: 30, maxListings: 10 },
  pro: { name: "Campus Pro (Unlimited)", amount: 200, days: 30, maxListings: 999 },
};

function formatKenyanPhone(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.startsWith("0")) return "254" + digits.slice(1);
  if (digits.startsWith("7") || digits.startsWith("1")) return "254" + digits;
  return digits;
}

function getTimestamp() {
  // Always generate timestamp in East Africa Time (EAT / UTC+3) for Safaricom
  const now = new Date(
    new Date().toLocaleString("en-US", { timeZone: "Africa/Nairobi" })
  );
  const pad = (n) => String(n).padStart(2, "0");
  return (
    now.getFullYear() +
    pad(now.getMonth() + 1) +
    pad(now.getDate()) +
    pad(now.getHours()) +
    pad(now.getMinutes()) +
    pad(now.getSeconds())
  );
}

async function getDarajaToken() {
  const key = (process.env.DARAJA_CONSUMER_KEY || "").trim();
  const secret = (process.env.DARAJA_CONSUMER_SECRET || "").trim();
  const auth = Buffer.from(`${key}:${secret}`).toString("base64");

  const res = await axios.get(
    `${DARAJA_BASE}/oauth/v1/generate?grant_type=client_credentials`,
    { headers: { Authorization: `Basic ${auth}` } }
  );
  return res.data.access_token;
}

async function activateUserSubscription(checkoutRequestId, receipt, resultDesc) {
  const { data: payment } = await supabase
    .from("payments")
    .select("*")
    .eq("checkoutRequestId", checkoutRequestId)
    .single();

  if (!payment) return null;

  // If already completed, ensure receipt is saved if it arrived later via webhook
  if (payment.status === "completed") {
    if (receipt && !payment.mpesaReceiptNumber) {
      await supabase
        .from("payments")
        .update({ mpesaReceiptNumber: String(receipt) })
        .eq("checkoutRequestId", checkoutRequestId);
    }
    return {
      ...payment,
      mpesaReceiptNumber: String(receipt || payment.mpesaReceiptNumber || ""),
    };
  }

  const plan = PLANS[payment.plan] || PLANS.starter;

  await supabase
    .from("payments")
    .update({
      status: "completed",
      mpesaReceiptNumber: String(receipt || ""),
      resultDesc: resultDesc || "The service request is processed successfully.",
    })
    .eq("checkoutRequestId", checkoutRequestId);

  // Fetch existing user plan so repeat/renewal payments ADD slots & extend expiry
  let { data: existingUser } = await supabase
    .from("users")
    .select("id, plan, maxListings, planExpiresAt")
    .eq("id", payment.userId)
    .single();

  if (!existingUser && payment.userEmail) {
    const { data: byEmail } = await supabase
      .from("users")
      .select("id, plan, maxListings, planExpiresAt")
      .eq("email", payment.userEmail)
      .single();
    existingUser = byEmail;
  }

  const now = new Date();
  const hasActivePlan =
    existingUser?.planExpiresAt && new Date(existingUser.planExpiresAt) > now;

  const baseExpiry = hasActivePlan ? new Date(existingUser.planExpiresAt) : now;
  const newExpiry = new Date(baseExpiry);
  newExpiry.setDate(newExpiry.getDate() + plan.days);

  const currentMax = hasActivePlan ? Number(existingUser.maxListings || 0) : 0;
  const newMaxListings =
    plan.maxListings >= 999 ? 999 : currentMax + plan.maxListings;

  const userUpdatePayload = {
    plan: payment.plan,
    maxListings: newMaxListings,
    planExpiresAt: newExpiry.toISOString(),
  };

  if (existingUser?.id) {
    await supabase
      .from("users")
      .update(userUpdatePayload)
      .eq("id", existingUser.id);
  }

  return {
    ...payment,
    status: "completed",
    mpesaReceiptNumber: String(receipt || ""),
  };
}

// Health check
app.get("/", (_req, res) => {
  res.json({ status: "ok", env: process.env.DARAJA_ENV || "sandbox" });
});

// 1. Initiate M-Pesa STK Push
app.post(["/api/mpesa/stkpush", "/api/payment/initiate"], async (req, res) => {
  try {
    const { userId, userEmail, phone, planKey } = req.body;
    const plan = PLANS[planKey];

    if (!userId || !phone || !plan) {
      return res.status(400).json({ error: "Missing userId, phone, or valid planKey." });
    }

    const formattedPhone = formatKenyanPhone(phone);
    if (!/^254[17]\d{8}$/.test(formattedPhone)) {
      return res.status(400).json({ error: "Enter a valid Safaricom phone number (e.g. 0712345678)." });
    }

    const token = await getDarajaToken();
    const timestamp = getTimestamp();
    const shortcode = (process.env.DARAJA_SHORTCODE || "").trim();
    const tillNumber = (process.env.DARAJA_TILL_NUMBER || shortcode).trim();
    const passkey = (process.env.DARAJA_PASSKEY || "").trim();
    const callbackUrl = (process.env.DARAJA_CALLBACK_URL || "").trim();

    const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString("base64");

    const stkPayload = {
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: (process.env.DARAJA_TRANSACTION_TYPE || "CustomerBuyGoodsOnline").trim(),
      Amount: plan.amount,
      PartyA: formattedPhone,
      PartyB: tillNumber,
      PhoneNumber: formattedPhone,
      CallBackURL: callbackUrl,
      AccountReference: "SokoHub",
      TransactionDesc: plan.name,
    };

    const stkRes = await axios.post(
      `${DARAJA_BASE}/mpesa/stkpush/v1/processrequest`,
      stkPayload,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    const { MerchantRequestID, CheckoutRequestID, ResponseDescription } = stkRes.data;

    await supabase.from("payments").insert([
      {
        userId,
        userEmail: userEmail || "",
        phone: formattedPhone,
        plan: planKey,
        amount: plan.amount,
        merchantRequestId: MerchantRequestID,
        checkoutRequestId: CheckoutRequestID,
        status: "pending",
        resultDesc: ResponseDescription,
      },
    ]);

    return res.json({
      success: true,
      checkoutRequestId: CheckoutRequestID,
      message: "STK Push sent! Enter your M-Pesa PIN on your phone.",
    });
  } catch (err) {
    console.error("STK Push Error:", JSON.stringify(err.response?.data || err.message));
    return res.status(500).json({
      error: err.response?.data?.errorMessage || "Failed to initiate M-Pesa payment.",
    });
  }
});

// 2. Safaricom Daraja Callback Webhook (Neutral + Legacy Routes)
app.post(["/api/payment/webhook", "/api/mpesa/callback"], async (req, res) => {
  try {
    console.log("Incoming Daraja Webhook:", JSON.stringify(req.body));
    const callback = req.body?.Body?.stkCallback;
    if (!callback) return res.status(200).json({ ResultCode: 0, ResultDesc: "Accepted" });

    const { CheckoutRequestID, ResultCode, ResultDesc, CallbackMetadata } = callback;

    if (Number(ResultCode) !== 0) {
      await supabase
        .from("payments")
        .update({ status: "failed", resultDesc: ResultDesc })
        .eq("checkoutRequestId", CheckoutRequestID);
      return res.status(200).json({ ResultCode: 0, ResultDesc: "Recorded failure" });
    }

    const items = CallbackMetadata?.Item || [];
    const receipt = items.find((i) => i.Name === "MpesaReceiptNumber")?.Value || "";

    await activateUserSubscription(CheckoutRequestID, receipt, ResultDesc);

    return res.status(200).json({ ResultCode: 0, ResultDesc: "Success" });
  } catch (err) {
    console.error("Daraja Callback Error:", err);
    return res.status(200).json({ ResultCode: 0, ResultDesc: "Handled" });
  }
});

// 3. Active STK Push Status Query (Fallback if callback is delayed)
app.get(["/api/payment/status/:checkoutRequestId", "/api/mpesa/status/:checkoutRequestId"], async (req, res) => {
  try {
    const { checkoutRequestId } = req.params;

    const { data: existing } = await supabase
      .from("payments")
      .select("*")
      .eq("checkoutRequestId", checkoutRequestId)
      .single();

    if (!existing) {
      return res.status(404).json({ error: "Transaction not found" });
    }

    if (existing.status === "completed" || existing.status === "failed") {
      return res.json({
        status: existing.status,
        resultDesc: existing.resultDesc,
        mpesaReceiptNumber: existing.mpesaReceiptNumber || "",
      });
    }

    const token = await getDarajaToken();
    const timestamp = getTimestamp();
    const shortcode = (process.env.DARAJA_SHORTCODE || "").trim();
    const passkey = (process.env.DARAJA_PASSKEY || "").trim();
    const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString("base64");

    const queryRes = await axios.post(
      `${DARAJA_BASE}/mpesa/stkpushquery/v1/query`,
      {
        BusinessShortCode: shortcode,
        Password: password,
        Timestamp: timestamp,
        CheckoutRequestID: checkoutRequestId,
      },
      { headers: { Authorization: `Bearer ${token}` } }
    );

    const { ResultCode, ResultDesc } = queryRes.data;
    const codeStr = String(ResultCode ?? "");

    // 4999 = "The transaction is still under processing" while user enters PIN
    if (
      codeStr === "4999" ||
      /still under processing/i.test(String(ResultDesc || ""))
    ) {
      return res.json({
        status: "pending",
        resultDesc: "Waiting for customer M-Pesa PIN",
      });
    }

    if (codeStr === "0") {
      const updated = await activateUserSubscription(checkoutRequestId, "", ResultDesc);
      return res.json({
        status: "completed",
        resultDesc: ResultDesc,
        mpesaReceiptNumber: updated?.mpesaReceiptNumber || "",
      });
    }

    if (codeStr !== "") {
      await supabase
        .from("payments")
        .update({ status: "failed", resultDesc: ResultDesc })
        .eq("checkoutRequestId", checkoutRequestId);
      return res.json({
        status: "failed",
        resultCode: ResultCode,
        resultDesc: ResultDesc,
      });
    }

    return res.json({ status: "pending", resultDesc: "Waiting for PIN" });
  } catch (err) {
    // Daraja returns 500.001.1001 while user hasn't entered PIN yet
    return res.json({ status: "pending", resultDesc: "Waiting for customer input" });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`SokoHub Daraja server running on port ${PORT}`));