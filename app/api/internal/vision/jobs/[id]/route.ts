import { WardrobeError } from "@/lib/studio/wardrobe-contract";
import { apiError, invalidBody, json, requestBody } from "@/lib/wardrobe-server/http";
import { processing } from "@/lib/wardrobe-server/processing";
import { verifyVisionToken } from "@/lib/wardrobe-server/vision-auth";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    verifyVisionToken(request);
    const { id } = await params;
    const repository = processing();
    if (request.headers.get("content-type")?.split(";")[0] === "application/json") {
      const body = await requestBody(request, "application/json", 8_192).json()
        .catch((error: unknown) => { throw invalidBody(error); });
      if (typeof body?.lease !== "string" || typeof body.error !== "string") {
        throw new WardrobeError("The processing error requires a lease and message.");
      }
      await repository.fail(id, body.lease, body.error);
    } else {
      const form = await requestBody(request, "multipart/form-data", 18 * 1024 * 1024).formData()
        .catch((error: unknown) => { throw invalidBody(error); });
      const lease = form.get("lease");
      const raw = form.get("result");
      const processed = form.get("processed");
      const thumbnail = form.get("thumbnail");
      const mask = form.get("mask");
      if (typeof lease !== "string" || typeof raw !== "string" || raw.length > 32_768 ||
        !(processed instanceof File) || !(thumbnail instanceof File) || !(mask instanceof File)) {
        throw new WardrobeError("A processing result requires a lease, metadata, and three PNG files.");
      }
      let result: unknown;
      try {
        result = JSON.parse(raw);
      } catch (error) {
        throw invalidBody(error);
      }
      await repository.finish(id, lease, result, { processed, thumbnail, mask });
    }
    return json({ data: { id } });
  } catch (error) {
    return apiError(error);
  }
}
