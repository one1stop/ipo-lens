import { after } from "next/server";
import { getSource, syncDetailsIfDue, syncIfDue } from "./sync";

/** First visit waits for live data; everything else refreshes after the page is sent. */
export async function freshSource() {
  let source = await getSource("investorgain");
  const details = await getSource("chittorgarh");
  const now = new Date();
  if (!source.lastSuccessAt && source.nextAllowedAt <= now) {
    await syncIfDue();
    source = await getSource("investorgain");
  }
  if (source.nextAllowedAt <= now || details.nextAllowedAt <= now) {
    after(async () => {
      try {
        await syncIfDue();
        await syncDetailsIfDue();
      } catch (e) {
        console.error("[sync]", e);
      }
    });
  }
  return { source, details, now: Date.now() };
}
