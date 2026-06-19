import { useState, useCallback, useRef } from "react";

const GROQ_KEY = import.meta.env.VITE_GROQ_KEY;

export function useSpeech() {
  const [listening,  setListening]  = useState(false);
  const [transcript, setTranscript] = useState("");
  const mediaRef     = useRef<MediaRecorder | null>(null);
  const chunksRef    = useRef<Blob[]>([]);
  const streamRef    = useRef<MediaStream | null>(null);
  const silenceRef   = useRef<any>(null);
  const listeningRef = useRef(false);
  const isSpeaking   = useRef(false);

  // ── Best TTS voice ─────────────────────────────────────────────────────
  const speak = useCallback((text: string, onDone?: () => void) => {
    window.speechSynthesis.cancel();
    isSpeaking.current = true;

    const clean = text
      .replace(/[\u{1F300}-\u{1FFFF}]/gu, "")
      .replace(/[*#•`\[\]]/g, "")
      .replace(/\n+/g, ". ")
      .substring(0, 500)
      .trim();

    if (!clean) {
      isSpeaking.current = false;
      onDone?.();
      return;
    }

    const doSpeak = (voices: SpeechSynthesisVoice[]) => {
      const utt  = new SpeechSynthesisUtterance(clean);
      utt.lang   = "en-IN";
      utt.rate   = 1.05;
      utt.pitch  = 1.0;
      utt.volume = 1;

      const best = voices.find(v =>
        v.name.includes("Google UK English Female") ||
        v.name.includes("Microsoft Zira")           ||
        v.name.includes("Google US English")
      ) || voices.find(v => v.lang.startsWith("en"));
      if (best) utt.voice = best;

      utt.onend = () => {
        isSpeaking.current = false;
        onDone?.();
      };
      utt.onerror = () => {
        isSpeaking.current = false;
        onDone?.();
      };
      window.speechSynthesis.speak(utt);
    };

    const v = window.speechSynthesis.getVoices();
    if (v.length > 0) {
      doSpeak(v);
    } else {
      window.speechSynthesis.addEventListener(
        "voiceschanged",
        () => doSpeak(window.speechSynthesis.getVoices()),
        { once: true }
      );
    }
  }, []);

  // ── Groq Whisper transcription ─────────────────────────────────────────
  const transcribe = useCallback(async (blob: Blob): Promise<string> => {
    try {
      const form = new FormData();
      form.append("file", blob, "audio.webm");
      form.append("model", "whisper-large-v3");
      form.append("language", "en");
      form.append("response_format", "json");
      form.append("temperature", "0");          // deterministic
      form.append("prompt",
        "Accessibility assistant commands: WhatsApp, YouTube, Gmail, Chrome, " +
        "send message, call, screenshot, battery, open, play, search."
      );

      const res  = await fetch(
        "https://api.groq.com/openai/v1/audio/transcriptions",
        { method:"POST", headers:{ "Authorization":`Bearer ${GROQ_KEY}` }, body:form }
      );
      if (!res.ok) return "";
      const data = await res.json();
      const text = (data.text || "").trim();

      // Filter noise / too short
      if (text.length < 3)  return "";
      if (/^[.,!? ]+$/.test(text)) return "";

      return text;
    } catch {
      return "";
    }
  }, []);

  // ── One-shot: click mic → speak → result ──────────────────────────────
  const startListening = useCallback(async () => {
    // Toggle off
    if (listeningRef.current) {
      listeningRef.current = false;
      setListening(false);
      clearTimeout(silenceRef.current);
      mediaRef.current?.stop();
      streamRef.current?.getTracks().forEach(t => t.stop());
      setTranscript("");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation:   true,   // remove echo
          noiseSuppression:   true,   // remove background noise
          autoGainControl:    true,   // normalize volume
          sampleRate:         16000,  // Whisper optimal
          channelCount:       1       // mono
        }
      });
      streamRef.current  = stream;
      listeningRef.current = true;
      setListening(true);
      setTranscript("");
      chunksRef.current = [];

      const recorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : "audio/webm"
      });
      mediaRef.current = recorder;

      recorder.ondataavailable = e => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        listeningRef.current = false;
        setListening(false);

        if (chunksRef.current.length === 0) return;
        const blob = new Blob(chunksRef.current, { type:"audio/webm" });
        chunksRef.current = [];
        if (blob.size < 2000) return; // too short = noise

        const text = await transcribe(blob);
        if (text) setTranscript(text);
      };

      recorder.start(100);

      // Auto stop after 8s max
      silenceRef.current = setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 8000);

    } catch (err) {
      listeningRef.current = false;
      setListening(false);
      console.error("Mic error:", err);
    }
  }, [transcribe]);

  const stopListening = useCallback(() => {
    listeningRef.current = false;
    setListening(false);
    clearTimeout(silenceRef.current);
    if (mediaRef.current?.state === "recording") mediaRef.current.stop();
    streamRef.current?.getTracks().forEach(t => t.stop());
    setTranscript("");
  }, []);

  // ── Continuous listening for Jarvis mode ───────────────────────────────
  const startContinuousListening = useCallback((
    onResult:   (text: string) => void,
    shouldStop: () => boolean
  ) => {
    let active    = true;
    let isRunning = false;

    const listenCycle = async () => {
      if (!active || shouldStop() || isRunning) return;
      isRunning = true;

      try {
        // Don't listen while AI is speaking
        if (isSpeaking.current) {
          isRunning = false;
          if (active && !shouldStop()) setTimeout(listenCycle, 200);
          return;
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl:  true,
            sampleRate:       16000,
            channelCount:     1
          }
        });

        const chunks: Blob[] = [];
        const recorder = new MediaRecorder(stream, {
          mimeType: MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
            ? "audio/webm;codecs=opus"
            : "audio/webm"
        });

        recorder.ondataavailable = e => {
          if (e.data.size > 0) chunks.push(e.data);
        };

        recorder.onstop = async () => {
          stream.getTracks().forEach(t => t.stop());
          isRunning = false;

          if (!active || shouldStop()) return;

          // Don't process if AI is speaking
          if (isSpeaking.current) {
            setTimeout(listenCycle, 300);
            return;
          }

          if (chunks.length === 0) {
            setTimeout(listenCycle, 300);
            return;
          }

          const blob = new Blob(chunks, { type:"audio/webm" });
          if (blob.size < 2000) {
            // Too short — probably silence/noise
            setTimeout(listenCycle, 300);
            return;
          }

          const text = await transcribe(blob);
          if (text && active && !shouldStop() && !isSpeaking.current) {
            onResult(text);
          } else {
            if (active && !shouldStop()) setTimeout(listenCycle, 300);
          }
        };

        recorder.start();

        // Record for 4 seconds then process
        setTimeout(() => {
          if (recorder.state === "recording") recorder.stop();
        }, 4000);

      } catch {
        isRunning = false;
        if (active && !shouldStop()) setTimeout(listenCycle, 1000);
      }
    };

    listenCycle();
    return () => { active = false; };
  }, [transcribe]);

  return {
    listening,
    transcript,
    isSpeaking,
    startListening,
    stopListening,
    startContinuousListening,
    speak
  };
}