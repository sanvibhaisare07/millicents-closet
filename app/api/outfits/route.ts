import { apiError, invalidBody, json, requestBody, verifyMutationOrigin } from "@/lib/wardrobe-server/http";
import { wardrobe } from "@/lib/wardrobe-server/repository";
import { fitting } from "@/lib/wardrobe-server/fitting";
import { studioOutfits } from "@/lib/wardrobe-server/studio-outfits";

export async function POST(request: Request) {
  try {
    verifyMutationOrigin(request);
    const input = await requestBody(request, "application/json", 65536).json()
      .catch((error: unknown) => { throw invalidBody(error); });
    const garments = await wardrobe().list();
    return json({ data: await studioOutfits(input, garments, fitting().status) });
  } catch (error) { return apiError(error); }
}
