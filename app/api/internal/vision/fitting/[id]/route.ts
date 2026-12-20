import { fittingWorkerFailures } from "@/lib/fitting/contract";
import { WardrobeError } from "@/lib/studio/wardrobe-contract";
import { fitting } from "@/lib/wardrobe-server/fitting";
import { apiError, invalidBody, json, requestBody } from "@/lib/wardrobe-server/http";
import { verifyVisionToken } from "@/lib/wardrobe-server/vision-auth";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    verifyVisionToken(request);
    const { id } = await params;
    const repo = fitting();
    if (request.headers.get("content-type")?.split(";")[0] === "application/json") {
      const body = await requestBody(request, "application/json", 8_192).json()
        .catch((error: unknown) => { throw invalidBody(error); });
      if (typeof body?.lease !== "string" || typeof body.error !== "string" ||
          (body.failureKind !== undefined && !fittingWorkerFailures.includes(body.failureKind))) {
        throw new WardrobeError("Invalid fitting error.");
      }
      await repo.fail(id, body.lease, body.error, body.failureKind);
    } else {
      const form = await requestBody(request, "multipart/form-data", 10 * 1024 * 1024 + 32_768).formData()
        .catch((error: unknown) => { throw invalidBody(error); });
      const lease = form.get("lease");
      const result = form.get("result");
      const image = form.get("image");
      if (typeof lease !== "string" || typeof result !== "string" || result.length > 16_384 || !(image instanceof File)) {
        throw new WardrobeError("A fitting result requires a lease, metadata, and a PNG layer.");
      }
      let parsed;
      try { parsed = JSON.parse(result); } catch (error) { throw invalidBody(error); }
      await repo.finish(id, lease, parsed, image);
    }
    return json({ data: { id } });
  } catch (error) { return apiError(error); }
}
