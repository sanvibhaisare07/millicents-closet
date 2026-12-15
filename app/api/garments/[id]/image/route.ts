import { apiError } from "@/lib/wardrobe-server/http";
import { wardrobe } from "@/lib/wardrobe-server/repository";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const variant = new URL(request.url).searchParams.get("variant") ?? "original";
    const { bytes, mime } = await wardrobe().image(id, variant);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": mime,
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
