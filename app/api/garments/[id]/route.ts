import { apiError, invalidBody, json, requestBody, verifyMutationOrigin } from "@/lib/wardrobe-server/http";
import { wardrobe } from "@/lib/wardrobe-server/repository";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  try {
    const { id } = await params;
    return json({ data: await wardrobe().get(id) });
  } catch (error) {
    return apiError(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  try {
    verifyMutationOrigin(request);
    const body = requestBody(request, "application/json", 32 * 1024);
    const input: unknown = await body.json().catch((error: unknown) => { throw invalidBody(error); });
    const { id } = await params;
    return json({ data: await wardrobe().update(id, input) });
  } catch (error) {
    return apiError(error);
  }
}

export async function DELETE(request: Request, { params }: Context) {
  try {
    verifyMutationOrigin(request);
    const { id } = await params;
    await wardrobe().delete(id);
    return json({ data: { id } });
  } catch (error) {
    return apiError(error);
  }
}
