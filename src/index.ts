import express from "express";
import { webhookRouter } from "./whatsapp.js";
const app = express();
const PORT = process.env.PORT ?? 3000;
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use("/webhook", webhookRouter);
app.get("/status", (_req, res) => {
  res.json({
    status: "ok",
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID ? "configured" : "missing",
    accessToken:   process.env.WHATSAPP_ACCESS_TOKEN   ? "configured" : "missing",
    verifyToken:   process.env.WHATSAPP_VERIFY_TOKEN   ? "configured" : "missing",
    openaiKey:     process.env.OPENAI_API_KEY          ? "configured" : "missing",
  });
});
app.listen(PORT, () => {
  console.log(`WhatsApp Agent running on port ${PORT}`);
});
