function writeAscii(view, offset, text) {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

/**
 * Decodifica un Blob de MediaRecorder (webm/ogg/mp4), lo mezcla a mono 16kHz,
 * normaliza volumen bajo de micrófonos y genera un WAV PCM estándar.
 */
export async function convertBlobToNormalizedWav(blob) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    return { blob, mimeType: blob.type || "audio/webm", peak: 1 };
  }

  const ctx = new AudioCtx();
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer);

    const targetRate = 16000;
    const duration = decoded.duration;
    const targetLength = Math.max(1, Math.ceil(duration * targetRate));

    const offline = new OfflineAudioContext(1, targetLength, targetRate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0);

    const rendered = await offline.startRendering();
    const samples = rendered.getChannelData(0);

    let peak = 0;
    for (let i = 0; i < samples.length; i += 1) {
      const abs = Math.abs(samples[i]);
      if (abs > peak) peak = abs;
    }

    // Amplifica voces bajas de laptop sin exagerar silencio puro
    const gain = peak > 0.002 ? Math.min(18, 0.72 / peak) : 1;

    const pcmBuffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(pcmBuffer);

    writeAscii(view, 0, "RIFF");
    view.setUint32(4, 36 + samples.length * 2, true);
    writeAscii(view, 8, "WAVE");
    writeAscii(view, 12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, targetRate, true);
    view.setUint32(28, targetRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeAscii(view, 36, "data");
    view.setUint32(40, samples.length * 2, true);

    let offset = 44;
    for (let i = 0; i < samples.length; i += 1) {
      const scaled = Math.max(-1, Math.min(1, samples[i] * gain));
      view.setInt16(offset, scaled < 0 ? scaled * 0x8000 : scaled * 0x7fff, true);
      offset += 2;
    }

    return {
      blob: new Blob([pcmBuffer], { type: "audio/wav" }),
      mimeType: "audio/wav",
      peak,
    };
  } catch {
    return { blob, mimeType: blob.type || "audio/webm", peak: 1 };
  } finally {
    ctx.close().catch(() => {});
  }
}

