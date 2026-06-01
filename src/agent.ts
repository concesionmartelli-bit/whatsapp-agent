import OpenAI, { toFile } from "openai";
import { tools, executeTool } from "./agent-tools.js";
if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is not set");
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const SYSTEM_PROMPT = `Eres un agente inteligente de WhatsApp Business. Ayuda a los clientes de forma amable, rápida y precisa.
Reglas:
- Responde siempre en el mismo idioma que el usuario.
- Sé conciso — estás en WhatsApp, no en un email.
- Usa tus herramientas para dar respuestas precisas (fechas, cálculos, horarios, FAQ).
- Nunca inventes precios, políticas o datos del negocio. Usa lookup_faq o escala.
- Escala a un humano si el usuario lo pide explícitamente o está muy frustrado.`;
export type ConversationMessage = { role: "user" | "assistant"; content: string };
export async function runAgent(
  userMessage: string,
  history: ConversationMessage[] = []
): Promise<string> {
  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: "system", content: SYSTEM_PROMPT },
    ...history,
    { role: "user", content: userMessage },
  ];
  for (let i = 0; i < 8; i++) {
    const response = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages,
      tools,
      tool_choice: "auto",
      max_tokens: 1024,
      temperature: 0.4,
    });
    const choice = response.choices[0];
    if (!choice) return "Lo siento, ocurrió un error. Por favor intenta de nuevo.";
    const { message } = choice;
    messages.push(message);
    if (choice.finish_reason === "stop" || choice.finish_reason === "length")
      return message.content ?? "No pude generar una respuesta.";
    if (choice.finish_reason === "tool_calls" && message.tool_calls?.length) {
      for (const toolCall of message.tool_calls) {
        if (toolCall.type !== "function") continue;
        let args: Record<string, unknown> = {};
        try {
          args = JSON.parse(toolCall.function.arguments) as Record<string, unknown>;
        } catch { /**/ }
        const result = await executeTool(toolCall.function.name, args);
        messages.push({ role: "tool", tool_call_id: toolCall.id, content: result.output });
      }
      continue;
    }
    if (message.content) return message.content;
  }
  return "Tardé demasiado procesando tu mensaje. Escribe 'agente humano' para hablar con una persona.";
}
export async function transcribeAudio(buffer: Buffer, mimeType: string): Promise<string> {
  const ext = mimeType.includes("ogg") ? "ogg" : mimeType.includes("mp4") ? "mp4" : "mp3";
  const file = await toFile(buffer, `audio.${ext}`, { type: mimeType });
  const result = await openai.audio.transcriptions.create({
    file,
    model: "whisper-1",
    response_format: "text",
  });
  return typeof result === "string" ? result : (result as { text: string }).text;
}
