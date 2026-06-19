import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { FileText, Send, Check, X } from "lucide-react";
import {
  autoSendFile,
  autoSendFileWhatsApp,
  searchFile
} from "../services/fileService";

interface Props {
  fileName:    string;
  email?:      string;
  phone?:      string;
  contact?:    string;
  platform:    "email" | "whatsapp";
  onClose:     () => void;
  onDone:      (result: string) => void;
}

type Step = "searching" | "confirm" | "sending" | "done" | "error";

export default function AutoFileSend({
  fileName, email, phone, contact, platform, onClose, onDone
}: Props) {
  const [step, setStep]           = useState<Step>("searching");
  const [statusMsg, setStatusMsg] = useState("Searching all drives...");
  const [result, setResult]       = useState("");
  const [countdown, setCountdown] = useState(5);
  const [listening, setListening] = useState(false);
  const [foundFile, setFoundFile] = useState<any>(null);

  const timerRef       = useRef<any>(null);
  const recognitionRef = useRef<any>(null);
  const sentRef        = useRef(false);

  const speak = (text: string) => {
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(
      text.replace(/[✅❌📁🔍]/g, "").trim()
    );
    utt.lang = "en-IN";
    utt.rate = 1.0;
    window.speechSynthesis.speak(utt);
  };

  useEffect(() => {
    startSearch();
    return () => {
      clearInterval(timerRef.current);
      recognitionRef.current?.stop();
      window.speechSynthesis.cancel();
    };
  }, []);

  const startSearch = async () => {
    setStep("searching");
    speak(`Searching all drives for ${fileName}.`);

    const found = await searchFile(fileName);

    if (!found) {
      setStep("error");
      const msg = `Could not find "${fileName}" on any drive.\n\nMake sure the file exists on your PC.`;
      setResult(msg);
      speak(`Could not find ${fileName} on your PC.`);
      return;
    }

    setFoundFile(found);
    setStep("confirm");

    const target = platform === "whatsapp"
      ? `${contact || phone}`
      : email;

    speak(
      `Found ${found.name}. ` +
      `Sending to ${target} via ${platform}. ` +
      `Say send to confirm or cancel to stop. Auto sending in 5 seconds.`
    );

    startVoiceListener();
    startCountdown();
  };

  const startCountdown = () => {
    setCountdown(5);
    timerRef.current = setInterval(() => {
      setCountdown(c => {
        if (c <= 1) { clearInterval(timerRef.current); handleSend(); return 0; }
        return c - 1;
      });
    }, 1000);
  };

  const startVoiceListener = () => {
    const SR = (window as any).SpeechRecognition ||
               (window as any).webkitSpeechRecognition;
    if (!SR) return;
    const r = new SR();
    r.lang            = "en-IN";
    r.continuous      = true;
    r.interimResults  = false;
    r.onresult = (e: any) => {
      const t = e.results[e.results.length-1][0].transcript.toLowerCase();
      if (t.includes("cancel") || t.includes("stop") || t.includes("no")) {
        r.stop(); handleCancel();
      } else if (t.includes("send") || t.includes("yes") || t.includes("ok")) {
        r.stop(); handleSend();
      }
    };
    r.onerror = () => { };
    r.onend   = () => setListening(false);
    recognitionRef.current = r;
    setListening(true);
    try { r.start(); } catch { }
  };

  const handleSend = async () => {
    if (sentRef.current) return;
    sentRef.current = true;
    clearInterval(timerRef.current);
    recognitionRef.current?.stop();
    window.speechSynthesis.cancel();
    setStep("sending");
    speak("Sending file now. Please wait.");

    let res;
    if (platform === "whatsapp") {
      res = await autoSendFileWhatsApp(
        fileName, contact || "", phone || "",
        msg => setStatusMsg(msg)
      );
    } else {
      res = await autoSendFile(
        fileName, email || "",
        msg => setStatusMsg(msg)
      );
    }

    setResult(res.message);
    if (res.success) {
      setStep("done");
      speak(res.message);
      setTimeout(() => onDone(res.message), 3000);
    } else {
      setStep("error");
      speak(res.message);
    }
  };

  const handleCancel = () => {
    clearInterval(timerRef.current);
    recognitionRef.current?.stop();
    window.speechSynthesis.cancel();
    speak("Cancelled.");
    setTimeout(onClose, 500);
  };

  const target = platform === "whatsapp"
    ? (contact || phone || "WhatsApp")
    : (email || "Email");

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50"
    >
      <motion.div
        initial={{ scale: 0.85, y: 20 }} animate={{ scale: 1, y: 0 }}
        className="bg-[#1a1a2e] border border-purple-900/40 rounded-3xl p-6 w-full max-w-sm shadow-2xl"
      >

        {/* Searching */}
        {step === "searching" && (
          <div className="flex flex-col items-center py-8 gap-4">
            <motion.div animate={{ rotate: 360 }}
              transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
              className="w-16 h-16 rounded-full border-4 border-purple-500 border-t-transparent" />
            <p className="text-white font-bold text-lg">Searching all drives...</p>
            <p className="text-gray-400 text-sm text-center">
              Looking for "{fileName}"<br/>
              Checking C:, D:, Downloads, Documents...
            </p>
          </div>
        )}

        {/* Confirm */}
        {step === "confirm" && foundFile && (
          <>
            <div className="flex items-center gap-3 mb-4">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                platform === "whatsapp" ? "bg-green-600" : "bg-blue-600"
              }`}>
                <FileText className="w-6 h-6 text-white" />
              </div>
              <div className="flex-1">
                <h3 className="text-white font-bold">File Found!</h3>
                <p className="text-gray-400 text-xs">
                  Sending via {platform === "whatsapp" ? "WhatsApp" : "Gmail"}
                </p>
              </div>
              {listening && (
                <div className="flex items-end gap-0.5">
                  {[0,1,2].map(i => (
                    <motion.div key={i}
                      animate={{ scaleY: [0.3, 1, 0.3] }}
                      transition={{ duration: 0.5, repeat: Infinity, delay: i * 0.15 }}
                      className="w-1 bg-green-400 rounded-full" style={{ height: 14 }} />
                  ))}
                </div>
              )}
            </div>

            <div className="bg-[#0f0f1a] rounded-xl p-4 mb-4 space-y-2">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-400 shrink-0" />
                <p className="text-white text-sm font-medium truncate">
                  {foundFile.name}
                </p>
              </div>
              <p className="text-gray-500 text-xs">
                Size: {foundFile.size}
              </p>
              <p className="text-gray-500 text-xs truncate">
                Found in: {foundFile.folder}
              </p>
              <div className="border-t border-gray-800 pt-2">
                <p className="text-gray-400 text-xs">
                  To: <span className="text-white">{target}</span>
                </p>
                <p className="text-gray-400 text-xs">
                  Via: <span className={`font-medium ${
                    platform === "whatsapp" ? "text-green-400" : "text-blue-400"
                  }`}>
                    {platform === "whatsapp" ? "WhatsApp" : "Gmail"}
                  </span>
                </p>
              </div>
            </div>

            <div className="mb-5">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-gray-500 text-xs">Auto sending in</span>
                <span className="text-purple-400 text-sm font-bold">{countdown}s</span>
              </div>
              <div className="w-full bg-gray-800 rounded-full h-2">
                <motion.div
                  className={`h-2 rounded-full ${
                    platform === "whatsapp" ? "bg-green-500" : "bg-blue-500"
                  }`}
                  initial={{ width: "100%" }}
                  animate={{ width: `${(countdown / 5) * 100}%` }}
                  transition={{ duration: 0.9 }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <motion.button whileTap={{ scale: 0.95 }} onClick={handleCancel}
                className="py-4 bg-red-900/40 hover:bg-red-800/50 text-red-300 rounded-2xl font-semibold flex items-center justify-center gap-2 border border-red-800/40 transition-colors">
                <X className="w-5 h-5" /> Cancel
              </motion.button>
              <motion.button whileTap={{ scale: 0.95 }} onClick={handleSend}
                className={`py-4 text-white rounded-2xl font-semibold flex items-center justify-center gap-2 transition-colors ${
                  platform === "whatsapp"
                    ? "bg-green-600 hover:bg-green-500"
                    : "bg-blue-600 hover:bg-blue-500"
                }`}>
                <Send className="w-5 h-5" /> Send Now
              </motion.button>
            </div>
            <p className="text-center text-gray-600 text-xs mt-3">
              Say "send" or "cancel" — no clicking needed
            </p>
          </>
        )}

        {/* Sending */}
        {step === "sending" && (
          <div className="flex flex-col items-center py-8 gap-4">
            <motion.div animate={{ rotate: 360 }}
              transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
              className="w-16 h-16 rounded-full border-4 border-green-500 border-t-transparent" />
            <p className="text-white font-bold text-lg">Sending...</p>
            <p className="text-gray-400 text-sm text-center">{statusMsg}</p>
          </div>
        )}

        {/* Done */}
        {step === "done" && (
          <div className="flex flex-col items-center py-8 gap-4">
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 200 }}
              className="w-24 h-24 rounded-full bg-green-600 flex items-center justify-center shadow-2xl shadow-green-500/30">
              <Check className="w-12 h-12 text-white" />
            </motion.div>
            <h3 className="text-white font-bold text-2xl">Done!</h3>
            <p className="text-gray-300 text-sm text-center leading-relaxed">
              {result}
            </p>
          </div>
        )}

        {/* Error */}
        {step === "error" && (
          <div className="flex flex-col items-center py-8 gap-4">
            <div className="w-20 h-20 rounded-full bg-red-600/30 border-2 border-red-500 flex items-center justify-center">
              <X className="w-10 h-10 text-red-400" />
            </div>
            <h3 className="text-white font-bold text-xl">Could not send</h3>
            <p className="text-gray-300 text-sm text-center whitespace-pre-line leading-relaxed">
              {result}
            </p>
            <button onClick={onClose}
              className="px-6 py-2.5 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-xl text-sm transition-colors">
              Close
            </button>
          </div>
        )}

      </motion.div>
    </motion.div>
  );
}