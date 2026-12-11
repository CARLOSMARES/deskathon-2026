import { useCallback, useEffect, useRef, useState } from "react";
import { convertBlobToNormalizedWav } from "../utils/audioWav.js";

function getSpeechRecognitionCtor() {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function getPreferredAudioMimeType() {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

/**
 * Hook de voz universal para usuarios no técnicos:
 * - Graba con MediaRecorder + autoGainControl, mide nivel de micrófono en vivo
 *   y convierte a WAV PCM 16kHz normalizado antes de enviarlo a Gemini.
 * - Incluye respaldo local con Web Speech API si no hay backend activo.
 * - Incluye respuesta hablada (SpeechSynthesis) en español.
 */
export function useVoiceAssistant({ onFinalTranscript, onAudioCaptured, preferBackendAudio = true }) {
  const recognitionRef = useRef(null);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const meterCtxRef = useRef(null);
  const meterFrameRef = useRef(null);
  const autoStopTimerRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const hasVoiceActivityRef = useRef(false);
  const discardNextRef = useRef(false);
  const sessionRef = useRef(0);

  const onFinalRef = useRef(onFinalTranscript);
  onFinalRef.current = onFinalTranscript;
  const onAudioRef = useRef(onAudioCaptured);
  onAudioRef.current = onAudioCaptured;

  const isMediaRecorderSupported =
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== "undefined";
  const isSpeechApiSupported = Boolean(getSpeechRecognitionCtor());
  const isRecognitionSupported = isMediaRecorderSupported || isSpeechApiSupported;
  const isSynthesisSupported = typeof window !== "undefined" && "speechSynthesis" in window;

  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceOutputEnabled, setVoiceOutputEnabled] = useState(true);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [audioLevel, setAudioLevel] = useState(0);
  const [voiceError, setVoiceError] = useState("");

  const cleanupMediaStream = useCallback(() => {
    if (autoStopTimerRef.current) {
      clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (meterFrameRef.current) {
      cancelAnimationFrame(meterFrameRef.current);
      meterFrameRef.current = null;
    }
    if (meterCtxRef.current) {
      meterCtxRef.current.close().catch(() => {});
      meterCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore cleanup error
        }
      }
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore cleanup error
        }
      }
      cleanupMediaStream();
      if (isSynthesisSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [cleanupMediaStream, isSynthesisSupported]);

  const stopSpeaking = useCallback(() => {
    if (!isSynthesisSupported) return;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  }, [isSynthesisSupported]);

  const speak = useCallback(
    (text, force = false) => {
      if (!isSynthesisSupported || !text) return;
      if (!voiceOutputEnabled && !force) return;

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "es-MX";
      utterance.rate = 1.02;

      const voices = window.speechSynthesis.getVoices();
      const spanishVoice = voices.find((v) => v.lang.toLowerCase().startsWith("es"));
      if (spanishVoice) {
        utterance.voice = spanishVoice;
      }

      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);

      window.speechSynthesis.speak(utterance);
    },
    [isSynthesisSupported, voiceOutputEnabled],
  );

  const stopListening = useCallback((discard = false) => {
    discardNextRef.current = discard;
    if (discard && recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore abort error
      }
    } else if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop error
      }
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore stop error
      }
    }
    setIsListening(false);
  }, []);

  const cancelListening = useCallback(() => {
    sessionRef.current += 1;
    stopListening(true);
  }, [stopListening]);

  const startAudioRecording = useCallback(async () => {
    discardNextRef.current = false;
    hasVoiceActivityRef.current = false;
    const session = ++sessionRef.current;
    stopSpeaking();
    setVoiceError("");
    setInterimTranscript("Habla ahora; buscaré automáticamente después de 5 segundos de silencio.");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      // El usuario pudo cancelar mientras esperábamos el permiso del micrófono.
      if (session !== sessionRef.current || discardNextRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        discardNextRef.current = false;
        return;
      }

      // Medidor visual en vivo para confirmar que el micrófono capta sonido
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        const meterCtx = new AudioCtx();
        meterCtxRef.current = meterCtx;
        const sourceNode = meterCtx.createMediaStreamSource(stream);
        const analyser = meterCtx.createAnalyser();
        analyser.fftSize = 256;
        sourceNode.connect(analyser);
        const dataArray = new Uint8Array(analyser.frequencyBinCount);

        const updateMeter = () => {
          analyser.getByteTimeDomainData(dataArray);
          let maxDev = 0;
          for (let i = 0; i < dataArray.length; i += 1) {
            const dev = Math.abs(dataArray[i] - 128);
            if (dev > maxDev) maxDev = dev;
          }
          setAudioLevel(Math.min(100, Math.round((maxDev / 64) * 100)));

          if (maxDev >= 5) {
            hasVoiceActivityRef.current = true;
            if (silenceTimerRef.current) {
              clearTimeout(silenceTimerRef.current);
              silenceTimerRef.current = null;
            }
          } else if (hasVoiceActivityRef.current && !silenceTimerRef.current) {
            silenceTimerRef.current = setTimeout(() => {
              silenceTimerRef.current = null;
              if (recorderRef.current?.state === "recording") {
                recorderRef.current.stop();
              }
            }, 5000);
          }

          meterFrameRef.current = requestAnimationFrame(updateMeter);
        };
        updateMeter();
      }

      const mimeType = getPreferredAudioMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const chunks = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      recorder.onstop = async () => {
        setIsListening(false);
        setInterimTranscript("");
        cleanupMediaStream();

        if (discardNextRef.current) {
          discardNextRef.current = false;
          return;
        }

        const resolvedMime = recorder.mimeType || mimeType || "audio/webm";
        const rawBlob = new Blob(chunks, { type: resolvedMime });
        if (rawBlob.size < 400) {
          setVoiceError("La grabación fue muy corta. Mantén unos segundos mientras hablas.");
          return;
        }

        const normalized = await convertBlobToNormalizedWav(rawBlob);
        if (normalized.peak < 0.001) {
          setVoiceError(
            "Tu micrófono no captó sonido (nivel 0). Revisa que no esté silenciado en el sistema o elige el micrófono correcto en tu navegador.",
          );
          return;
        }

        if (onAudioRef.current) {
          onAudioRef.current(normalized.blob, normalized.mimeType);
        }
      };

      recorder.onerror = () => {
        discardNextRef.current = false;
        setIsListening(false);
        setInterimTranscript("");
        cleanupMediaStream();
        setVoiceError("Ocurrió un error al grabar audio. Revisa los permisos del micrófono.");
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setIsListening(true);

      autoStopTimerRef.current = setTimeout(() => {
        if (recorderRef.current && recorderRef.current.state === "recording") {
          recorderRef.current.stop();
        }
      }, 14000);
    } catch {
      discardNextRef.current = false;
      cleanupMediaStream();
      setIsListening(false);
      setInterimTranscript("");
      setVoiceError("No pudimos acceder al micrófono. Permite el acceso o escribe tu búsqueda abajo.");
    }
  }, [cleanupMediaStream, stopSpeaking]);

  const startBrowserSpeech = useCallback(() => {
    discardNextRef.current = false;
    const SpeechRecognition = getSpeechRecognitionCtor();
    if (!SpeechRecognition) {
      setVoiceError("Tu navegador no admite micrófono directo. Escribe o toca una sugerencia abajo.");
      return;
    }

    stopSpeaking();
    setVoiceError("");
    setInterimTranscript("");

    const recognition = new SpeechRecognition();
    recognition.lang = "es-MX";
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;

    let finalText = "";

    recognition.onstart = () => setIsListening(true);

    recognition.onresult = (event) => {
      if (discardNextRef.current) return;
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) {
          finalText += result[0].transcript;
        } else {
          interim += result[0].transcript;
        }
      }
      setInterimTranscript(finalText || interim);
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      if (event.error === "not-allowed") {
        setVoiceError("Permiso de micrófono denegado. Puedes escribir tu pregunta o usar los botones rápidos.");
      } else if (event.error === "no-speech") {
        setVoiceError("No alcancé a escucharte. Intenta hablar de nuevo o escribe lo que buscas.");
      } else if (event.error !== "aborted") {
        setVoiceError("El reconocimiento del navegador falló. Intenta escribir o activar el backend Flask.");
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      if (discardNextRef.current) {
        discardNextRef.current = false;
        setInterimTranscript("");
        return;
      }
      const cleaned = finalText.trim();
      setInterimTranscript("");
      if (cleaned && onFinalRef.current) {
        onFinalRef.current(cleaned);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceError("No se pudo iniciar el micrófono. Intenta nuevamente.");
    }
  }, [stopSpeaking]);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
      return;
    }

    if (preferBackendAudio && isMediaRecorderSupported) {
      startAudioRecording();
    } else if (isSpeechApiSupported) {
      startBrowserSpeech();
    } else if (isMediaRecorderSupported) {
      startAudioRecording();
    } else {
      setVoiceError("Tu navegador no admite micrófono. Escribe o toca una sugerencia abajo.");
    }
  }, [
    isListening,
    isMediaRecorderSupported,
    isSpeechApiSupported,
    preferBackendAudio,
    startAudioRecording,
    startBrowserSpeech,
    stopListening,
  ]);

  return {
    isRecognitionSupported,
    isSynthesisSupported,
    isListening,
    isSpeaking,
    audioLevel,
    voiceOutputEnabled,
    setVoiceOutputEnabled,
    interimTranscript,
    voiceError,
    setVoiceError,
    toggleListening,
    cancelListening,
    speak,
    stopSpeaking,
  };
}
