import json
import unittest
from unittest.mock import patch

import httpx

from simulator.app import SAMPLE, app, inspect_sample, masked


class Inspector(unittest.IsolatedAsyncioTestCase):
    async def get(self, path):
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),
                                     base_url="http://test") as client:
            return await client.get(path)

    async def test_sample(self):
        response = await self.get("/api/sample")
        self.assertEqual(response.status_code, 200)
        report = response.json()
        self.assertEqual((report["lines"], report["flagged"]), (25, 15))
        rows = report["events"]
        self.assertEqual([f["rule"] for f in rows[4]["findings"]], ["late", "repeat"])
        self.assertIsNone(rows[20]["payload"])
        props = json.loads(SAMPLE.read_bytes().splitlines()[7])["properties"]
        for key in ("contact_email", "phone"):
            self.assertNotIn(props[key], response.text)
        self.assertEqual(masked([{"email":"private"}]), [{"email":"[masked]"}])

    async def test_fail_closed(self):
        with self.assertRaises(ValueError):
            inspect_sample(b"another fixture")
        with patch("simulator.app.load_sample", side_effect=FileNotFoundError):
            self.assertEqual((await self.get("/api/sample")).status_code, 503)

    async def test_static_scope(self):
        for path in ("/", "/static/app.mjs", "/static/model.mjs", "/static/style.css"):
            self.assertEqual((await self.get(path)).status_code, 200)
        for path in ("/static/inspector.mjs", "/static/vendor/chart.umd.min.js",
                     "/results/report.json"):
            self.assertEqual((await self.get(path)).status_code, 404)
        html = (await self.get("/")).text
        self.assertIn('/static/style.css', html)
        self.assertIn('/static/app.mjs', html)
        self.assertNotIn('/api/sample', html)
        self.assertNotIn('/static/vendor/', html)
