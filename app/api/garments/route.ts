import { connection } from "next/server";
import { maxImageBytes, maxUploadFiles, WardrobeError, type UploadResult } from "@/lib/studio/wardrobe-contract";
import { apiError, invalidBody, json, requestBody, verifyMutationOrigin } from "@/lib/wardrobe-server/http";
import { wardrobe } from "@/lib/wardrobe-server/repository";

export async function GET() {
  await connection();
  try {
    return json({ data: await wardrobe().list() });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    verifyMutationOrigin(request);
    const body = requestBody(request, "multipart/form-data", maxUploadFiles * maxImageBytes + 512 * 1024);
    const form = await body.formData().catch((error: unknown) => { throw invalidBody(error); });
    const files = form.getAll("file");
    const fields = form.getAll("metadata");
    if (!files.length || files.length > maxUploadFiles) {
      throw new WardrobeError("Choose between 1 and 20 images per upload.", files.length > maxUploadFiles ? 413 : 400);
    }
    if (fields.length !== files.length || [...form.keys()].some((key) => key !== "file" && key !== "metadata")) {
      throw new WardrobeError("Provide matching metadata for each image.");
    }

    const repository = wardrobe();
    const results: UploadResult[] = [];
    for (const [index, file] of files.entries()) {
      try {
        const metadata = fields[index];
        if (typeof file === "string" || typeof metadata !== "string" || metadata.length > 16_384) {
          throw new WardrobeError("Provide an image and valid garment details.");
        }
        let input: unknown;
        try {
          input = JSON.parse(metadata);
        } catch {
          throw new WardrobeError("The garment details could not be read.");
        }
        results.push({ index, garment: await repository.create(file, input) });
      } catch (error) {
        if (error instanceof WardrobeError) {
          results.push({ index, error: error.message, status: error.status });
        } else {
          console.error("Could not save a wardrobe upload.", error);
          results.push({ index, error: "Could not save this garment. Check the local database setup and try again.", status: 500 });
        }
      }
    }
    const failed = results.filter((result) => "error" in result);
    const status = !failed.length ? 201 : failed.length < results.length ? 207 :
      failed.every((result) => result.status === failed[0].status) ? failed[0].status : 400;
    return json({ data: results }, status);
  } catch (error) {
    return apiError(error);
  }
}
