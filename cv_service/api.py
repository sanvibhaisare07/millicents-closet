"""Local health and single-photo inspection endpoints."""
import asyncio
from contextlib import asynccontextmanager, suppress
import hmac
from io import BytesIO
import json
import logging
import os
from zipfile import ZipFile

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse

from .config import MAX_BYTES, wardrobe_origin
from .images import PhotoError
from .pipeline import GarmentPipeline
from .segmentation import ExtractionError
from .worker import run_worker

LOGGER = logging.getLogger(__name__)


async def initialize(app: FastAPI):
    try:
        pipeline = await asyncio.to_thread(GarmentPipeline)
        token = app.state.token
        origin = wardrobe_origin()
    except Exception as error:
        LOGGER.exception("Vision initialization failed.")
        app.state.model_error = str(error)
        return
    app.state.pipeline = pipeline
    if len(token) >= 32:
        app.state.worker_enabled = True
        await run_worker(origin, token, pipeline, app.state.inference_lock)


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.pipeline = None
    app.state.model_error = None
    app.state.worker_enabled = False
    app.state.inference_lock = asyncio.Lock()
    app.state.token = os.environ.get("MILLICENT_VISION_TOKEN", "")
    task = asyncio.create_task(initialize(app))
    try:
        yield
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task


app = FastAPI(title="Millicent’s Closet Vision", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


@app.get("/health")
async def health():
    ready = app.state.pipeline is not None
    return JSONResponse({
        "ready": ready,
        "workerEnabled": app.state.worker_enabled,
        "message": app.state.model_error or ("Models loaded." if ready else "Loading local models."),
    }, status_code=200 if ready else 503)


@app.post("/process")
async def inspect_photo(request: Request):
    token = app.state.token
    if len(token) < 32 or not hmac.compare_digest(
        request.headers.get("authorization", "").encode(), f"Bearer {token}".encode(),
    ):
        raise HTTPException(401, "A local vision token is required.")
    if app.state.pipeline is None:
        raise HTTPException(503, app.state.model_error or "The local models are loading.")
    data = bytearray()
    async for chunk in request.stream():
        data.extend(chunk)
        if len(data) > MAX_BYTES:
            raise HTTPException(413, "The photo exceeds 10 MB.")
    try:
        async with app.state.inference_lock:
            processed = await asyncio.to_thread(app.state.pipeline.process, bytes(data))
    except (PhotoError, ExtractionError) as error:
        raise HTTPException(422, str(error)) from error
    output = BytesIO()
    with ZipFile(output, "w") as archive:
        archive.writestr("result.json", json.dumps(processed.result, ensure_ascii=False))
        archive.writestr("processed.png", processed.processed)
        archive.writestr("thumbnail.png", processed.thumbnail)
        archive.writestr("mask.png", processed.mask)
    return Response(output.getvalue(), media_type="application/zip", headers={"Cache-Control": "no-store"})
