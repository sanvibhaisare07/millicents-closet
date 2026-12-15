import { WardrobeError } from "@/lib/studio/wardrobe-contract";
import { apiError, invalidBody, json, requestBody, verifyMutationOrigin } from "@/lib/wardrobe-server/http";
import { processing } from "@/lib/wardrobe-server/processing";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    verifyMutationOrigin(request);
    const input = await requestBody(request, "application/json", 2_048).json()
      .catch((error: unknown) => { throw invalidBody(error); });
    if (!input || typeof input !== "object" || Array.isArray(input) ||
      Object.keys(input).some((key) => key !== "replaceManual") ||
      (Object.hasOwn(input, "replaceManual") && typeof input.replaceManual !== "boolean")) {
      throw new WardrobeError("Set replaceManual to true or false.");
    }
    const { id } = await params;
    return json({ data: await processing().enqueue(id, input.replaceManual === true) }, 202);
  } catch (error) {
    return apiError(error);
  }
}
