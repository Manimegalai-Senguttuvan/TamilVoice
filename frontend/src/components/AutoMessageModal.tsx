import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  MessageCircle, Mail, Send,
  Check, X, Paperclip, Loader
} from "lucide-react";
import { sendGmailAuto, getGmailToken, fixEmailAddress } from "../services/gmailService";

interface Props {
  platform: "whatsapp" | "email" | "gmail";
  contact:  string;
  message:  string;
  phone?:   string;
  email?:   string;
  onClose:  () => void;
  onSent:   (result: string) => void;
}

export default function AutoMessageModal({
  platform, contact, message, phone, email, onClose, onSent
}: Props) {
  const [editContact, setEditContact] = useState(contact);
  const [editMessage, setEditMessage] = useState(message);
  const [editPhone, setEditPhone]     = useState(phone || "");
  const [editEmail, setEditEmail]     = useState(
    fixEmailAddress(email || "")
  );
  const [subject, setSubject]         = useState(
    "Message from Accessibility Assistant"
  );
  const [step, setStep]               = useState<"confirm"|"sending"|"sent">("confirm");
  const [countdown, setCountdown]     = useState(5);
  const [listening, setListening]     = useState(false);
  const [result, setResult]           = useState("");
  const [attachments, setAttachments] = useState<File[]>([]);

  const timerRef       = useRef<any>(null);
  const recognitionRef = useRef<any>(null);
  const sentRef        = useRef(false);
  const fileInputRef   = useRef<HTMLInputElement>(null);

  // ── Speak ─────────────────────────────────────────────────────────────────
  const speak = (text: string) => {
    window.speechSynthesis.cancel();
    const clean = text.replace(/[✅❌📧💬🎙⚠]/g, "").trim();
    const utt   = new SpeechSynthesisUtterance(clean);
    utt.lang    = "en-IN";
    utt.rate    = 1.05;
    window.speechSynthesis.speak(utt);
  };

  // ── Send ──────────────────────────────────────────────────────────────────
  const handleSend = async () => {
    if (sentRef.current) return;
    sentRef.current = true;

    clearInterval(timerRef.current);
    recognitionRef.current?.stop();
    window.speechSynthesis.cancel();
    setStep("sending");

    let resultText = "";

    try {
      if (platform === "gmail" || platform === "email") {
        const token = getGmailToken();

        if (token) {
          // Fully automatic
          const toAddress = editEmail || fixEmailAddress(editContact);
          const res = await sendGmailAuto(
            toAddress,
            subject,
            editMessage,
            attachments.length > 0 ? attachments : undefined
          );
          resultText = res.message;
        } else {
          // Fallback — open Gmail in browser
          const to   = encodeURIComponent(editEmail || editContact);
          const sub  = encodeURIComponent(subject);
          const body = encodeURIComponent(editMessage);
          window.open(
            `https://mail.google.com/mail/?view=cm&to=${to}&su=${sub}&body=${body}`,
            "_blank"
          );
          resultText = "Gmail opened with your message. Please click Send.";
        }
      } else {
        // WhatsApp
        const cleanPhone = editPhone.replace(/[^0-9+]/g, "");
        const finalPhone = cleanPhone
          ? (cleanPhone.startsWith("+") ? cleanPhone : "+91" + cleanPhone)
          : "";

        const waUrl = finalPhone
          ? `https://wa.me/${finalPhone}?text=${encodeURIComponent(editMessage)}`
          : `https://web.whatsapp.com/`;

        window.open(waUrl, "_blank");

        // Try WhatsApp desktop app
        try {
          if (finalPhone) {
            window.location.href =
              `whatsapp://send?phone=${finalPhone}&text=${encodeURIComponent(editMessage)}`;
          }
        } catch { }

        resultText = `WhatsApp opened for ${editContact}. Click Send to deliver.`;
      }
    } catch (err: any) {
      resultText = `Error: ${err.message}`;
    }

    setResult(resultText);
    setStep("sent");
    speak(resultText);
    setTimeout(() => onSent(resultText), 3000);
  };

  // ── Cancel ────────────────────────────────────────────────────────────────
  const handleCancel = () => {
    clearInterval(timerRef.current);
    recognitionRef.current?.stop();
    window.speechSynthesis.cancel();
    speak("Message cancelled.");
    setTimeout(onClose, 600);
  };

  // ── Voice listener ────────────────────────────────────────────────────────
  const startVoiceListener = () => {
    const SR = (window as any).SpeechRecognition ||
               (window as any).webkitSpeechRecognition;
    if (!SR) return;

    const r          = new SR();
    r.lang            = "en-IN";
    r.continuous      = true;
    r.interimResults  = false;

    r.onresult = (e: any) => {
      const text = e.results[e.results.length - 1][0].transcript.toLowerCase();
      if (text.includes("cancel") || text.includes("stop") || text.includes("no")) {
        r.stop();
        handleCancel();
      } else if (text.includes("send") || text.includes("yes") || text.includes("ok")) {
        r.stop();
        handleSend();
      }
    };

    r.onerror        = () => { };
    recognitionRef.current = r;
    setListening(true);
    try { r.start(); } catch { }
  };

  // ── On mount ──────────────────────────────────────────────────────────────
  useEffect(() => {
    const platformName = platform === "whatsapp" ? "WhatsApp" : "email";
    const toText       = platform === "whatsapp"
      ? (editPhone || editContact)
      : (editEmail || editContact);

    const confirmText =
      `Sending ${platformName} to ${toText}. ` +
      `Message: ${editMessage}. ` +
      `Say send to confirm or cancel to stop. ` +
      `Auto sending in 5 seconds.`;

    speak(confirmText);
    startVoiceListener();

    timerRef.current = setInterval(() => {
      setCountdown(c => {
        if (c <= 1) { clearInterval(timerRef.current); handleSend(); return 0; }
        return c - 1;
      });
    }, 1000);

    return () => {
      clearInterval(timerRef.current);
      recognitionRef.current?.stop();
      window.speechSynthesis.cancel();
    };
  }, []);

  const isGmail     = platform === "gmail" || platform === "email";
  const gmailLinked = !!getGmailToken();

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50"
    >
      <motion.div
        initial={{ scale: 0.85, y: 30 }} animate={{ scale: 1, y: 0 }}
        className="bg-[#1a1a2e] border border-purple-900/40 rounded-3xl p-6 w-full max-w-sm shadow-2xl max-h-[90vh] overflow-y-auto"
      >

        {/* ── CONFIRM ── */}
        {step === "confirm" && (
          <>
            {/* Header */}
            <div className="flex items-center gap-3 mb-4">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                platform === "whatsapp" ? "bg-green-600" : "bg-red-600"
              }`}>
                {platform === "whatsapp"
                  ? <MessageCircle className="w-6 h-6 text-white" />
                  : <Mail className="w-6 h-6 text-white" />}
              </div>
              <div className="flex-1">
                <h3 className="text-white font-bold text-lg">
                  Send {platform === "whatsapp" ? "WhatsApp" : "Email"}
                </h3>
                <p className="text-gray-400 text-xs">Say "send" or "cancel"</p>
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

            {/* To */}
            <label className="text-gray-500 text-xs uppercase tracking-wider">To</label>
            <input value={editContact} onChange={e => setEditContact(e.target.value)}
              className="w-full bg-[#0f0f1a] text-white border border-purple-900/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-purple-500 mt-1 mb-3" />

            {/* Phone / Email */}
            {platform === "whatsapp" ? (
              <>
                <label className="text-gray-500 text-xs uppercase tracking-wider">Phone (+91...)</label>
                <input value={editPhone} onChange={e => setEditPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full bg-[#0f0f1a] text-white border border-purple-900/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-green-500 mt-1 mb-3" />
              </>
            ) : (
              <>
                <label className="text-gray-500 text-xs uppercase tracking-wider">Email Address</label>
                <input value={editEmail} onChange={e => setEditEmail(e.target.value)}
                  placeholder="example@gmail.com"
                  className="w-full bg-[#0f0f1a] text-white border border-purple-900/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-red-500 mt-1 mb-3" />
                <label className="text-gray-500 text-xs uppercase tracking-wider">Subject</label>
                <input value={subject} onChange={e => setSubject(e.target.value)}
                  className="w-full bg-[#0f0f1a] text-white border border-purple-900/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-red-500 mt-1 mb-3" />
              </>
            )}

            {/* Message */}
            <label className="text-gray-500 text-xs uppercase tracking-wider">Message</label>
            <textarea value={editMessage} onChange={e => setEditMessage(e.target.value)}
              rows={3} className="w-full bg-[#0f0f1a] text-white border border-purple-900/30 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-purple-500 resize-none mt-1 mb-3" />

            {/* Attachments for email */}
            {isGmail && (
              <div className="mb-3">
                <button onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 text-gray-400 hover:text-purple-400 text-xs transition-colors">
                  <Paperclip className="w-4 h-4" />
                  {attachments.length > 0
                    ? `${attachments.length} file(s) attached`
                    : "Attach files (photos, videos, docs)"}
                </button>
                <input ref={fileInputRef} type="file" multiple className="hidden"
                  accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.ppt,.pptx"
                  onChange={e => setAttachments(Array.from(e.target.files || []))} />
                {attachments.length > 0 && (
                  <div className="mt-2 space-y-1">
                    {attachments.map((f, i) => (
                      <div key={i} className="flex items-center gap-2 bg-[#0f0f1a] rounded-lg px-3 py-1.5">
                        <span className="text-gray-300 text-xs flex-1 truncate">{f.name}</span>
                        <button onClick={() => setAttachments(a => a.filter((_, j) => j !== i))}
                          className="text-gray-500 hover:text-red-400">
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Gmail status */}
            {isGmail && (
              <div className={`mb-4 px-3 py-2 rounded-xl text-xs flex items-center gap-2 ${
                gmailLinked
                  ? "bg-green-900/20 border border-green-700/40 text-green-300"
                  : "bg-orange-900/20 border border-orange-700/40 text-orange-300"}`}>
                {gmailLinked
                  ? <><Check className="w-3.5 h-3.5 shrink-0" /> Gmail connected — sending automatically!</>
                  : <>Connect Gmail in dashboard for automatic sending</>}
              </div>
            )}

            {/* Countdown */}
            <div className="mb-5">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-gray-500 text-xs">Auto sending in</span>
                <span className="text-purple-400 text-sm font-bold">{countdown}s</span>
              </div>
              <div className="w-full bg-gray-800 rounded-full h-2">
                <motion.div
                  className={`h-2 rounded-full ${platform === "whatsapp" ? "bg-green-500" : "bg-red-500"}`}
                  initial={{ width: "100%" }}
                  animate={{ width: `${(countdown / 5) * 100}%` }}
                  transition={{ duration: 0.9 }} />
              </div>
            </div>

            {/* Buttons */}
            <div className="grid grid-cols-2 gap-3">
              <motion.button whileTap={{ scale: 0.95 }} onClick={handleCancel}
                className="py-4 bg-red-900/40 hover:bg-red-800/50 text-red-300 rounded-2xl font-semibold flex items-center justify-center gap-2 border border-red-800/40 transition-colors">
                <X className="w-5 h-5" /> Cancel
              </motion.button>
              <motion.button whileTap={{ scale: 0.95 }} onClick={handleSend}
                className={`py-4 text-white rounded-2xl font-semibold flex items-center justify-center gap-2 transition-colors ${
                  platform === "whatsapp" ? "bg-green-600 hover:bg-green-500" : "bg-red-600 hover:bg-red-500"}`}>
                <Send className="w-5 h-5" /> Send Now
              </motion.button>
            </div>

            <p className="text-center text-gray-600 text-xs mt-3">
              Say "send" to confirm or "cancel" to stop
            </p>
          </>
        )}

        {/* ── SENDING ── */}
        {step === "sending" && (
          <div className="flex flex-col items-center py-10 gap-4">
            <motion.div animate={{ rotate: 360 }}
              transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
              className="w-16 h-16 rounded-full border-4 border-purple-500 border-t-transparent" />
            <p className="text-white font-bold text-lg">Sending...</p>
            <p className="text-gray-400 text-sm">Please wait</p>
          </div>
        )}

        {/* ── SENT ── */}
        {step === "sent" && (
          <div className="flex flex-col items-center py-10 gap-4">
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 200 }}
              className="w-24 h-24 rounded-full bg-green-600 flex items-center justify-center shadow-2xl shadow-green-500/30">
              <Check className="w-12 h-12 text-white" />
            </motion.div>
            <h3 className="text-white font-bold text-2xl">Done!</h3>
            <p className="text-gray-300 text-sm text-center leading-relaxed">{result}</p>
          </div>
        )}

      </motion.div>
    </motion.div>
  );
}