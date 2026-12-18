export const fittingRows = {
  camisole: ["shoulder", "neckline", "bust", "waist", "hem"],
  tank: ["shoulder", "neckline", "bust", "waist", "hem"],
  strapless: ["neckline", "bust", "waist", "hem"],
  tee: ["shoulder", "sleeve", "armpit", "bust", "waist", "hem"],
} as const;

export type FittingProfile = keyof typeof fittingRows;
export type FittingStatus = {
  status: "unsupported" | "unavailable" | "idle" | "queued" | "fitting" | "ready" | "failed";
  profile?: FittingProfile;
  revision?: string;
  sourceVersion?: string;
  asset?: string;
  message?: string;
  result?: unknown;
};

const profiles = new Map<string, FittingProfile>([
  ["camisole", "camisole"], ["cami", "camisole"], ["cami top", "camisole"], ["camisole top", "camisole"],
  ["spaghetti strap top", "camisole"], ["tank top", "tank"], ["tank", "tank"],
  ["strapless top", "strapless"], ["bandeau top", "strapless"], ["strapless", "strapless"],
  ["t shirt", "tee"], ["tee", "tee"], ["short sleeved t shirt", "tee"], ["cropped t shirt", "tee"],
]);

export function fittingProfile(category: string | null, subtype: string | null): FittingProfile | undefined {
  if (category !== "Tops") return undefined;
  return profiles.get(subtype?.trim().toLowerCase().replace(/[-–—]+/g, " ").replace(/\s+/g, " ") ?? "");
}
