import io
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app import app


def fake_reply(risk, flags):
    block = SimpleNamespace(type="tool_use", input={"risk": risk, "red_flags": flags, "next_step": "Call your bank."})
    return SimpleNamespace(content=[block])


class SecondLookTest(unittest.TestCase):
    def post(self, data, **mock):
        with patch("app.anthropic.Anthropic") as client:
            client.return_value.messages.create.configure_mock(**mock)
            return app.test_client().post("/", data=data)

    def test_home(self):
        self.assertEqual(app.test_client().get("/").status_code, 200)

    def test_scam_is_shown_and_escaped(self):
        page = self.post({"message": "pay now"}, return_value=fake_reply("high", ["<script>"])).text
        self.assertIn("This looks like a scam", page)
        self.assertNotIn("<script>", page)

    def test_flags_override_no_risk(self):
        page = self.post({"message": "hi"}, return_value=fake_reply("none", ["Urgent tone"])).text
        self.assertIn("Be careful with this one", page)

    def test_screenshot(self):
        data = {"screenshot": (io.BytesIO(b"png"), "a.png")}
        self.assertEqual(self.post(data, return_value=fake_reply("none", [])).status_code, 200)

    def test_bad_input(self):
        self.assertEqual(self.post({}).status_code, 400)
        self.assertEqual(self.post({"screenshot": (io.BytesIO(b"x"), "a.txt")}).status_code, 400)
        self.assertEqual(self.post({"screenshot": (io.BytesIO(b"x" * 4_000_000), "a.png")}).status_code, 413)

    def test_api_failure_warns_user(self):
        with self.assertLogs(app.logger):
            response = self.post({"message": "hi"}, side_effect=RuntimeError)
        self.assertEqual(response.status_code, 502)
        self.assertIn("do not click", response.text)


if __name__ == "__main__":
    unittest.main()
