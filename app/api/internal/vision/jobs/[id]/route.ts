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
      const body = await requestBody(request, "application/json", 32_768).json()
        .catch((error: unknown) => { throw invalidBody(error); });
      if (typeof body?.lease !== "string" || Object.hasOwn(body, "result") === Object.hasOwn(body, "error")) {
        throw new WardrobeError("The worker must return a lease and either metadata or an error.");
      }
      if (Object.hasOwn(body, "error")) {
        if (typeof body.error !== "string") throw new WardrobeError("The processing error must be a message.");
        await repository.fail(id, body.lease, body.error);
      } else {
        await repository.finish(id, body.lease, body.result);
      }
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
