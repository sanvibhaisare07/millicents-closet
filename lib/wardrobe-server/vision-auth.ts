import { timingSafeEqual } from "node:crypto";
import { WardrobeError } from "../studio/wardrobe-contract.ts";

export function verifyVisionToken(request: Request) {
  const token = process.env.MILLICENT_VISION_TOKEN;
  if (!token || token.length < 32) throw new WardrobeError("Configure the local vision token.", 503);
  const received = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + token);
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    throw new WardrobeError("A valid local vision token is required.", 401);
  }
}
