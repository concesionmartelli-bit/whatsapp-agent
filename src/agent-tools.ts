import OpenAI from "openai";

export interface ToolResult {
  success: boolean;
  output: string;
}

export const tools: OpenAI.Chat.ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "get_current_datetime",
      description: "Obtiene la fecha y hora actual. Úsalo cuando el usuario pregunte qué hora es, qué día es hoy, etc.",
      parameters: {
        type: "object",
        properties: {
          timezone: {
            type: "string",
            description: "Zona horaria IANA, ej: 'America/Mexico_City', 'America/Bogota'.",
          },
        },
        required: [],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "calculate",
      description: "Evalúa una expresión matemática para cálculos numéricos y porcentajes.",
      parameters: {
        type: "object",
        properties: {
          expression: {
            type: "string",
            description: "Expresión matemática, ej: '250 * 1.16', '(100 + 50) / 3'",
          },
        },
        required: ["expression"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "check_business_hours",
      description: "Verifica si el negocio está abierto ahora mismo.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "lookup_faq",
      description: "Busca en la base de conocimiento del negocio.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Pregunta o tema a buscar." },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "escalate_to_human",
      description: "Escala a un agente humano cuando el usuario lo solicita o el caso es complejo.",
      parameters: {
        type: "object",
        properties: {
          reason: { type: "string", description: "Motivo de la escalación." },
        },
        required: ["reason"],
      },
    },
  },
];

const BUSINESS_HOURS: Record<number, { open: number; close: number } | null> = {
  0: null,
  1: { open: 9, close: 18 },
  2: { open: 9, close: 18 },
  3: { open: 9, close: 18 },
  4: { open: 9, close: 18 },
  5: { open: 9, close: 18 },
  6: { open: 10, close: 14 },
};

const DAY_NAMES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

const FAQ = [
  {
    keywords: ["precio", "costo", "cuánto", "tarifa", "valor"],
    answer: "Nuestros precios varían según el servicio. Contáctanos para un presupuesto personalizado.",
  },
  {
    keywords: ["envío", "entrega", "shipping", "llega", "demora"],
    answer: "Los envíos tardan 3-7 días hábiles. Gratis en pedidos mayores a $500.",
  },
  {
    keywords: ["devolución", "reembolso", "cambio", "garantía"],
    answer: "Aceptamos devoluciones dentro de los 30 días con el producto en estado original.",
  },
  {
    keywords: ["pago", "forma", "transferencia", "tarjeta", "efectivo"],
    answer: "Aceptamos tarjetas de crédito/débito, transferencia bancaria y efectivo en tienda.",
  },
  {
    keywords: ["contacto", "teléfono", "email", "correo", "dirección"],
    answer: "Escríbenos por WhatsApp, a contacto@empresa.com o visítanos en Av. Principal 123.",
  },
];

export async function executeTool(name: string, args: Record<string, unknown>): Promise<ToolResult> {
  try {
    switch (name) {
      case "get_current_datetime": {
        const tz = (args.timezone as string) || "UTC";
        const formatted = new Intl.DateTimeFormat("es-MX", {
          timeZone: tz,
          weekday: "long", year: "numeric", month: "long",
          day: "numeric", hour: "2-digit", minute: "2-digit", hour12: true,
        }).format(new Date());
        return { success: true, output: formatted };
      }
      case "calculate": {
        const expr = (args.expression as string).replace(/[^0-9+\-*/().,\s]/g, "");
        const result = Function(`"use strict"; return (${expr})`)() as unknown;
        if (typeof result !== "number" || !isFinite(result))
          return { success: false, output: "No se pudo calcular la expresión." };
        return { success: true, output: `Resultado: ${result}` };
      }
      case "check_business_hours": {
        const now = new Date();
        const day = now.getDay();
        const hour = now.getHours();
        const hours = BUSINESS_HOURS[day];
        const dayName = DAY_NAMES[day];
        if (!hours)
          return { success: true, output: `Hoy es ${dayName}, estamos cerrados.` };
        const isOpen = hour >= hours.open && hour < hours.close;
        return {
          success: true,
          output: isOpen
            ? `✅ ABIERTOS. Hoy (${dayName}): ${hours.open}:00–${hours.close}:00.`
            : `❌ CERRADOS. Hoy (${dayName}): ${hours.open}:00–${hours.close}:00.`,
        };
      }
      case "lookup_faq": {
        const query = ((args.query as string) || "").toLowerCase();
        const match = FAQ.find((f) => f.keywords.some((kw) => query.includes(kw)));
        return match
          ? { success: true, output: match.answer }
          : { success: false, output: "No encontré información sobre eso en nuestra base de conocimiento." };
      }
      case "escalate_to_human": {
        const reason = (args.reason as string) || "sin motivo especificado";
        return {
          success: true,
          output: `Escalación registrada (${reason}). Un agente humano te contactará pronto.`,
        };
      }
      default:
        return { success: false, output: `Herramienta desconocida: ${name}` };
    }
  } catch (err) {
    return { success: false, output: `Error: ${String(err)}` };
  }
}
