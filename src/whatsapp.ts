import { Router, type Request, type Response } from "express";
import axios from "axios";
import { runAgent, transcribeAudio } from "./agent.js";
import { getHistory, addMessage, clearHistory } from "./conversation-store.js";
const PHONE_ID = process.env.WHATSAPP_PHONE_NUMBER_ID!;
const TOKEN    = process.env.WHATSAPP_ACCESS_TOKEN!;
const API_URL  = "https://graph.facebook.com/v21.0";
async function sendText(to: string, text: string) {
  await axios.post(
    `${API_URL}/${PHONE_ID}/messages`,
    { messaging_product: "whatsapp", recipient_type: "individual", to, type: "text", text: { body: text } },
    { headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" } }
  );
}
function markRead(messageId: string) {
  axios
    .post(
      `${API_URL}/${PHONE_ID}/messages`,
      { messaging_product: "whatsapp", status: "read", message_id: messageId },
      { headers: { Authorization: `Bearer ${TOKEN}` } }
    )
    .catch(() => {});
}
async function downloadAudio(mediaId: string): Promise<{ buffer: Buffer; mimeType: string }> {
  const { data: meta } = await axios.get<{ url: string }>(
    `${API_URL}/${mediaId}`,
    { headers: { Authorization: `Bearer ${TOKEN}` } }
  );
  const res = await axios.get<ArrayBuffer>(meta.url, {
    headers: { Authorization: `Bearer ${TOKEN}` },
    responseType: "arraybuffer",
  });
  return {
    buffer: Buffer.from(res.data),
    mimeType: (res.headers["content-type"] as string) ?? "audio/ogg",
  };
}
interface WAMessage {
  from: string;
  id: string;
  type: string;
  text?: { body: string };
  audio?: { id: string; mime_type: string };
  voice?: { id: string; mime_type: string };
}
interface WABody {
  object: string;
  entry: Array<{
    changes: Array<{ field: string; value: { messages?: WAMessage[] } }>;
  }>;
}
export const webhookRouter = Router();
webhookRouter.get("/", (req: Request, res: Response) => {
  const mode      = req.query["hub.mode"];
  const token     = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];
  if (mode === "subscribe" && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    console.log("Webhook verified ✅");
    res.status(200).send(challenge);
  } else {
    res.sendStatus(403);
  }
});
webhookRouter.post("/", async (req: Request, res: Response) => {
  const body = req.body as WABody;
  if (body.object !== "whatsapp_business_account") { res.sendStatus(404); return; }
  res.sendStatus(200);
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field !== "messages") continue;
      for (const msg of change.value.messages ?? []) {
        const from    = msg.from;
        const isText  = msg.type === "text" && !!msg.text?.body;
        const isAudio = msg.type === "audio" || msg.type === "voice";
        if (!isText && !isAudio) continue;
        markRead(msg.id);
        try {
          let userText: string;
          if (isAudio) {
            const mediaInfo = msg.audio ?? msg.voice!;
            const { buffer, mimeType } = await downloadAudio(mediaInfo.id);
            userText = await transcribeAudio(buffer, mimeType);
            console.log(`[${from}] 🎙️ Audio → "${userText}"`);
          } else {
            userText = msg.text!.body;
            console.log(`[${from}] 💬 "${userText}"`);
          }
          const history = getHistory(from);
          addMessage(from, "user", userText);
          const reply = await runAgent(userText, history);
          addMessage(from, "assistant", reply);
          await sendText(from, reply);
          console.log(`[${from}] ✅ Replied`);
        } catch (err) {
          console.error(`[${from}] ❌ Error:`, err);
        }
      }
    }
  }
});
webhookRouter.delete("/conversation/:userId", (req: Request, res: Response) => {
  clearHistory(String(req.params.userId));
  res.json({ success: true });
});
