import { fitting } from "@/lib/wardrobe-server/fitting";
import { apiError, json } from "@/lib/wardrobe-server/http";
import { verifyVisionToken } from "@/lib/wardrobe-server/vision-auth";

export async function POST(request: Request) {
  try {
    verifyVisionToken(request);
    return json({ data: await fitting().claim() });
  } catch (error) { return apiError(error); }
}
