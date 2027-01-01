import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch
from fastapi import HTTPException

from cv_service.api import load_stylist, stylist


class StylistAPI(unittest.IsolatedAsyncioTestCase):
    async def test_corrupt_model_is_optional(self):
        app = SimpleNamespace(state=SimpleNamespace(token="x"*32, stylist=None))
        with patch("cv_service.api.StylistEncoder", side_effect=ValueError):
            await load_stylist(app)
        self.assertIsNone(app.state.stylist)

    async def test_text_only_authorized_inference(self):
        import asyncio
        token = "x"*32
        model = Mock()
        model.predict.return_value = {"goal": "ease"}
        request = SimpleNamespace(headers={})
        with patch("cv_service.api.app") as app:
            app.state.token = token
            app.state.stylist = model
            app.state.style_lock = asyncio.Lock()
            with self.assertRaises(HTTPException) as exc:
                await stylist(request)
            self.assertEqual(exc.exception.status_code, 401)
            request.headers["authorization"] = "Bearer " + token
            for value in [b'{"id":"g"}', b'""', b'x'*4100, b'[]', b'0']:
                async def stream(payload=value):
                    yield payload
                request.stream = stream
                with self.assertRaises(HTTPException):
                    await stylist(request)
            model.predict.assert_not_called()

            async def valid():
                yield b'"relaxed yet elegant"'
            request.stream = valid
            self.assertEqual((await stylist(request)).status_code, 200)
            model.predict.assert_called_once_with("relaxed yet elegant")
