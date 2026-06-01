interface Message {
  role: "user" | "assistant";
  content: string;
  timestamp: number;
}
const TTL_MS = 30 * 60 * 1000;
const MAX_HISTORY = 20;
const store = new Map<string, Message[]>();
export function getHistory(userId: string): Array<{ role: "user" | "assistant"; content: string }> {
  const now = Date.now();
  const history = (store.get(userId) ?? []).filter((m) => now - m.timestamp < TTL_MS);
  store.set(userId, history);
  return history.map(({ role, content }) => ({ role, content }));
}
export function addMessage(userId: string, role: "user" | "assistant", content: string): void {
  const history = store.get(userId) ?? [];
  history.push({ role, content, timestamp: Date.now() });
  if (history.length > MAX_HISTORY) history.splice(0, history.length - MAX_HISTORY);
  store.set(userId, history);
}
export function clearHistory(userId: string): void {
  store.delete(userId);
}
