import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Camera, Mic, CheckCircle, ArrowRight, AlertTriangle, Loader } from "lucide-react";
import { useFaceRecognition } from "../hooks/useFaceRecognition";

export default function RegisterPage() {
  const [name, setName]             = useState("");
  const [passphrase, setPassphrase] = useState("open assistant");
  const [faceOk, setFaceOk]         = useState(false);
  const [voiceOk, setVoiceOk]       = useState(false);
  const [status, setStatus]         = useState("");
  const [statusType, setStatusType] = useState<"info"|"success"|"error">("info");
  const [loading, setLoading]       = useState(false);
  const [modelsReady, setModelsReady] = useState(false);
  const [voiceCount, setVoiceCount] = useState(0);

  const {
    videoRef, loadModels,
    startCamera, stopCamera,
    getFaceDescriptor, saveFaceDescriptor
  } = useFaceRecognition();

  useEffect(() => {
    showStatus("Loading face AI models...", "info");
    loadModels().then(() => {
      setModelsReady(true);
      showStatus("Ready! Fill in your name and register.", "info");
    });
  }, []);

  const showStatus = (msg: string, type: "info"|"success"|"error" = "info") => {
    setStatus(msg);
    setStatusType(type);
  };

  // ── Register face ─────────────────────────────────────────────────────────
  const registerFace = async () => {
    if (!name.trim())    { showStatus("Please enter your name!", "error"); return; }
    if (!modelsReady)    { showStatus("AI models still loading...", "error"); return; }

    setLoading(true);
    showStatus("Starting camera...", "info");

    const ok = await startCamera();
    if (!ok) { showStatus("Camera not found!", "error"); setLoading(false); return; }

    await delay(2000); // let camera warm up
    showStatus("Look straight at the camera with eyes OPEN...", "info");
    await delay(1500);

    let attempts    = 0;
    let descriptor  = null;
    let eyesOpen    = false;
    let faceFound   = false;

    // Try up to 10 times to get a good face with eyes open
    while (attempts < 10) {
      const result = await getFaceDescriptor();
      faceFound    = result.faceFound;
      eyesOpen     = result.eyesOpen;
      descriptor   = result.descriptor;

      if (!faceFound) {
        showStatus(`No face detected. Look at the camera... (${attempts + 1}/10)`, "error");
      } else if (!eyesOpen) {
        showStatus("Eyes closed! Please open your eyes wide.", "error");
      } else if (descriptor) {
        break; // success
      }

      attempts++;
      await delay(800);
    }

    stopCamera();

    if (!faceFound) {
      showStatus("No face detected after 10 attempts. Try better lighting.", "error");
      setLoading(false);
      return;
    }

    if (!eyesOpen) {
      showStatus("Could not detect open eyes. Please try again.", "error");
      setLoading(false);
      return;
    }

    if (!descriptor) {
      showStatus("Could not read face data. Please try again.", "error");
      setLoading(false);
      return;
    }

    saveFaceDescriptor(descriptor, name);
    setFaceOk(true);
    showStatus(`Face registered for ${name}!`, "success");
    setLoading(false);
  };

  // ── Register voice (3 confirmations) ─────────────────────────────────────
  const registerVoice = async () => {
    if (!faceOk)          { showStatus("Register face first!", "error"); return; }
    if (!passphrase.trim()) { showStatus("Enter a passphrase!", "error"); return; }

    setLoading(true);
    let confirmed = 0;
    const needed  = 3;

    while (confirmed < needed) {
      showStatus(`Say "${passphrase}" clearly (${confirmed + 1}/${needed})...`, "info");
      const heard = await listenOnce();

      if (!heard) {
        showStatus("Could not hear you. Try again.", "error");
        await delay(1000);
        continue;
      }

      const match =
        heard.toLowerCase().includes(passphrase.toLowerCase()) ||
        passphrase.toLowerCase().includes(heard.toLowerCase());

      if (match) {
        confirmed++;
        setVoiceCount(confirmed);
        showStatus(`Confirmed ${confirmed}/${needed}! ${confirmed < needed ? "Say it again." : ""}`, "success");
        await delay(800);
      } else {
        showStatus(`Heard: "${heard}". Did not match. Say "${passphrase}" clearly.`, "error");
        await delay(1200);
      }
    }

    localStorage.setItem("voice_passphrase", passphrase.toLowerCase());
    setVoiceOk(true);
    showStatus("Voice passphrase confirmed 3 times and saved!", "success");
    setLoading(false);
  };

  const listenOnce = (): Promise<string> => new Promise(resolve => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { resolve(""); return; }
    const r          = new SR();
    r.lang           = "en-IN";
    r.interimResults = false;
    r.maxAlternatives = 3;
    r.onresult       = (e: any) => resolve(e.results[0][0].transcript);
    r.onerror        = () => resolve("");
    r.start();
    setTimeout(() => resolve(""), 8000);
  });

  const handleDone = () => {
    if (!faceOk)  { showStatus("Register face first!", "error"); return; }
    if (!voiceOk) { showStatus("Register voice first!", "error"); return; }
    localStorage.setItem("biometric_registered", "true");
    showStatus("Registration complete! Redirecting to login...", "success");
    setTimeout(() => window.location.href = "/", 1500);
  };

  const delay = (ms: number) => new Promise(r => setTimeout(r, ms));

  return (
    <div className="min-h-screen bg-[#0f0f1a] flex items-center justify-center p-4">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md bg-[#1a1a2e] rounded-2xl p-6 border border-purple-900/40">

        <h1 className="text-xl font-bold text-white mb-1">First Time Setup</h1>
        <p className="text-gray-400 text-sm mb-4">Register face + voice to use the assistant</p>

        {/* Rules */}
        <div className="bg-orange-900/20 border border-orange-700/40 rounded-xl p-3 mb-5">
          <p className="text-orange-300 text-xs font-semibold mb-1">Security Rules:</p>
          <ul className="text-orange-200/80 text-xs space-y-1">
            <li>• Eyes must be open during face scan</li>
            <li>• Say passphrase 3 times to confirm voice</li>
            <li>• Both are required — no skipping</li>
          </ul>
        </div>

        {/* AI Model status */}
        <div className={`flex items-center gap-2 p-2 rounded-lg mb-4 text-xs ${
          modelsReady ? "bg-green-900/20 text-green-400" : "bg-purple-900/20 text-purple-400"}`}>
          {modelsReady
            ? <CheckCircle className="w-4 h-4" />
            : <Loader className="w-4 h-4 animate-spin" />}
          {modelsReady ? "Face AI models loaded" : "Loading face AI models..."}
        </div>

        {/* Name */}
        <label className="text-gray-400 text-sm mb-1 block">Your Name</label>
        <input value={name} onChange={e => setName(e.target.value)}
          placeholder="Enter your name"
          className="w-full bg-[#0f0f1a] text-white border border-purple-900/40 rounded-xl px-4 py-3 text-sm mb-5 focus:outline-none focus:border-purple-500" />

        {/* Face */}
        <div className="mb-4">
          <p className="text-gray-400 text-sm font-medium mb-2">
            Step 1 — Face Registration
            {faceOk && <span className="ml-2 text-green-400 text-xs">✓ Done</span>}
          </p>
          <div className="relative rounded-xl overflow-hidden border border-purple-900/40 bg-black mb-3" style={{ height: 160 }}>
            <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="w-28 h-36 border-2 border-dashed border-purple-400/50 rounded-full" />
            </div>
          </div>
          <button onClick={registerFace}
            disabled={loading || faceOk || !modelsReady}
            className={`w-full py-3 rounded-xl flex items-center justify-center gap-2 text-sm font-medium transition-all ${
              faceOk ? "bg-green-800/40 text-green-300 border border-green-500/40 cursor-not-allowed"
              : loading ? "bg-gray-800 text-gray-400 cursor-wait"
              : "bg-teal-900/40 text-teal-300 hover:bg-teal-800 border border-teal-700/40 cursor-pointer"}`}>
            {loading && !voiceOk ? <Loader className="w-4 h-4 animate-spin" />
              : faceOk ? <CheckCircle className="w-4 h-4" />
              : <Camera className="w-4 h-4" />}
            {faceOk ? "Face Registered ✓" : loading ? "Scanning..." : "Capture My Face"}
          </button>
        </div>

        {/* Voice */}
        <div className="mb-5">
          <p className="text-gray-400 text-sm font-medium mb-2">
            Step 2 — Voice Passphrase
            {voiceOk && <span className="ml-2 text-green-400 text-xs">✓ Done (3/3)</span>}
          </p>
          <input value={passphrase} onChange={e => setPassphrase(e.target.value)}
            disabled={voiceOk}
            className="w-full bg-[#0f0f1a] text-white border border-purple-900/40 rounded-xl px-4 py-3 text-sm mb-2 focus:outline-none focus:border-purple-500" />
          {voiceCount > 0 && !voiceOk && (
            <div className="flex gap-1 mb-2">
              {[1,2,3].map(i => (
                <div key={i} className={`h-1.5 flex-1 rounded-full ${i <= voiceCount ? "bg-green-400" : "bg-gray-700"}`} />
              ))}
            </div>
          )}
          <button onClick={registerVoice}
            disabled={loading || voiceOk || !faceOk}
            className={`w-full py-3 rounded-xl flex items-center justify-center gap-2 text-sm font-medium transition-all ${
              voiceOk ? "bg-green-800/40 text-green-300 border border-green-500/40 cursor-not-allowed"
              : !faceOk ? "bg-gray-800 text-gray-500 cursor-not-allowed"
              : loading ? "bg-gray-800 text-gray-400 cursor-wait"
              : "bg-purple-900/40 text-purple-300 hover:bg-purple-800 border border-purple-700/40 cursor-pointer"}`}>
            {voiceOk ? <CheckCircle className="w-4 h-4" />
              : loading ? <Loader className="w-4 h-4 animate-spin" />
              : <Mic className="w-4 h-4" />}
            {voiceOk ? "Voice Confirmed (3/3)"
              : !faceOk ? "Register Face First"
              : loading ? "Listening..."
              : "Record Passphrase (3x)"}
          </button>
        </div>

        {/* Status */}
        {status && (
          <div className={`p-3 rounded-xl mb-4 flex items-start gap-2 border text-sm ${
            statusType === "success" ? "bg-green-900/20 border-green-700/40 text-green-300"
            : statusType === "error" ? "bg-red-900/20 border-red-700/40 text-red-300"
            : "bg-purple-900/20 border-purple-700/40 text-purple-200"}`}>
            {statusType === "error" && <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
            {statusType === "success" && <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" />}
            {status}
          </div>
        )}

        {/* Done */}
        <button onClick={handleDone} disabled={!faceOk || !voiceOk}
          className={`w-full py-3.5 font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors ${
            faceOk && voiceOk
              ? "bg-purple-600 hover:bg-purple-500 text-white cursor-pointer"
              : "bg-gray-800 text-gray-500 cursor-not-allowed"}`}>
          Complete Registration <ArrowRight className="w-4 h-4" />
        </button>
      </motion.div>
    </div>
  );
}