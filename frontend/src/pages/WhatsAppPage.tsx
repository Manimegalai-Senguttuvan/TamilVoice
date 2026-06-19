import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft, Mic, Send, MessageCircle, Loader
} from "lucide-react";
import { askGemini } from "../services/gemini";

const API     = "http://localhost:5000/api/whatsapp";
const FILEAPI = "http://localhost:5000/api/file";

interface Msg {
  id:   number;
  text: string;
  from: "user" | "assistant";
  time: string;
}

export default function WhatsAppPage() {
  const [messages, setMessages]   = useState<Msg[]>([{
    id:   1,
    text: `WhatsApp Voice Control ready!\n\nJust say:\n• "Send hi to AMMA"\n• "Message John I will be late"\n• "Send mani.pdf to boss"\n\nNo saving contacts needed!\nJust use the name as it appears in WhatsApp.`,
    from: "assistant",
    time: now()
  }]);
  const [input, setInput]         = useState("");
  const [loading, setLoading]     = useState(false);
  const [listening, setListening] = useState(false);
  const [liveText, setLiveText]   = useState("");

  const recRef      = useRef<any>(null);
  const silenceRef  = useRef<any>(null);
  const bottomRef   = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior:"smooth" });
  }, [messages]);

  function now() {
    return new Date().toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});
  }

  const speak = (text: string) => {
    window.speechSynthesis.cancel();
    const utt  = new SpeechSynthesisUtterance(
      text.replace(/[*#•]/g,"").replace(/\n/g,". ").substring(0,300)
    );
    utt.lang   = "en-IN";
    utt.rate   = 1.0;
    window.speechSynthesis.speak(utt);
  };

  const addMsg = (text: string, from: "user"|"assistant") => {
    setMessages(p => [...p,{ id:Date.now(), text, from, time:now() }]);
  };

  // ── Voice ─────────────────────────────────────────────────────────────
  const toggleVoice = () => {
    if (listening) stopVoice();
    else startVoice();
  };

  const startVoice = () => {
    const SR = (window as any).SpeechRecognition ||
               (window as any).webkitSpeechRecognition;
    if (!SR) return;

    const r          = new SR();
    r.lang            = "en-IN";
    r.continuous      = true;
    r.interimResults  = true;
    r.maxAlternatives = 3;

    let final = "";

    r.onstart = () => { setListening(true); final = ""; setLiveText(""); };

    r.onresult = (e: any) => {
      clearTimeout(silenceRef.current);
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) final += e.results[i][0].transcript + " ";
        else interim = e.results[i][0].transcript;
      }
      const display = (final + interim).trim();
      setLiveText(display);
      setInput(display);

      // 2 second silence = done speaking
      silenceRef.current = setTimeout(() => {
        const text = final.trim() || interim.trim();
        if (text) { stopVoice(); handleCommand(text); }
      }, 2000);
    };

    r.onerror = () => stopVoice();
    r.onend   = () => {
      if (listening) try { r.start(); } catch {}
    };

    recRef.current = r;
    try { r.start(); } catch {}
  };

  const stopVoice = () => {
    setListening(false);
    clearTimeout(silenceRef.current);
    recRef.current?.stop();
    recRef.current = null;
    setLiveText("");
  };

  // ── Handle command ────────────────────────────────────────────────────
  const handleCommand = async (cmd: string) => {
    if (!cmd.trim() || loading) return;
    addMsg(cmd, "user");
    setInput("");
    setLoading(true);

    const response = await processCommand(cmd);
    addMsg(response, "assistant");
    speak(response);
    setLoading(false);
  };

  // ── Process command ───────────────────────────────────────────────────
  const processCommand = async (cmd: string): Promise<string> => {
    // Parse with AI
    const parsed = await parseWithAI(cmd);
    if (!parsed) {
      return "Could not understand. Try: 'Send hello to AMMA'";
    }

    const contact = parsed.contact || "";
    const message = parsed.message || "";
    const fileName = parsed.fileName || "";
    const hasFile  = parsed.hasFile === true;

    if (!contact) {
      return "Please tell me who to send to. Example: 'Send hello to AMMA'";
    }

    // ── File send ────────────────────────────────────────────────────────
    if (hasFile && fileName) {
      addMsg(
        `Searching for "${fileName}" on your PC...`,
        "assistant"
      );
      speak("Searching for " + fileName);

      try {
        const searchRes  = await fetch(
          `${FILEAPI}/search?name=${encodeURIComponent(fileName)}`
        );
        const searchData = await searchRes.json();

        if (!searchData.files?.length) {
          return `Could not find "${fileName}" on your PC. Check the file name.`;
        }

        const file = searchData.files[0];
        addMsg(
          `Found "${file.name}"!\nSending to ${contact} on WhatsApp...`,
          "assistant"
        );
        speak(`Found ${file.name}. Sending to ${contact} now.`);

        const res  = await fetch(`${API}/send-file`, {
          method:  "POST",
          headers: { "Content-Type":"application/json" },
          body:    JSON.stringify({
            contact,
            phone:    "",
            fileName: file.name,
            filePath: file.path
          })
        });
        const data = await res.json();
        return data.message;
      } catch {
        return "Backend not connected. Please run dotnet run.";
      }
    }

    // ── Text message ──────────────────────────────────────────────────────
    if (message) {
      addMsg(
        `Sending "${message}" to ${contact} on WhatsApp...`,
        "assistant"
      );
      speak(`Sending message to ${contact}`);

      try {
        const res  = await fetch(`${API}/send`, {
          method:  "POST",
          headers: { "Content-Type":"application/json" },
          body:    JSON.stringify({ contact, phone:"", message })
        });
        const data = await res.json();
        return data.message;
      } catch {
        return "Backend not connected. Please run dotnet run.";
      }
    }

    return "Could not understand. Try: 'Send hello to AMMA'";
  };

  // ── Parse with AI ─────────────────────────────────────────────────────
  const parseWithAI = async (cmd: string) => {
    const prompt = `Extract WhatsApp sending details from: "${cmd}"

Rules:
- "dot" = "." → "mani dot txt" = "mani.txt"
- "at" = "@" → for emails only
- Contact names like AMMA, John, Boss, Mani = WhatsApp contact names
- File extensions (.txt .pdf .jpg etc) = file to send
- Ignore words like "on whatsapp", "via whatsapp"

Reply ONLY in this exact JSON (no other text):
{
  "contact":  "name of person to send to",
  "message":  "text message to send or empty string",
  "fileName": "filename.ext or empty string",
  "hasFile":  true or false
}

Examples:
"send hi to AMMA"
→ {"contact":"AMMA","message":"hi","fileName":"","hasFile":false}

"send mani.txt to John"
→ {"contact":"John","message":"","fileName":"mani.txt","hasFile":true}

"tell boss I will be late"
→ {"contact":"boss","message":"I will be late","fileName":"","hasFile":false}

"send mani dot pdf to AMMA on whatsapp"
→ {"contact":"AMMA","message":"","fileName":"mani.pdf","hasFile":true}

"message John good morning"
→ {"contact":"John","message":"good morning","fileName":"","hasFile":false}`;

    try {
      const res   = await askGemini(prompt, []);
      const clean = res.replace(/```json|```/g,"").trim();
      const s     = clean.indexOf("{");
      const e     = clean.lastIndexOf("}");
      if (s === -1 || e === -1) return null;
      return JSON.parse(clean.substring(s, e + 1));
    } catch { return null; }
  };

  const quickCmds = [
    "Send hi to AMMA",
    "Send I will be late to boss",
    "Message John good morning",
    "Send mani.txt to AMMA",
    "Send how are you to John"
  ];

  return (
    <div className="min-h-screen bg-[#0f0f1a] flex flex-col">

      {/* Header */}
      <nav className="bg-[#1a1a2e] border-b border-green-900/40 px-4 py-3 flex items-center gap-3">
        <button
          onClick={() => window.location.href = "/dashboard"}
          className="text-gray-400 hover:text-white p-1 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="w-9 h-9 bg-green-600 rounded-xl flex items-center justify-center">
          <MessageCircle className="w-5 h-5 text-white" />
        </div>

        <div className="flex-1">
          <h1 className="text-white font-bold text-sm">
            WhatsApp Voice Control
          </h1>
          <p className="text-gray-500 text-xs">
            Say a command — no contact saving needed
          </p>
        </div>
      </nav>

      {/* How to use banner */}
      <div className="bg-green-900/20 border-b border-green-900/30 px-4 py-2.5">
        <p className="text-green-300 text-xs text-center leading-relaxed">
          Just say the contact name as it appears in WhatsApp •
          "Send hello to AMMA" • "Send mani.pdf to John"
        </p>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 max-w-3xl mx-auto w-full">
        <AnimatePresence initial={false}>
          {messages.map(msg => (
            <motion.div
              key={msg.id}
              initial={{ opacity:0, y:8 }}
              animate={{ opacity:1, y:0 }}
              className={`flex ${msg.from==="user" ? "justify-end" : "justify-start"}`}
            >
              <div className="max-w-xs md:max-w-lg">
                {msg.from === "assistant" && (
                  <div className="flex items-center gap-2 mb-1">
                    <div className="w-5 h-5 bg-green-600 rounded-full flex items-center justify-center">
                      <MessageCircle className="w-3 h-3 text-white" />
                    </div>
                    <span className="text-gray-500 text-xs">
                      Assistant • {msg.time}
                    </span>
                  </div>
                )}
                <div className={`px-4 py-3 rounded-2xl text-sm whitespace-pre-wrap leading-relaxed ${
                  msg.from === "user"
                    ? "bg-green-600 text-white rounded-br-sm"
                    : "bg-[#1a1a2e] text-gray-200 border border-green-900/30 rounded-bl-sm"
                }`}>
                  {msg.text}
                </div>
                {msg.from === "user" && (
                  <p className="text-gray-600 text-xs mt-1 text-right">
                    {msg.time}
                  </p>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {loading && (
          <div className="flex justify-start">
            <div className="bg-[#1a1a2e] border border-green-900/30 px-4 py-3 rounded-2xl">
              <div className="flex gap-1.5 items-center">
                {[0,1,2].map(i => (
                  <motion.div key={i}
                    animate={{ y:[0,-5,0] }}
                    transition={{ duration:0.5, repeat:Infinity, delay:i*0.15 }}
                    className="w-2 h-2 bg-green-400 rounded-full"
                  />
                ))}
                <span className="text-gray-500 text-xs ml-1">
                  Sending...
                </span>
              </div>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Quick commands */}
      <div className="px-4 pb-2 max-w-3xl mx-auto w-full">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {quickCmds.map(cmd => (
            <button key={cmd}
              onClick={() => handleCommand(cmd)}
              disabled={loading}
              className="shrink-0 text-xs bg-[#1a1a2e] text-gray-300 border border-green-900/30 px-3 py-1.5 rounded-full hover:border-green-500/50 hover:text-white transition-all disabled:opacity-50"
            >
              {cmd}
            </button>
          ))}
        </div>
      </div>

      {/* Input bar */}
      <div className="bg-[#1a1a2e] border-t border-green-900/30 p-4">
        <div className="flex items-center gap-3 max-w-3xl mx-auto">

          <motion.button
            whileTap={{ scale:0.9 }}
            onClick={toggleVoice}
            className={`p-3 rounded-xl transition-all shrink-0 ${
              listening
                ? "bg-red-500 text-white animate-pulse shadow-lg shadow-red-500/30"
                : "bg-green-700/50 text-green-300 hover:bg-green-600 hover:text-white"
            }`}
          >
            <Mic className="w-5 h-5" />
          </motion.button>

          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleCommand(input);
              }
            }}
            placeholder={
              listening
                ? "Listening... speak now"
                : "Say or type: Send hello to AMMA"
            }
            disabled={loading}
            className="flex-1 bg-[#0f0f1a] text-white placeholder-gray-500 border border-green-900/30 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-green-500 disabled:opacity-60"
          />

          <motion.button
            whileTap={{ scale:0.9 }}
            onClick={() => handleCommand(input)}
            disabled={loading || !input.trim()}
            className="p-3 bg-green-600 hover:bg-green-500 text-white rounded-xl transition-colors shrink-0 disabled:opacity-50"
          >
            <Send className="w-5 h-5" />
          </motion.button>

        </div>

        {/* Live transcript */}
        {listening && (
          <motion.div
            initial={{ opacity:0, y:5 }}
            animate={{ opacity:1, y:0 }}
            className="flex items-center justify-center gap-2 mt-2"
          >
            <div className="flex gap-0.5">
              {[...Array(5)].map((_,i) => (
                <motion.div key={i}
                  animate={{ scaleY:[0.3,1,0.3] }}
                  transition={{ duration:0.5, repeat:Infinity, delay:i*0.1 }}
                  className="w-1 h-4 bg-green-400 rounded-full"
                />
              ))}
            </div>
            <span className="text-green-400 text-xs">
              {liveText || "Listening... speak now"}
            </span>
          </motion.div>
        )}
      </div>

    </div>
  );
}