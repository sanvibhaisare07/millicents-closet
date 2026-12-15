"""Claim durable jobs from Next.js and return results over loopback."""
import asyncio
import json
import logging
from uuid import UUID

import httpx

from .config import MAX_BYTES
from .images import PhotoError
from .pipeline import GarmentPipeline
from .segmentation import ExtractionError

LOGGER = logging.getLogger(__name__)
JOB_PATH = "/api/internal/vision/jobs"


async def read_original(client: httpx.AsyncClient, garment_id: str) -> bytes:
    async with client.stream("GET", f"/api/garments/{garment_id}/image") as response:
        response.raise_for_status()
        data = bytearray()
        async for chunk in response.aiter_bytes():
            data.extend(chunk)
            if len(data) > MAX_BYTES:
                raise PhotoError("The stored original exceeds the image size limit.")
        return bytes(data)


async def process_job(client: httpx.AsyncClient, job: dict, pipeline: GarmentPipeline, inference_lock: asyncio.Lock):
    garment_id = str(UUID(job["id"]))
    lease = str(UUID(job["lease"]))
    try:
        photo = await read_original(client, garment_id)
        async with inference_lock:
            processed = await asyncio.to_thread(pipeline.process, photo)
    except (PhotoError, ExtractionError) as error:
        result = await client.post(f"{JOB_PATH}/{garment_id}", json={"lease": lease, "error": str(error)})
    except httpx.HTTPError:
        raise
    except Exception:
        LOGGER.exception("Local model inference failed for a queued garment.")
        result = await client.post(f"{JOB_PATH}/{garment_id}", json={
            "lease": lease, "error": "Local inference failed. Check the vision service log and retry.",
        })
    else:
        result = await client.post(f"{JOB_PATH}/{garment_id}", data={
            "lease": lease, "result": json.dumps(processed.result, ensure_ascii=False),
        }, files={
            "processed": ("processed.png", processed.processed, "image/png"),
            "thumbnail": ("thumbnail.png", processed.thumbnail, "image/png"),
            "mask": ("mask.png", processed.mask, "image/png"),
        })
    if result.status_code not in {404, 409}:
        result.raise_for_status()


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
                else:
                    await asyncio.sleep(2)
                if failures:
                    LOGGER.info("Reconnected to the wardrobe queue.")
                failures = 0
            except (httpx.HTTPError, KeyError, ValueError) as error:
                if not failures:
                    LOGGER.warning("The wardrobe queue is unavailable or rejected a result: %s", error)
                failures += 1
                await asyncio.sleep(min(15, 2 ** min(failures, 4)))
