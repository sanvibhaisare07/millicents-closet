import type { PreparedFits } from "@/lib/studio/prepare-look";
import { useEffect, useState } from "react";
import type { FittingStatus } from "@/lib/fitting/contract";
import { fetchFitting } from "@/lib/studio/wardrobe-client";
import type { WardrobeGarment } from "@/lib/studio/wardrobe-contract";

export default function useFitting(garment: WardrobeGarment | undefined, fits?: PreparedFits) {
  const id = garment?.id;
  const found = id ? fits?.get(id) : undefined;
  const prepared = found && found.updatedAt === garment?.updatedAt ? found.fitting : undefined;
  const source = JSON.stringify([id, garment?.updatedAt, garment?.metadata.processedImage, garment?.processingStatus, prepared?.revision]);
  const [retry, setRetry] = useState<{ source: string; attempt: number; failedRevision?: string }>();
  const attempt = retry?.source === source ? retry.attempt : 0;
  const failedRevision = retry?.source === source ? retry.failedRevision : undefined;
  const key = source + ":" + attempt;
  const [update, setUpdate] = useState<{ key: string; result: FittingStatus }>();

  useEffect(() => {
    if (!id || (prepared && !attempt)) return;
    const controller = new AbortController();
    const started = Date.now();
    let timer: number | undefined;
    async function check(garmentId: string, first: boolean) {
      try {
        const result = await fetchFitting(garmentId, controller.signal, first ? { retry: attempt > 0, failedRevision } : undefined);
        if (controller.signal.aborted) return;
        if (["queued", "fitting"].includes(result.status)) {
          if (Date.now() - started > 60_000) {
            setUpdate({ key, result: { status: "failed", message: "Fitting is taking longer than expected. Check that the vision service is running." } });
            return;
          }
          timer = window.setTimeout(() => void check(garmentId, false), 1100);
        }
        setUpdate({ key, result });
      } catch (error) {
        if (!controller.signal.aborted) setUpdate({ key, result: {
          status: "failed", message: error instanceof Error ? error.message : "Couldn’t check fitting. Try again.",
        } });
      }
    }
    void check(id, true);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [id, key, attempt, failedRevision, prepared]);

  const result = id && update?.key === key ? update.result : attempt ? undefined : prepared;
  return {
    id,
    result,
    retry: () => setRetry({ source, attempt: attempt + 1,
      failedRevision: result?.failureKind === "rendering" ? result.revision : undefined }),
    reportRenderFailure: (asset: string) => setUpdate(previous => (
      result?.status === "ready" && result.asset === asset ? {
        key, result: { ...result, status: "failed", failureKind: "rendering",
          message: "Studio couldn’t display the fitted image. Retry fitting to rebuild it." },
      } : previous
    )),
  };
}
