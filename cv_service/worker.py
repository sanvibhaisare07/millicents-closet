"""Claim durable jobs from Next.js and return results over loopback."""
import asyncio
import json
import logging
from uuid import UUID

import httpx

from .config import MAX_BYTES
from .fitting.engine import fit_garment
from .fitting.profiles import FitError
from .images import PhotoError
from .pipeline import GarmentPipeline
from .segmentation import ExtractionError

LOGGER = logging.getLogger(__name__)
JOB_PATH = "/api/internal/vision/jobs"
FITTING_PATH = "/api/internal/vision/fitting"


async def read_asset(client: httpx.AsyncClient, garment_id: str, variant: str) -> bytes:
    async with client.stream("GET", f"/api/garments/{garment_id}/image", params={"variant": variant}) as response:
        response.raise_for_status()
        data = bytearray()
        async for chunk in response.aiter_bytes():
            data.extend(chunk)
            if len(data) > MAX_BYTES:
                raise PhotoError("The stored image exceeds the image size limit.")
        return bytes(data)


async def process_job(client: httpx.AsyncClient, job: dict, pipeline: GarmentPipeline, inference_lock: asyncio.Lock):
    garment_id = str(UUID(job["id"]))
    lease = str(UUID(job["lease"]))
    destination = f"{JOB_PATH}/{garment_id}"
    try:
        photo = await read_asset(client, garment_id, "original")
        if job.get("recognitionOnly"):
            cutout, mask = await asyncio.gather(read_asset(client, garment_id, "processed"), read_asset(client, garment_id, "mask"))
            async with inference_lock:
                analysis = await asyncio.to_thread(pipeline.reanalyze, photo, cutout, mask, job["segmentation"])
            result = await client.post(destination, json={"lease": lease, "result": analysis})
        else:
            async with inference_lock:
                processed = await asyncio.to_thread(pipeline.process, photo)
            result = await client.post(destination, data={
                "lease": lease, "result": json.dumps(processed.result, ensure_ascii=False),
            }, files={
                "processed": ("processed.png", processed.processed, "image/png"),
                "thumbnail": ("thumbnail.png", processed.thumbnail, "image/png"),
                "mask": ("mask.png", processed.mask, "image/png"),
            })
    except (PhotoError, ExtractionError) as error:
        result = await client.post(destination, json={"lease": lease, "error": str(error)})
    except httpx.HTTPStatusError as error:
        if error.response.status_code != 404:
            raise
        result = await client.post(destination, json={"lease": lease,
            "error": "A source image is unavailable. Reprocess the original photo if it still exists."})
    except httpx.HTTPError:
        raise
    except Exception:
        LOGGER.exception("Local model inference failed for a queued garment.")
        result = await client.post(destination, json={
            "lease": lease, "error": "Local inference failed. Check the vision service log and retry.",
        })
    if result.status_code not in {404, 409}:
        result.raise_for_status()


async def fit_job(client: httpx.AsyncClient, job: dict):
    garment_id = str(UUID(job["id"]))
    lease = str(UUID(job["lease"]))
    path = f"{FITTING_PATH}/{garment_id}"
    try:
        cutout, mask = await asyncio.gather(read_asset(client, garment_id, "processed"), read_asset(client, garment_id, "mask"))
        result = await asyncio.to_thread(fit_garment, cutout, mask, job["profile"], job.get("correction"),
                                         job.get("hints"))
    except (PhotoError, FitError) as error:
        response = await client.post(path, json={"lease": lease, "error": str(error),
                                                "failureKind": getattr(error, "stage", error.kind) if isinstance(error, FitError) else "segmentation"})
    except httpx.HTTPStatusError as error:
        if error.response.status_code != 404:
            raise
        response = await client.post(path, json={"lease": lease, "failureKind": "segmentation",
                                                "error": "The cutout or mask is unavailable. Reprocess the photo in Wardrobe."})
    except httpx.HTTPError:
        raise
    except Exception:
        LOGGER.exception("Local fitting failed for a queued garment.")
        response = await client.post(path, json={"lease": lease, "failureKind": "worker", "error": "Local fitting failed. Retry fitting."})
    else:
        response = await client.post(path, data={"lease": lease, "result": json.dumps(result.metadata)},
                                     files={"image": ("fitted.png", result.png, "image/png")})
        if response.status_code in {400, 413, 422}:
            LOGGER.warning("Fitting output was rejected for %s: HTTP %d %s", garment_id, response.status_code, response.text[:500])
            response = await client.post(path, json={"lease": lease, "failureKind": "asset",
                                                    "error": "The fitted image could not be saved. Retry fitting."})
    if response.status_code not in {404, 409}:
        response.raise_for_status()


async def run_worker(origin: str, token: str, pipeline: GarmentPipeline, inference_lock: asyncio.Lock):
    async with httpx.AsyncClient(
        base_url=origin, headers={"Authorization": f"Bearer {token}"}, timeout=40, trust_env=False,
    ) as client:
        failures = 0
        while True:
            try:
                response = await client.post(JOB_PATH)
                response.raise_for_status()
                job = response.json()["data"]
                if job:
                    await process_job(client, job, pipeline, inference_lock)
                next_fit = await client.post(FITTING_PATH)
                if next_fit.status_code != 404:
                    next_fit.raise_for_status()
                fit = next_fit.json()["data"] if next_fit.status_code != 404 else None
                if fit:
                    await fit_job(client, fit)
                if not job and not fit:
                    await asyncio.sleep(2)
                if failures:
                    LOGGER.info("Reconnected to the wardrobe queue.")
                failures = 0
            except (httpx.HTTPError, KeyError, ValueError) as error:
                if not failures:
                    LOGGER.warning("The wardrobe queue is unavailable or rejected a result: %s", error)
                failures += 1
                await asyncio.sleep(min(15, 2 ** min(failures, 4)))
