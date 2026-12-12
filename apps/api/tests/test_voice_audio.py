import unittest
from io import BytesIO
from unittest.mock import patch

import app


class VoiceAudioTests(unittest.TestCase):
    def test_uses_explicit_audio_mime_type_from_multipart_form(self):
        client = app.app.test_client()
        with (
            patch.object(
                app,
                "transcribe_and_analyze_audio",
                return_value={"transcript": "cafetería", "intent": {}},
            ) as transcribe,
            patch.object(
                app,
                "_execute_search",
                return_value={"transcript": "cafetería", "places": []},
            ),
        ):
            response = client.post(
                "/api/voice-audio",
                data={
                    "audio": (BytesIO(b"wav-data"), "voz.webm"),
                    "mime_type": "audio/wav",
                    "lat": "19.4",
                    "lng": "-99.1",
                    "language": "es",
                },
                content_type="multipart/form-data",
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(transcribe.call_args.kwargs["mime_type"], "audio/wav")


if __name__ == "__main__":
    unittest.main()
