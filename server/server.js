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
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

const DARAJA_BASE =
  process.env.DARAJA_ENV === "production"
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
  const now = new Date();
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
  const auth = Buffer.from(
    `${process.env.DARAJA_CONSUMER_KEY}:${process.env.DARAJA_CONSUMER_SECRET}`
  ).toString("base64");

  const res = await axios.get(
    `${DARAJA_BASE}/oauth/v1/generate?grant_type=client_credentials`,
    { headers: { Authorization: `Basic ${auth}` } }
  );
  return res.data.access_token;
}

// 1. Initiate M-Pesa STK Push
app.post("/api/mpesa/stkpush", async (req, res) => {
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
    const shortcode = process.env.DARAJA_SHORTCODE;
    const tillNumber = process.env.DARAJA_TILL_NUMBER || shortcode;
    const password = Buffer.from(
      `${shortcode}${process.env.DARAJA_PASSKEY}${timestamp}`
    ).toString("base64");

    const stkPayload = {
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: process.env.DARAJA_TRANSACTION_TYPE || "CustomerBuyGoodsOnline",
      Amount: plan.amount,
      PartyA: formattedPhone,
      PartyB: tillNumber,
      PhoneNumber: formattedPhone,
      CallBackURL: process.env.DARAJA_CALLBACK_URL,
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
    console.error("STK Push Error:", err.response?.data || err.message);
    return res.status(500).json({
      error: err.response?.data?.errorMessage || "Failed to initiate M-Pesa payment.",
    });
  }
});

// 2. Safaricom Daraja Callback Webhook (Auto-activates seller plan)
app.post("/api/mpesa/callback", async (req, res) => {
  try {
    const callback = req.body?.Body?.stkCallback;
    if (!callback) return res.status(200).json({ ResultCode: 0, ResultDesc: "Accepted" });

    const { CheckoutRequestID, ResultCode, ResultDesc, CallbackMetadata } = callback;

    const { data: payment } = await supabase
      .from("payments")
      .select("*")
      .eq("checkoutRequestId", CheckoutRequestID)
      .single();

    if (!payment) {
      return res.status(200).json({ ResultCode: 0, ResultDesc: "Payment record not found" });
    }

    if (ResultCode !== 0) {
      await supabase
        .from("payments")
        .update({ status: "failed", resultDesc: ResultDesc })
        .eq("checkoutRequestId", CheckoutRequestID);
      return res.status(200).json({ ResultCode: 0, ResultDesc: "Recorded failure" });
    }

    const items = CallbackMetadata?.Item || [];
    const receipt = items.find((i) => i.Name === "MpesaReceiptNumber")?.Value || "";
    const plan = PLANS[payment.plan] || PLANS.starter;

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + plan.days);

    // Mark payment completed
    await supabase
      .from("payments")
      .update({
        status: "completed",
        mpesaReceiptNumber: String(receipt),
        resultDesc: ResultDesc,
      })
      .eq("checkoutRequestId", CheckoutRequestID);

    // Upgrade user's subscription in Supabase (matched by id)
    await supabase
      .from("users")
      .update({
        plan: payment.plan,
        maxListings: plan.maxListings,
        planExpiresAt: expiresAt.toISOString(),
      })
      .eq("id", payment.userId);

    return res.status(200).json({ ResultCode: 0, ResultDesc: "Success" });
  } catch (err) {
    console.error("Daraja Callback Error:", err);
    return res.status(200).json({ ResultCode: 0, ResultDesc: "Handled" });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`SokoHub Daraja server running on port ${PORT}`));