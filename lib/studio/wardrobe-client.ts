import type { UploadResult, WardrobeGarment } from "./wardrobe-contract";
import type { FittingStatus } from "../fitting/contract";

const endpoint = "/api/garments";

export interface UploadEntry {
  file: File;
  details: unknown;
}

async function data<T>(response: Response, allowItemErrors = false): Promise<T> {
  const body = await response.json().catch(() => ({}));
  if ((!response.ok && !allowItemErrors) || !body || !Object.hasOwn(body, "data")) {
    throw new Error(body?.error || "The wardrobe request failed. Try again.");
  }
  return body.data as T;
}

export async function fetchWardrobe(signal?: AbortSignal) {
  return data<WardrobeGarment[]>(await fetch(endpoint, { cache: "no-store", signal }));
}

export async function uploadGarments(entries: UploadEntry[]) {
  const form = new FormData();
  for (const { file, details } of entries) {
    form.append("file", file);
    form.append("metadata", JSON.stringify(details));
  }
  return data<UploadResult[]>(await fetch(endpoint, { method: "POST", body: form }), true);
}

export async function updateGarment(id: string, details: unknown) {
  return data<WardrobeGarment>(await fetch(endpoint + "/" + encodeURIComponent(id), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(details),
  }));
}

export async function deleteGarment(id: string) {
  await data(await fetch(endpoint + "/" + encodeURIComponent(id), { method: "DELETE" }));
}

export async function queueGarment(id: string, replaceManual: boolean, recognitionOnly = false) {
  return data<{ id: string; queued: boolean }>(await fetch(endpoint + "/" + encodeURIComponent(id) + "/process", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ replaceManual, recognitionOnly }),
  }));
}

export async function fetchFitting(id: string, signal: AbortSignal, request?: { retry: boolean; failedRevision?: string }) {
  const options: RequestInit = { cache: "no-store", signal };
  if (request) {
    options.method = "POST";
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(request);
  }
  return data<FittingStatus>(await fetch(endpoint + "/" + encodeURIComponent(id) + "/fitting", options));
}
