import { useEffect, useState } from "react";
import type { FittingStatus } from "@/lib/fitting/contract";
import { fetchFitting } from "@/lib/studio/wardrobe-client";
import type { WardrobeGarment } from "@/lib/studio/wardrobe-contract";

export default function useFitting(garment: WardrobeGarment | undefined) {
  const id = garment?.id;
  const source = JSON.stringify([id, garment?.updatedAt, garment?.metadata.processedImage, garment?.processingStatus]);
  const [retry, setRetry] = useState<{ source: string; attempt: number; failedRevision?: string }>();
  const attempt = retry?.source === source ? retry.attempt : 0;
  const failedRevision = retry?.source === source ? retry.failedRevision : undefined;
  const key = source + ":" + attempt;
  const [update, setUpdate] = useState<{ key: string; result: FittingStatus }>();

  useEffect(() => {
    if (!id) return;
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
  }, [id, key, attempt, failedRevision]);

  const result = id && update?.key === key ? update.result : undefined;
  return {
    id,
    result,
    retry: () => setRetry({ source, attempt: attempt + 1,
      failedRevision: result?.failureKind === "rendering" ? result.revision : undefined }),
    reportRenderFailure: (asset: string) => setUpdate(previous => (
      previous?.key === key && previous.result.status === "ready" && previous.result.asset === asset ? {
        key, result: { ...previous.result, status: "failed", failureKind: "rendering",
          message: "Studio couldn’t display the fitted image. Retry fitting to rebuild it." },
      } : previous
    )),
  };
}
