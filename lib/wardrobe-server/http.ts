import { WardrobeError } from "../studio/wardrobe-contract.ts";

const noStore = { "Cache-Control": "no-store" };

export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: noStore });
}

export function apiError(error: unknown) {
  if (error instanceof WardrobeError) return json({ error: error.message }, error.status);
  console.error("Wardrobe operation failed.", error);
  return json({ error: "The local wardrobe is unavailable. Check the database setup and try again." }, 500);
}

export function verifyMutationOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const url = new URL(request.url);
  const host = request.headers.get("host");
  // Next can construct request.url using its configured hostname instead of the browser's Host.
  const browserOrigin = host ? `${url.protocol}//${host}` : url.origin;
  if (origin && origin !== browserOrigin) {
    throw new WardrobeError("This request must come from Millicent’s Closet.", 403);
  }
}

export function requestBody(request: Request, mediaType: string, limit: number) {
  const type = request.headers.get("content-type") ?? "";
  if (type.split(";")[0].trim().toLowerCase() !== mediaType) {
    throw new WardrobeError("Expected " + mediaType + " data.", 415);
  }
  if (Number(request.headers.get("content-length")) > limit) {
    throw new WardrobeError("The request exceeds the upload limit.", 413);
  }

  let size = 0;
  const bounded = request.body?.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > limit) throw new WardrobeError("The request exceeds the upload limit.", 413);
      controller.enqueue(chunk);
    },
  }));
  return new Response(bounded, { headers: { "Content-Type": type } });
}

export function invalidBody(error: unknown) {
  return error instanceof WardrobeError ? error : new WardrobeError("The request body is malformed.");
}
