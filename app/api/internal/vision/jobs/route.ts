import { apiError, json } from "@/lib/wardrobe-server/http";
import { processing } from "@/lib/wardrobe-server/processing";
import { verifyVisionToken } from "@/lib/wardrobe-server/vision-auth";

export async function POST(request: Request) {
  try {
    verifyVisionToken(request);
    return json({ data: await processing().claim() });
  } catch (error) {
    return apiError(error);
  }
}
