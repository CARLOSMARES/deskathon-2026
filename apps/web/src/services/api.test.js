import assert from "node:assert/strict";
import { test } from "node:test";
import { searchPlacesByAudio } from "./api.js";

test("uploads normalized WAV audio with a WAV filename", async () => {
  const originalFetch = globalThis.fetch;
  let formData;
  globalThis.fetch = async (_url, options) => {
    formData = options.body;
    return { ok: true, json: async () => ({}) };
  };

  try {
    await searchPlacesByAudio({
      audioBlob: new Blob(["wav data"], { type: "audio/wav" }),
      mimeType: "audio/wav",
      lat: 19.4,
      lng: -99.1,
    });

    const audio = formData.get("audio");
    assert.equal(audio.name, "voz.wav");
    assert.equal(audio.type, "audio/wav");
    assert.equal(formData.get("mime_type"), "audio/wav");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
