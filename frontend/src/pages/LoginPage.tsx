import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Shield, Camera, Mic, CheckCircle, XCircle, Loader } from "lucide-react";
import { useFaceRecognition } from "../hooks/useFaceRecognition";

type Step     = "idle" | "face" | "voice" | "success" | "failed";
type AuthMode = "face" | "voice" | null;

export default function LoginPage() {
  const [step, setStep]         = useState<Step>("idle");
  const [authMode, setAuthMode] = useState<AuthMode>(null);
  const [message, setMessage]   = useState("Choose how to unlock");
  const [subMsg, setSubMsg]     = useState("");
  const [voiceAttempts, setVoiceAttempts] = useState(0);
  const [isRegistered, setIsRegistered]   = useState(false);
  const [modelsReady, setModelsReady]     = useState(false);

  const {
    videoRef, loadModels,
    startCamera, stopCamera,
    getFaceDescriptor, loadFaceDescriptor, compareFaces
  } = useFaceRecognition();

  const FACE_THRESHOLD     = 0.45;
  const MAX_FACE_ATTEMPTS  = 3;
  const MAX_VOICE_ATTEMPTS = 3;

  useEffect(() => {
    setIsRegistered(!!localStorage.getItem("biometric_registered"));
    loadModels().then(() => setModelsReady(true));
  }, []);

  // ── Face unlock ───────────────────────────────────────────────────────────
  const startFaceUnlock = async () => {
    if (!modelsReady) { setMessage("Face AI still loading..."); return; }
    setAuthMode("face");
    setStep("face");
    setMessage("Look at the camera with eyes open...");
    setSubMsg("Position your face in the center");

    const ok = await startCamera();
    if (!ok) { setStep("failed"); setMessage("Camera not found!"); return; }

    await delay(2000);
    const saved = loadFaceDescriptor();
    if (!saved) { stopCamera(); setStep("failed"); setMessage("No face registered!"); return; }

    let verified = false;
    let attempt  = 0;

    while (attempt < MAX_FACE_ATTEMPTS && !verified) {
      setMessage(`Scanning face... (${attempt + 1}/${MAX_FACE_ATTEMPTS})`);
      let best = 999;

      for (let i = 0; i < 5; i++) {
        const r = await getFaceDescriptor();
        if (!r.faceFound) { setSubMsg("No face detected. Move closer."); await delay(400); continue; }
        if (!r.eyesOpen)  { setSubMsg("Please open your eyes!"); await delay(400); continue; }
        if (r.descriptor) {
          const d = compareFaces(saved, r.descriptor);
          if (d < best) best = d;
        }
        await delay(300);
      }

      if (best <= FACE_THRESHOLD) {
        verified = true;
      } else {
        attempt++;
        setMessage(`Face not recognized! (${attempt}/${MAX_FACE_ATTEMPTS})`);
        setSubMsg("Make sure face is clearly visible");
        await delay(1500);
      }
    }

    stopCamera();
    if (verified) {
      unlockSuccess();
    } else {
      setStep("failed");
      setMessage("Face verification failed! Try voice instead.");
      setSubMsg("Click 'Use Voice' to switch");
    }
  };

  // ── Voice unlock ──────────────────────────────────────────────────────────
  const startVoiceUnlock = () => {
    setAuthMode("voice");
    setStep("voice");
    const pass = localStorage.getItem("voice_passphrase") || "open assistant";
    setMessage(`Say: "${pass}"`);
    setSubMsg("Speak clearly");
    setVoiceAttempts(0);
    let attempt = 0;

    const tryListen = () => {
      const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (!SR) { setStep("failed"); setMessage("Speech not supported in this browser."); return; }

      const r          = new SR();
      r.lang           = "en-IN";
      r.interimResults = false;
      r.maxAlternatives = 5;

      r.onresult = (e: any) => {
        const results  = Array.from({ length: e.results[0].length }, (_, i) =>
          e.results[0][i].transcript.toLowerCase().trim());
        const expected = pass.toLowerCase().trim();
        const matched  = results.some(h =>
          h.includes(expected) || expected.includes(h) || wordMatch(h, expected) >= 0.6);

        if (matched) {
          unlockSuccess();
        } else {
          attempt++;
          setVoiceAttempts(attempt);
          if (attempt < MAX_VOICE_ATTEMPTS) {
            setMessage(`Not clear! Say "${pass}" again. (${attempt + 1}/${MAX_VOICE_ATTEMPTS})`);
            setSubMsg(`I heard: "${results[0]}"`);
            setTimeout(tryListen, 1500);
          } else {
            setStep("failed");
            setMessage("Voice not recognized! Try face instead.");
          }
        }
      };

      r.onerror = () => {
        attempt++;
        setVoiceAttempts(attempt);
        if (attempt < MAX_VOICE_ATTEMPTS) {
          setMessage(`Could not hear. Try again. (${attempt + 1}/${MAX_VOICE_ATTEMPTS})`);
          setTimeout(tryListen, 1500);
        } else {
          setStep("failed");
          setMessage("Microphone error. Try face instead.");
        }
      };

      r.start();
    };

    tryListen();
  };

  const unlockSuccess = () => {
    setStep("success");
    setMessage(`Welcome ${localStorage.getItem("registered_name") || ""}! 🎉`);
    setSubMsg("Opening assistant...");
    setTimeout(() => window.location.href = "/dashboard", 1500);
  };

  const handleRetry = () => {
    setStep("idle");
    setAuthMode(null);
    setMessage("Choose how to unlock");
    setSubMsg("");
    setVoiceAttempts(0);
  };

  const wordMatch = (a: string, b: string) => {
    const aw = a.split(" "), bw = b.split(" ");
    return aw.filter(w => bw.includes(w) && w.length > 2).length / Math.max(aw.length, bw.length);
  };

  const delay = (ms: number) => new Promise(r => setTimeout(r, ms));

  return (
    <div className="min-h-screen bg-[#0f0f1a] flex items-center justify-center p-4">
      <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md">

        {/* Header */}
        <div className="text-center mb-6">
          <Shield className="w-14 h-14 text-purple-400 mx-auto mb-3" />
          <h1 className="text-2xl font-bold text-white">Accessibility Assistant</h1>
          <p className="text-gray-400 text-sm mt-1">Choose your unlock method</p>
          {!modelsReady && (
            <p className="text-purple-400 text-xs mt-1 flex items-center justify-center gap-1">
              <Loader className="w-3 h-3 animate-spin" /> Loading face AI...
            </p>
          )}
        </div>

        <div className="bg-[#1a1a2e] rounded-2xl p-6 border border-purple-900/40 shadow-2xl">

          {/* Camera feed */}
          <AnimatePresence>
            {step === "face" && (
              <motion.div initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mb-5 relative rounded-xl overflow-hidden border-2 border-purple-500/50 bg-black">
                <video ref={videoRef} autoPlay muted playsInline
                  className="w-full h-48 object-cover" />
                <motion.div
                  animate={{ y: [-80, 80, -80] }}
                  transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                  className="absolute inset-x-0 h-0.5 bg-purple-400/80" />
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-32 h-40 border-2 border-purple-400/40 rounded-full" />
                </div>
                <div className="absolute top-2 left-2 bg-red-600/90 text-white text-xs px-2 py-1 rounded-full flex items-center gap-1">
                  <span className="w-1.5 h-1.5 bg-white rounded-full animate-pulse" /> LIVE
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Voice animation */}
          <AnimatePresence>
            {step === "voice" && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="mb-5">
                <div className="flex justify-center items-center gap-1 h-16">
                  {[...Array(12)].map((_, i) => (
                    <motion.div key={i}
                      animate={{ scaleY: [0.2, 1.5, 0.2] }}
                      transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.08 }}
                      className="w-2 bg-purple-400 rounded-full" style={{ height: 40 }} />
                  ))}
                </div>
                {voiceAttempts > 0 && (
                  <div className="flex gap-1 mt-2">
                    {[1, 2, 3].map(i => (
                      <div key={i} className={`h-1 flex-1 rounded-full ${
                        i <= voiceAttempts ? "bg-red-400" : "bg-gray-700"}`} />
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Unlock method buttons — shown only on idle */}
          {step === "idle" && isRegistered && (
            <div className="grid grid-cols-2 gap-3 mb-5">
              <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                onClick={startFaceUnlock}
                disabled={!modelsReady}
                className={`p-4 rounded-xl border flex flex-col items-center gap-2 transition-all ${
                  modelsReady
                    ? "bg-teal-900/30 border-teal-500/40 text-teal-300 hover:bg-teal-800/40 cursor-pointer"
                    : "bg-gray-800/30 border-gray-700/40 text-gray-500 cursor-wait"}`}>
                <Camera className="w-8 h-8" />
                <span className="text-sm font-medium">Use Face</span>
                <span className="text-xs opacity-60">Look at camera</span>
              </motion.button>

              <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                onClick={startVoiceUnlock}
                className="p-4 rounded-xl border bg-purple-900/30 border-purple-500/40 text-purple-300 hover:bg-purple-800/40 cursor-pointer flex flex-col items-center gap-2 transition-all">
                <Mic className="w-8 h-8" />
                <span className="text-sm font-medium">Use Voice</span>
                <span className="text-xs opacity-60">Say passphrase</span>
              </motion.button>
            </div>
          )}

          {/* Not registered */}
          {step === "idle" && !isRegistered && (
            <div className="bg-orange-900/20 border border-orange-700/40 rounded-xl p-4 mb-5 text-center">
              <p className="text-orange-300 text-sm font-medium">Not registered yet!</p>
              <p className="text-orange-200/70 text-xs mt-1">Click Register below to set up face and voice.</p>
            </div>
          )}

          {/* Message box */}
          <motion.div key={message} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}
            className={`p-4 rounded-xl mb-4 text-center border ${
              step === "success" ? "bg-green-900/30 border-green-500/40 text-green-300"
              : step === "failed" ? "bg-red-900/30 border-red-500/40 text-red-300"
              : step === "face" || step === "voice" ? "bg-purple-900/20 border-purple-500/30 text-purple-200"
              : "bg-[#0f0f1a] border-gray-700/40 text-gray-300"}`}>
            {step === "success" && <CheckCircle className="w-5 h-5 mx-auto mb-1 text-green-400" />}
            {step === "failed"  && <XCircle className="w-5 h-5 mx-auto mb-1 text-red-400" />}
            {(step === "face" || step === "voice") && <Loader className="w-5 h-5 mx-auto mb-1 animate-spin text-purple-400" />}
            <p className="text-sm font-medium">{message}</p>
            {subMsg && <p className="text-xs mt-1 opacity-70">{subMsg}</p>}
          </motion.div>

          {/* Switch method button during failure */}
          {step === "failed" && (
            <div className="grid grid-cols-2 gap-3 mb-3">
              <button onClick={handleRetry}
                className="py-3 bg-red-700/50 hover:bg-red-600/50 text-red-200 text-sm font-medium rounded-xl transition-colors">
                🔄 Try Again
              </button>
              <button onClick={() => {
                handleRetry();
                setTimeout(() => authMode === "face" ? startVoiceUnlock() : startFaceUnlock(), 100);
              }}
                className="py-3 bg-purple-700/50 hover:bg-purple-600/50 text-purple-200 text-sm font-medium rounded-xl transition-colors">
                {authMode === "face" ? "🎙 Try Voice" : "📷 Try Face"}
              </button>
            </div>
          )}

          <div className="flex justify-between">
            <button onClick={() => window.location.href = "/register"}
              className="text-xs text-gray-500 hover:text-purple-400 transition-colors">
              {isRegistered ? "Re-register" : "First time? Register here"}
            </button>
            <button onClick={() => window.location.href = "/dashboard"}
              className="text-xs text-gray-500 hover:text-gray-300 transition-colors">
              Skip (Guest)
            </button>
          </div>
        </div>

        <p className="text-center text-gray-600 text-xs mt-4">
          Choose Face or Voice • Switch anytime • 3 attempts max
        </p>
      </motion.div>
    </div>
  );
}