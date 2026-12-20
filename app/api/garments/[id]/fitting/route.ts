import { WardrobeError } from "@/lib/studio/wardrobe-contract";
import { fitting } from "@/lib/wardrobe-server/fitting";
import { apiError, invalidBody, json, requestBody, verifyMutationOrigin } from "@/lib/wardrobe-server/http";
import { isGarmentId } from "@/lib/wardrobe-server/photo-storage";
import { verifyVisionToken } from "@/lib/wardrobe-server/vision-auth";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Context) {
  try {
    const { id } = await params;
    const version = new URL(request.url).searchParams.get("asset");
    const repo = fitting();
    if (version === null) return json({ data: await repo.status(id) });
    const bytes = await repo.asset(id, version);
    return new Response(new Uint8Array(bytes), { headers: {
      "Content-Type": "image/png", "Content-Length": String(bytes.byteLength),
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch (error) { return apiError(error); }
}

export async function POST(request: Request, { params }: Context) {
  try {
    verifyMutationOrigin(request);
    const { id } = await params;
    const value = await requestBody(request, "application/json", 256).json()
      .catch((error: unknown) => { throw invalidBody(error); });
    if (!value || typeof value !== "object" || Array.isArray(value) ||
        Object.keys(value).some((key) => key !== "retry" && key !== "failedRevision") ||
        (Object.hasOwn(value, "retry") && typeof value.retry !== "boolean") ||
        (Object.hasOwn(value, "failedRevision") &&
          (value.retry !== true || typeof value.failedRevision !== "string" || !isGarmentId(value.failedRevision)))) {
      throw new WardrobeError("Invalid fitting request.");
    }
    const result = await fitting().request(id, value.retry === true, undefined, value.failedRevision);
    return json({ data: result }, ["queued", "fitting"].includes(result.status) ? 202 : 200);
  } catch (error) { return apiError(error); }
}

export async function PUT(request: Request, { params }: Context) {
  try {
    if (process.env.MILLICENT_FITTING_DEBUG !== "1") throw new WardrobeError("Landmark editing is disabled.", 404);
    verifyVisionToken(request);
    const { id } = await params;
    const edit = await requestBody(request, "application/json", 8_192).json()
      .catch((error: unknown) => { throw invalidBody(error); });
    if (!edit || typeof edit.sourceVersion !== "string" || !Object.hasOwn(edit, "landmarks") ||
        Object.keys(edit).some((key) => key !== "sourceVersion" && key !== "landmarks")) {
      throw new WardrobeError("Provide the processed image version and corrected landmarks.");
    }
    return json({ data: await fitting().request(id, false, edit) }, 202);
  } catch (error) { return apiError(error); }
}
