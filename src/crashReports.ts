/**
 * Crash reports: when the app breaks for someone, the API hears about it (POST /v1/client-errors) and it reaches the
 * same alert email as server errors. Only the error's message, a few stack lines and the app version are sent; the
 * API scrubs them again. Each kind once per app start, at most 10.
 */
import { Platform } from "react-native";
import appJson from "../app.json";
import { baseUrl } from "./api";

const sent = new Set<string>();
const version = `${appJson.expo.version} ${Platform.OS}`;

export function reportCrash(error: unknown, where?: string) {
  if (__DEV__ || !baseUrl) return;
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error ?? "Unknown error");
  if (!message.trim() || sent.has(message) || sent.size >= 10) return;
  sent.add(message);
  const stack = error instanceof Error ? error.stack?.split("\n").slice(0, 8).join("\n") : undefined;
  void fetch(`${baseUrl}/v1/client-errors`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ source: "mobile", message: message.slice(0, 1000), stack: stack?.slice(0, 4000), page: where, version }),
  }).catch(() => undefined);
}

/** Every uncaught error, then whatever React Native would have done with it anyway. */
export function watchForCrashes() {
  const utils = (globalThis as { ErrorUtils?: { getGlobalHandler(): (error: Error, isFatal?: boolean) => void; setGlobalHandler(handler: (error: Error, isFatal?: boolean) => void): void } }).ErrorUtils;
  if (!utils) return;
  const previous = utils.getGlobalHandler();
  utils.setGlobalHandler((error, isFatal) => { reportCrash(error, isFatal ? "fatal" : undefined); previous(error, isFatal); });
}
