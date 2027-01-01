import { json, requestBody, verifyMutationOrigin } from "@/lib/wardrobe-server/http";
import { project } from "@/lib/styling/language/provider";

export async function POST(request: Request) {
  let text: string;
  try {
    verifyMutationOrigin(request);
    const body = await requestBody(request, "application/json", 4096).json();
    if (!body || Object.keys(body).length !== 1 || typeof body.text !== "string" ||
        !body.text.trim() || body.text.length > 400) throw Error();
    text = body.text;
  } catch {
    return json({ error: "Invalid styling phrase." }, 400);
  }
  const token = process.env.MILLICENT_VISION_TOKEN;
  if (!token || token.length < 32 || process.env.MILLICENT_STYLIST === "off") return json({}, 503);
  try {
    const response = await fetch("http://127.0.0.1:8010/stylist", {
      method: "POST", cache: "no-store", redirect: "error",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify(text), signal: AbortSignal.any([request.signal, AbortSignal.timeout(900)]),
    });
    if (!response.ok) return json({}, 503);
    return json(project(await response.json(), "fashion"));
  } catch {
    return json({}, 503);
  }
}
