import io
import json
import re
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from app import app, speak


def fake_reply(risk, flags):
    block = SimpleNamespace(type="tool_use", input={"risk": risk, "red_flags": flags, "next_step": "Call your bank."})
    return SimpleNamespace(content=[block])


class SecondLookTest(unittest.TestCase):
    def post(self, data, **mock):
        with patch.dict("os.environ", {"API_KEY": "sk-ant-x", "API_URL": "", "MODEL": ""}), patch("app.anthropic.Anthropic") as client:
            client.return_value.messages.create.configure_mock(**mock)
            return app.test_client().post("/", data=data)

    def test_home(self):
        self.assertEqual(app.test_client().get("/").status_code, 200)

    def test_scam_is_shown_and_escaped(self):
        page = self.post({"message": "pay now"}, return_value=fake_reply("high", ["<b>pay</b>"])).text
        self.assertIn("This looks like a scam", page)
        self.assertNotIn("<b>pay", page)
        self.assertIn("The message you checked", page)

    def test_flags_override_no_risk(self):
        page = self.post({"message": "hi"}, return_value=fake_reply("none", ["Urgent tone"])).text
        self.assertIn("Be careful with this one", page)

    def test_never_vouches_for_a_message(self):
        page = self.post({"message": "hi"}, return_value=fake_reply("none", [])).text
        self.assertIn("No red flags found", page)
        self.assertIn("does not prove", page)
        self.assertNotIn("Call your bank.", page)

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

    def test_other_providers(self):
        answer = json.dumps({"risk": "high", "red_flags": ["Urgent tone"], "next_step": "Call your bank."})
        reply = json.dumps({"choices": [{"message": {"content": answer}}]}).encode()
        for key, url, host in [
            ("sk-proj-x", "", "api.openai.com"),
            ("sk-or-v1-x", "", "openrouter.ai"),
            ("AIzax", "", "generativelanguage.googleapis.com"),
            ("AQ.x", "", "generativelanguage.googleapis.com"),
            ("other", "http://localhost:11434/v1/", "localhost:11434"),
        ]:
            env = {"API_KEY": key, "API_URL": url, "MODEL": "m" if url else ""}
            with self.subTest(key), patch.dict("os.environ", env), patch("app.urllib.request.urlopen") as urlopen:
                urlopen.return_value.__enter__.return_value = io.BytesIO(reply)
                data = {"message": "pay now", "screenshot": (io.BytesIO(b"png"), "a.png")}
                self.assertIn("This looks like a scam", app.test_client().post("/", data=data).text)
                sent = urlopen.call_args[0][0]
                self.assertEqual(sent.host, host)
                self.assertTrue(sent.full_url.endswith("/v1/chat/completions") or "googleapis" in host)
                self.assertEqual(sent.get_header("Authorization"), f"Bearer {key}")
                self.assertIn(b"data:image/png;base64,cG5n", sent.data)

    @patch.dict("os.environ", {"API_KEY": "", "ANTHROPIC_API_KEY": "", "API_URL": ""})
    def test_missing_key_is_explained_in_the_log(self):
        with self.assertLogs(app.logger) as logs:
            self.assertEqual(app.test_client().post("/", data={"message": "hi"}).status_code, 502)
        self.assertIn("Set API_KEY", logs.output[0])

    @patch.dict("os.environ", {"ELEVENLABS_API_KEY": "k"})
    def test_result_can_be_read_aloud(self):
        speak.cache_clear()
        page = self.post({"message": "hi"}, return_value=fake_reply("high", ["Urgent tone"])).text
        url = re.search(r'src="(/speak[^"]+)"', page)[1]
        with patch("app.urllib.request.urlopen") as urlopen:
            urlopen.return_value.__enter__.return_value.read.return_value = b"mp3"
            self.assertEqual(app.test_client().get(url).data, b"mp3")
            self.assertIn(b"Call your bank.", urlopen.call_args[0][0].data)
            self.assertEqual(app.test_client().get("/speak?t=made-up").status_code, 400)
            self.assertEqual(urlopen.call_count, 1)

    @patch.dict("os.environ", {"ELEVENLABS_API_KEY": ""})
    def test_no_player_without_voice_key(self):
        page = self.post({"message": "hi"}, return_value=fake_reply("high", ["Urgent tone"])).text
        self.assertNotIn("<audio", page)


if __name__ == "__main__":
    unittest.main()
