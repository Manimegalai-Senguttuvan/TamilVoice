import { useState, useEffect, useRef, useCallback } from "react";
import { useWakeDetector } from "../hooks/useWakeDetector";

import {
  Mic, Send, Volume2, Phone,
  Settings, LogOut, FolderOpen,
  Download, Folder, HardDrive,
  ArrowLeft, FileText, Image,
  Music, Video, Archive, X,
  Trash2, Edit2
} from "lucide-react";

import { motion, AnimatePresence } from "framer-motion";
import { useSpeech } from "../hooks/useSpeech";
import { askGemini } from "../services/gemini";
import VoiceCallMode from "../components/VoiceCallMode";
import AutoMessageModal from "../components/AutoMessageModal";
import GmailConnect from "../components/GmailConnect";
import { parseMessageCommand, isMessageCommand } from "../services/autoMessenger";
import { fixEmailAddress, sendGmailAuto, getGmailToken } from "../services/gmailService";

interface Message {
  id:            number;
  text:          string;
  from:          "user" | "assistant";
  time:          string;
  showDownload?: boolean;
  downloadUrl?:  string;
  appName?:      string;
}

interface MsgModal {
  platform: "whatsapp" | "email" | "gmail";
  contact:  string;
  message:  string;
  phone?:   string;
  email?:   string;
}

interface FileItem {
  name:      string;
  path:      string;
  isDir:     boolean;
  size?:     string;
  modified?: string;
}

function now() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

const WA_API   = "http://localhost:5000/api/whatsapp";
const FILE_API = "http://localhost:5000/api/file";
const HOME     = "C:\\Users\\manim";
const ONEDRIVE = "C:\\Users\\manim\\OneDrive";

export default function DashboardPage() {
  const userName = localStorage.getItem("registered_name") || "there";

  const [messages, setMessages] = useState<Message[]>([{
    id:   1,
    text: `Hello ${userName}! I am your AI assistant.\n\nJust talk naturally — I understand you!\n\nExamples:\n• "Send hi to AMMA on WhatsApp"\n• "Call AMMA on WhatsApp"\n• "Send mani.pdf to boss on WhatsApp"\n• "Email report.pdf to john@gmail.com"\n• "Open Chrome"\n• "Battery status"\n\nClick the 📁 folder icon to browse your files.\nClick 📞 for hands-free mode.`,
    from: "assistant",
    time: now()
  }]);

  const [input, setInput]             = useState("");
  const [loading, setLoading]         = useState(false);
  const [chatHistory, setChatHistory] = useState<{ role: string; text: string }[]>([]);
  const [callMode, setCallMode]       = useState(false);
  const [msgModal, setMsgModal]       = useState<MsgModal | null>(null);

  // File Explorer state
  const [showFiles, setShowFiles]     = useState(false);
  const [fileItems, setFileItems]     = useState<FileItem[]>([]);
  const [currentPath, setCurrentPath] = useState("");
  const [breadcrumbs, setBreadcrumbs] = useState<{name: string, path: string}[]>([]);
  const [fileLoading, setFileLoading] = useState(false);
  const [drives, setDrives]           = useState<any[]>([]);
  const [renaming, setRenaming]       = useState<FileItem|null>(null);
  const [newName, setNewName]         = useState("");
  const [sendModal, setSendModal]     = useState<FileItem|null>(null);
  const [sendTarget, setSendTarget]   = useState("");
  const [sendPlat, setSendPlat]       = useState<"email"|"whatsapp">("email");
  const [sending, setSending]         = useState(false);
  const [sendDone, setSendDone]       = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const { listening, transcript, startListening, speak } = useSpeech();

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (transcript && !loading) processCommand(transcript);
  }, [transcript]);

  const cleanForSpeech = (text: string) =>
    text.replace(/[\u{1F300}-\u{1FFFF}]/gu, "")
        .replace(/[*#•`\[\]]/g, "")
        .replace(/\n+/g, ". ")
        .substring(0, 300).trim();

  const addBotMsg = (text: string) =>
    setMessages(p => [...p, { id: Date.now(), text, from: "assistant", time: now() }]);

  const speakMsg = (text: string) => speak(cleanForSpeech(text));
  // ── Wake detector — clap or say "Jarvis" ─────────────────────────────
// ── Wake detector — double clap or say "Jarvis" ───────────────────────
useWakeDetector({
  enabled: !callMode,
  onClap: useCallback(() => {
    if (!callMode) {
      setCallMode(true);
      setTimeout(()=>speak("Yes Boss, Jarvis online!"), 300);
    }
  }, [callMode]),
  onWakeWord: useCallback(() => {
    if (!callMode) {
      setCallMode(true);
      setTimeout(()=>speak("Yes Boss, I am listening!"), 300);
    }
  }, [callMode])
});
  // ── File Explorer ─────────────────────────────────────────────────────
  const openFileExplorer = async () => {
    setShowFiles(true);
    setFileLoading(true);
    setCurrentPath("");
    setBreadcrumbs([]);
    setFileItems([]);
    try {
      const res  = await fetch(`${WA_API}/drives`);
      const data = await res.json();
      setDrives(data.drives || []);
    } catch {
      try {
        const res  = await fetch(`${FILE_API}/drives`);
        const data = await res.json();
        setDrives(Array.isArray(data) ? data : []);
      } catch { }
    }
    setFileLoading(false);
  };

  const loadFolder = async (path: string) => {
    setFileLoading(true);
    setCurrentPath(path);
    setFileItems([]);
    try {
      const res  = await fetch(`${WA_API}/list-folder?path=${encodeURIComponent(path)}`);
      const data = await res.json();
      if (data.items) {
        setFileItems(data.items);
      }
    } catch {
      try {
        const res  = await fetch(`${FILE_API}/list?path=${encodeURIComponent(path)}`);
        const data = await res.json();
        const items: FileItem[] = [
          ...(data.folders || []).map((f: any) => ({ name:f.name, path:f.path, isDir:true, modified:f.modified })),
          ...(data.files   || []).map((f: any) => ({ name:f.name, path:f.path, isDir:false, size:f.size, modified:f.modified }))
        ];
        setFileItems(items);
      } catch {
        setFileItems([]);
      }
    }
    const parts = path.replace(/\\/g, "/").split("/").filter(Boolean);
    setBreadcrumbs(parts.map((p, i) => ({
      name: p,
      path: parts.slice(0, i+1).join("\\")
    })));
    setFileLoading(false);
  };

  const openFile = async (item: FileItem) => {
    if (item.isDir) { loadFolder(item.path); return; }
    try {
      await fetch(`${WA_API}/open-file`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: item.path })
      });
    } catch { }
  };

  const deleteFile = async (item: FileItem) => {
    if (!window.confirm(`Delete "${item.name}"?`)) return;
    try {
      const res  = await fetch(`${WA_API}/delete`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: item.path })
      });
      const data = await res.json();
      speakMsg(data.message || "Deleted!");
      loadFolder(currentPath);
    } catch { }
  };

  const doRename = async () => {
    if (!renaming || !newName.trim()) return;
    try {
      await fetch(`${WA_API}/rename`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: renaming.path, newName })
      });
      speakMsg(`Renamed to ${newName}`);
      loadFolder(currentPath);
    } catch { }
    setRenaming(null);
    setNewName("");
  };

  const doSendFile = async () => {
    if (!sendModal) return;
    if (!sendTarget.trim()) { speak("Please enter who to send to."); return; }
    setSending(true);
    speak(`Sending ${sendModal.name} to ${sendTarget}`);

    if (sendPlat === "email") {
      const token = getGmailToken();
      if (!token) {
        speak("Gmail not connected.");
        setSending(false);
        return;
      }
      try {
        const r = await fetch(`${WA_API}/download?path=${encodeURIComponent(sendModal.path)}`);
        if (!r.ok) throw new Error("Download failed");
        const blob = await r.blob();
        const file = new File([blob], sendModal.name, { type: blob.type || "application/octet-stream" });
        const res  = await sendGmailAuto(sendTarget, `File: ${sendModal.name}`,
          `Please find attached: ${sendModal.name}\n\nSent via Accessibility Assistant.`, [file]);
        speak(res.success ? `${sendModal.name} sent!` : res.message);
      } catch (e: any) {
        speak("Could not send email.");
      }
    } else {
      try {
        const res  = await fetch(`${WA_API}/send-file`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contact: sendTarget, phone: "", filePath: sendModal.path })
        });
        const data = await res.json();
        speak(data.message);
      } catch {
        speak("Backend not connected.");
      }
    }

    setSending(false);
    setSendDone(true);
    setTimeout(() => {
      setSendModal(null);
      setSendDone(false);
      setSendTarget("");
    }, 2000);
  };

  const getFileIcon = (name: string) => {
    const ext = (name.split(".").pop() || "").toLowerCase();
    if (["jpg","jpeg","png","gif","webp"].includes(ext)) return <Image className="w-4 h-4 text-pink-400 shrink-0"/>;
    if (["mp4","mkv","avi","mov"].includes(ext))         return <Video className="w-4 h-4 text-red-400 shrink-0"/>;
    if (["mp3","wav","flac","aac"].includes(ext))        return <Music className="w-4 h-4 text-green-400 shrink-0"/>;
    if (["zip","rar","7z","tar"].includes(ext))          return <Archive className="w-4 h-4 text-yellow-400 shrink-0"/>;
    return <FileText className="w-4 h-4 text-gray-400 shrink-0"/>;
  };

  // ── WhatsApp ──────────────────────────────────────────────────────────
  const isWaCommand = (lower: string) =>
    lower.includes("whatsapp") || lower.includes("watsapp") || lower.includes("what's app");

  const isCallCommand = (lower: string) =>
    (lower.includes("call") || lower.includes("video call")) &&
    (lower.includes("whatsapp") || lower.includes("watsapp"));

  const handleWaCommand = async (cmd: string): Promise<string> => {
    const prompt = `Extract WhatsApp action from: "${cmd}"
Reply ONLY in JSON:
{
  "action":   "message" or "call" or "video_call" or "send_file",
  "contact":  "person name or empty",
  "phone":    "phone number or empty",
  "message":  "text message or empty",
  "fileName": "filename.ext or empty"
}`;
    try {
      const aiRes = await askGemini(prompt, []);
      const clean = aiRes.replace(/```json|```/g,"").trim();
      const s = clean.indexOf("{"); const e = clean.lastIndexOf("}");
      if (s===-1||e===-1) throw new Error("parse fail");
      const parsed = JSON.parse(clean.substring(s,e+1));
      const target = parsed.contact || parsed.phone;

      if (parsed.action==="call"||parsed.action==="video_call") {
        addBotMsg(`Calling ${target} on WhatsApp...`);
        speak(`Calling ${target} on WhatsApp now.`);
        const res  = await fetch(`${WA_API}/call`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({contact:parsed.contact||"",phone:parsed.phone||"",video:parsed.action==="video_call"})});
        const data = await res.json();
        return data.message;
      }

      if (parsed.action==="send_file"&&parsed.fileName) {
        addBotMsg(`Searching for "${parsed.fileName}" on your PC...`);
        speak(`Searching for ${parsed.fileName}`);
        const searchRes  = await fetch(`${WA_API}/search-file?name=${encodeURIComponent(parsed.fileName)}`);
        const searchData = await searchRes.json();
        if (!searchData.files||searchData.files.length===0) return `Could not find "${parsed.fileName}".`;
        const file = searchData.files[0];
        addBotMsg(`Found "${file.name}"! Sending to ${target}...`);
        speak("Found the file. Sending now.");
        const res  = await fetch(`${WA_API}/send-file`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({contact:parsed.contact||"",phone:parsed.phone||"",filePath:file.path})});
        const data = await res.json();
        return data.message;
      }

      if (parsed.action==="message"&&parsed.message) {
        addBotMsg(`Sending "${parsed.message}" to ${target} on WhatsApp...`);
        const res  = await fetch(`${WA_API}/send`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({contact:parsed.contact||"",phone:parsed.phone||"",message:parsed.message})});
        const data = await res.json();
        return data.message;
      }
      return "Could not understand. Try: Send hello to AMMA, or Call AMMA on WhatsApp";
    } catch {
      return "Could not process WhatsApp command.";
    }
  };

  // ── Get response ──────────────────────────────────────────────────────
  const getResponse = async (cmd: string): Promise<{
    text: string; showDownload?: boolean; downloadUrl?: string; appName?: string;
  }> => {
    const lower = cmd.toLowerCase().trim();

    if (lower.includes("what time")||lower==="time") return { text:`The time is ${new Date().toLocaleTimeString()}.` };
    if (lower.includes("what date")||lower==="date") return { text:`Today is ${new Date().toLocaleDateString("en-IN",{weekday:"long",year:"numeric",month:"long",day:"numeric"})}.` };
    if (["hello","hi","hey"].includes(lower)||lower.startsWith("hello ")||lower.startsWith("hi ")) return { text:`Hello ${userName}! How can I help you today?` };
    if (lower.includes("how are you")) return { text:"I am doing great and ready to help!" };
    if (lower.includes("good morning")) return { text:"Good morning! Have a wonderful day!" };
    if (lower.includes("good night"))   return { text:"Good night! Have a great rest!" };
    if (lower.includes("thank"))        return { text:"You are most welcome!" };
    if (lower.includes("bye"))          return { text:"Goodbye! Have a great day!" };
    // ── YouTube / Video play ───────────────────────────────────────────────
if (lower.includes("play") && (lower.includes("youtube") || lower.includes("song") || lower.includes("video") || lower.includes("music"))) {
  // Extract what to play
  const query = cmd
    .replace(/play/gi, "")
    .replace(/on youtube/gi, "")
    .replace(/youtube/gi, "")
    .replace(/song|video|music/gi, "")
    .trim();

  const searchQuery = encodeURIComponent(query + " official");
  const ytUrl = `https://www.youtube.com/results?search_query=${searchQuery}&autoplay=1`;

  // Open YouTube search
  window.open(ytUrl, "_blank");

  // After 2 seconds, try to auto-click first result via new tab
  // (browser will open YouTube with search results)
  return {
    text: `Playing "${query}" on YouTube! Opening now...`
  };
}

// ── Google Search ─────────────────────────────────────────────────────
if (lower.startsWith("search") || lower.startsWith("google")) {
  const query = cmd
    .replace(/^search\s+/i, "")
    .replace(/^google\s+/i, "")
    .trim();
  window.open(`https://www.google.com/search?q=${encodeURIComponent(query)}`, "_blank");
  return { text: `Searching Google for "${query}"...` };
}
    if (lower.includes("open file")||lower.includes("file explorer")||lower.includes("my files")||lower.includes("file manager")||lower.includes("browse files")) {
      openFileExplorer();
      return { text:"Opening file explorer!" };
    }

    if (lower.includes("hands free")||lower.includes("call mode")||lower.includes("start call")||lower.includes("voice mode")) {
      setTimeout(()=>setCallMode(true),500);
      return { text:"Starting hands-free mode!" };
    }

    if (isWaCommand(lower)||isCallCommand(lower)) {
      const result = await handleWaCommand(cmd);
      return { text:result };
    }

    if ((lower.includes("email")||lower.includes("mail"))&&/\.(pdf|doc|docx|txt|jpg|jpeg|png|mp4|xlsx|zip)/i.test(cmd)) {
      const fileMatch  = cmd.match(/([a-zA-Z0-9_\-]+\.(pdf|doc|docx|txt|jpg|jpeg|png|mp4|xlsx|zip))/i);
      const emailMatch = cmd.match(/[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/);
      if (fileMatch&&emailMatch) {
        const fileName = fileMatch[1]; const email = emailMatch[0];
        addBotMsg(`Searching for "${fileName}"...`);
        try {
          const res  = await fetch(`${WA_API}/search-file?name=${encodeURIComponent(fileName)}`);
          const data = await res.json();
          if (!data.files||data.files.length===0) return { text:`Could not find "${fileName}".` };
          const file = data.files[0];
          addBotMsg(`Found "${file.name}"! Sending to ${email}...`);
          const token = getGmailToken();
          if (!token) return { text:"Gmail not connected. Click Connect Gmail first." };
          const dlRes = await fetch(`${WA_API}/download?path=${encodeURIComponent(file.path)}`);
          if (!dlRes.ok) throw new Error("Download failed");
          const blob    = await dlRes.blob();
          const fileObj = new File([blob], file.name, { type:blob.type||"application/octet-stream" });
          const result  = await sendGmailAuto(email,`File: ${file.name}`,`Please find attached: ${file.name}\n\nSent via Accessibility Assistant.`,[fileObj]);
          return { text:result.message };
        } catch { return { text:"Could not send file." }; }
      }
    }

    if (isMessageCommand(lower)) {
      try {
        const data = await parseMessageCommand(cmd);
        if (data) {
          if (data.email) data.email = fixEmailAddress(data.email);
          if (data.platform==="email") data.platform="gmail";
          setMsgModal({ platform:data.platform, contact:data.contact, message:data.message, phone:data.phone, email:data.email });
          return { text:`Preparing ${data.platform} to ${data.contact}.\nMessage: "${data.message}"` };
        }
      } catch { }
    }

    if (lower.includes("read screen")||lower.includes("read my screen")) {
      try {
        const res  = await fetch("http://localhost:5000/api/screenreader/read-screen");
        const data = await res.json();
        if (data.success&&data.text) return { text:`Here is what I see: ${data.text}` };
      } catch { }
      return { text:"Could not read the screen." };
    }

    if (lower.startsWith("open ")) {
      const appName = lower.replace("open ","").trim();
      const webApps: Record<string,string> = {
        "youtube":"https://youtube.com","instagram":"https://instagram.com",
        "gmail":"https://gmail.com","google":"https://google.com",
        "github":"https://github.com","netflix":"https://netflix.com"
      };
      const w = Object.entries(webApps).find(([k])=>appName.includes(k));
      if (w) { window.open(w[1],"_blank"); return { text:`Opening ${w[0]}!` }; }
      try {
        const res  = await fetch("http://localhost:5000/api/command/smart-open",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text:appName})});
        const data = await res.json();
        if (data.action==="opened") return { text:`Opening ${appName}!` };
        return { text:`${appName} is not installed.`, showDownload:true, downloadUrl:data.downloadUrl, appName };
      } catch { return { text:"Backend not connected." }; }
    }

    const sysKeys = ["shutdown","restart","lock","sleep","screenshot","battery","disk space","volume up","volume down","mute"];
    if (sysKeys.some(k=>lower.includes(k))) {
      try {
        const res  = await fetch("http://localhost:5000/api/command",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text:cmd})});
        const data = await res.json();
        return { text:data.response };
      } catch { return { text:"Backend not connected." }; }
    }

    try {
      const response = await askGemini(cmd, chatHistory);
      setChatHistory(prev=>[...prev.slice(-8),{role:"user",text:cmd},{role:"model",text:response}]);
      return { text:response };
    } catch (err: any) {
      return { text:`AI Error: ${err.message}` };
    }
  };

  const processCommand = async (text: string) => {
    if (!text.trim()||loading) return;
    setMessages(p=>[...p,{id:Date.now(),text,from:"user",time:now()}]);
    setInput(""); setLoading(true);
    const result = await getResponse(text);
    setMessages(p=>[...p,{id:Date.now()+1,text:result.text,from:"assistant",time:now(),showDownload:result.showDownload,downloadUrl:result.downloadUrl,appName:result.appName}]);
    speak(cleanForSpeech(result.text));
    setLoading(false);
  };

  const quickFolders = [
  { name:"Downloads", icon:"⬇️", path:`C:\\Users\\manim\\Downloads`                        },
  { name:"Documents", icon:"📄", path:`C:\\Users\\manim\\OneDrive\\Documents`              },
  { name:"Desktop",   icon:"🖥",  path:`C:\\Users\\manim\\OneDrive\\Documents\\Desktop`    },
  { name:"Pictures",  icon:"🖼",  path:`C:\\Users\\manim\\OneDrive\\Pictures`              },
  { name:"Videos",    icon:"🎬", path:`C:\\Users\\manim\\Videos`                          },
  { name:"Music",     icon:"🎵", path:`C:\\Users\\manim\\Music`                           },
];

  const quickCommands = [
    "What time is it","Send hi to AMMA on WhatsApp",
    "Call AMMA on WhatsApp","Battery status","Take screenshot"
  ];

  const folders = fileItems.filter(i=>i.isDir);
  const files   = fileItems.filter(i=>!i.isDir);

  return (
    <div className="min-h-screen bg-[#0f0f1a] flex flex-col">

      {/* Navbar */}
      <nav className="bg-[#1a1a2e] border-b border-purple-900/40 px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-8 h-8 bg-purple-600 rounded-lg flex items-center justify-center text-white font-bold text-xs">AI</div>
          <div className="hidden sm:block">
            <p className="text-white font-bold text-sm leading-none">Accessibility Assistant</p>
            <p className="text-gray-500 text-xs">Just speak naturally!</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <GmailConnect onConnected={e=>console.log("Gmail:",e)}/>
          <button onClick={()=>setCallMode(true)} className="text-gray-400 hover:text-green-400 transition-colors" title="Hands-Free">
            <Phone className="w-5 h-5"/>
          </button>
          <button onClick={openFileExplorer} className="text-gray-400 hover:text-yellow-400 transition-colors" title="Files">
            <FolderOpen className="w-5 h-5"/>
          </button>
          <button onClick={()=>window.location.href="/settings"} className="text-gray-400 hover:text-white transition-colors">
            <Settings className="w-5 h-5"/>
          </button>
          <button onClick={()=>window.location.href="/"} className="text-gray-400 hover:text-red-400 transition-colors">
            <LogOut className="w-5 h-5"/>
          </button>
        </div>
      </nav>

      {/* ── FILE EXPLORER PANEL ── */}
      <AnimatePresence>
        {showFiles && (
          <motion.div
            initial={{height:0,opacity:0}}
            animate={{height:"55vh",opacity:1}}
            exit={{height:0,opacity:0}}
            className="bg-[#12121f] border-b border-purple-900/40 overflow-hidden flex flex-col">

            {/* Header */}
            <div className="flex items-center gap-2 px-3 py-2 border-b border-purple-900/20 bg-[#1a1a2e] flex-shrink-0">
              <button onClick={()=>{setCurrentPath("");setBreadcrumbs([]);setFileItems([]);}}
                className="text-gray-400 hover:text-white p-1 transition-colors">
                <HardDrive className="w-4 h-4"/>
              </button>
              {breadcrumbs.length>0&&(
                <button onClick={()=>{
                  const prev=breadcrumbs[breadcrumbs.length-2];
                  if(prev) loadFolder(prev.path);
                  else{setCurrentPath("");setBreadcrumbs([]);setFileItems([]);}
                }} className="text-gray-400 hover:text-white p-1 transition-colors">
                  <ArrowLeft className="w-4 h-4"/>
                </button>
              )}
              <div className="flex items-center gap-1 flex-1 overflow-x-auto text-xs">
                {breadcrumbs.map((b,i)=>(
                  <span key={i} className="flex items-center gap-1 text-gray-400 shrink-0">
                    {i>0&&<span className="text-gray-600">/</span>}
                    <button onClick={()=>loadFolder(b.path)} className="hover:text-white transition-colors">{b.name}</button>
                  </span>
                ))}
              </div>
              <button onClick={()=>setShowFiles(false)}
                className="text-gray-400 hover:text-white p-1 shrink-0 transition-colors">
                <X className="w-4 h-4"/>
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-3">
              {fileLoading ? (
                <div className="flex items-center justify-center h-32">
                  <div className="w-6 h-6 border-2 border-purple-500 border-t-transparent rounded-full animate-spin"/>
                </div>

              ) : currentPath==="" ? (
                /* Drives + Quick Access */
                <div>
                  {drives.length>0&&(
                    <>
                      <p className="text-gray-500 text-xs uppercase tracking-wider mb-2">Drives</p>
                      <div className="grid grid-cols-3 md:grid-cols-6 gap-2 mb-4">
                        {drives.map((d:any)=>(
                          <button key={d.name||d.label}
                            onClick={()=>loadFolder(d.name||(d.label+"\\"))}
                            className="bg-[#1a1a2e] border border-purple-900/30 rounded-xl p-2 flex flex-col items-center gap-1 hover:border-purple-500/50 transition-all">
                            <HardDrive className="w-5 h-5 text-purple-400"/>
                            <span className="text-white text-xs font-medium">{d.name||d.label}</span>
                            {d.free&&<span className="text-green-400 text-xs">{d.free}</span>}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  <p className="text-gray-500 text-xs uppercase tracking-wider mb-2">Quick Access</p>
                  <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
                    {quickFolders.map(f=>(
                      <button key={f.name} onClick={()=>loadFolder(f.path)}
                        className="bg-[#1a1a2e] border border-purple-900/30 rounded-xl p-2 flex flex-col items-center gap-1 hover:border-purple-500/50 transition-all">
                        <span className="text-lg">{f.icon}</span>
                        <span className="text-white text-xs">{f.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

              ) : fileItems.length===0 ? (
                <p className="text-gray-500 text-sm text-center py-8">This folder is empty</p>

              ) : (
                <div className="space-y-3">

                  {/* FOLDERS */}
                  {folders.length>0&&(
                    <div>
                      <p className="text-gray-500 text-xs uppercase tracking-wider mb-1.5">
                        Folders ({folders.length})
                      </p>
                      <div className="space-y-1.5">
 {files.map(item=>(
  <div key={item.path}
    className="group flex items-center gap-2 px-3 py-2 bg-[#1a1a2e] border border-purple-900/20 rounded-xl hover:border-purple-500/40 transition-all">
    {getFileIcon(item.name)}
    <div className="flex-1 min-w-0">
      <p className="text-white text-xs font-medium truncate">{item.name}</p>
      <p className="text-gray-600 text-xs">{item.size} • {item.modified}</p>
    </div>
    {/* Hover buttons — right side, icons only */}
    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
      <button onClick={()=>openFile(item)} title="Open"
        className="p-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-lg transition-colors">
        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/>
        </svg>
      </button>
      <button onClick={()=>{setSendModal(item);setSendTarget("");setSendPlat("email");}} title="Send"
        className="p-1.5 bg-green-600 hover:bg-green-500 text-white rounded-lg transition-colors">
        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"/>
        </svg>
      </button>
      <button onClick={()=>{setRenaming(item);setNewName(item.name);}} title="Rename"
        className="p-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors">
        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
        </svg>
      </button>
      <button onClick={()=>deleteFile(item)} title="Delete"
        className="p-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg transition-colors">
        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
        </svg>
      </button>
    </div>
  </div>
))}
{folders.map(item=>(
  <div key={item.path}
    className="group flex items-center gap-2 px-3 py-2 bg-[#1a1a2e] border border-purple-900/20 rounded-xl hover:border-purple-500/40 transition-all cursor-pointer"
    onClick={()=>loadFolder(item.path)}>
    <Folder className="w-4 h-4 text-yellow-400 shrink-0"/>
    <div className="flex-1 min-w-0">
      <p className="text-white text-xs font-medium truncate">{item.name}</p>
      <p className="text-gray-600 text-xs">{item.modified}</p>
    </div>
    {/* Hover buttons — icons only */}
    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
      onClick={e=>e.stopPropagation()}>
      <button onClick={()=>loadFolder(item.path)} title="Open"
        className="p-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-lg transition-colors">
        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 19a2 2 0 01-2-2V7a2 2 0 012-2h4l2 2h4a2 2 0 012 2v1M5 19h14a2 2 0 002-2v-5a2 2 0 00-2-2H9a2 2 0 00-2 2v5a2 2 0 01-2 2z"/>
        </svg>
      </button>
      <button onClick={()=>{setRenaming(item);setNewName(item.name);}} title="Rename"
        className="p-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors">
        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
        </svg>
      </button>
      <button onClick={()=>deleteFile(item)} title="Delete"
        className="p-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg transition-colors">
        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
        </svg>
      </button>
    </div>
  </div>
))}
                      </div>
                    </div>
                  )}

                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 max-w-4xl mx-auto w-full">
        <AnimatePresence initial={false}>
          {messages.map(msg=>(
            <motion.div key={msg.id}
              initial={{opacity:0,y:10}} animate={{opacity:1,y:0}}
              className={`flex ${msg.from==="user"?"justify-end":"justify-start"}`}>
              <div className="max-w-xs md:max-w-xl">
                {msg.from==="assistant"&&(
                  <div className="flex items-center gap-2 mb-1">
                    <div className="w-5 h-5 bg-purple-600 rounded-full flex items-center justify-center text-white text-xs font-bold">A</div>
                    <span className="text-gray-500 text-xs">Assistant • {msg.time}</span>
                  </div>
                )}
                <div className={`px-4 py-3 rounded-2xl text-sm whitespace-pre-wrap leading-relaxed ${
                  msg.from==="user"
                    ?"bg-purple-600 text-white rounded-br-sm"
                    :"bg-[#1a1a2e] text-gray-200 border border-purple-900/40 rounded-bl-sm"
                }`}>
                  {msg.text}
                  {msg.showDownload&&msg.downloadUrl&&(
                    <div className="mt-3 p-3 bg-orange-900/30 border border-orange-700/40 rounded-xl">
                      <p className="text-orange-200 text-xs mb-2">Want to download {msg.appName}?</p>
                      <button onClick={()=>window.open(msg.downloadUrl,"_blank")}
                        className="flex items-center gap-1.5 bg-orange-600 hover:bg-orange-500 text-white text-xs px-3 py-1.5 rounded-lg transition-colors">
                        <Download className="w-3 h-3"/> Find & Download {msg.appName}
                      </button>
                    </div>
                  )}
                </div>
                {msg.from==="user"&&<p className="text-gray-600 text-xs mt-1 text-right">{msg.time}</p>}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {loading&&(
          <div className="flex justify-start">
            <div className="bg-[#1a1a2e] border border-purple-900/40 px-4 py-3 rounded-2xl">
              <div className="flex gap-1.5 items-center">
                {[0,1,2].map(i=>(
                  <motion.div key={i} animate={{y:[0,-5,0]}}
                    transition={{duration:0.5,repeat:Infinity,delay:i*0.15}}
                    className="w-2 h-2 bg-purple-400 rounded-full"/>
                ))}
                <span className="text-gray-500 text-xs ml-1">Working...</span>
              </div>
            </div>
          </div>
        )}
        <div ref={bottomRef}/>
      </div>

      {/* Quick commands */}
      <div className="px-4 pb-2 max-w-4xl mx-auto w-full">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {quickCommands.map(cmd=>(
            <button key={cmd} onClick={()=>processCommand(cmd)} disabled={loading}
              className="shrink-0 text-xs bg-[#1a1a2e] text-gray-300 border border-purple-900/40 px-3 py-1.5 rounded-full hover:border-purple-500/60 hover:text-white transition-all disabled:opacity-50">
              {cmd}
            </button>
          ))}
        </div>
      </div>

      {/* Input bar */}
      <div className="bg-[#1a1a2e] border-t border-purple-900/40 p-4">
        <div className="flex items-center gap-3 max-w-4xl mx-auto">
          <motion.button whileTap={{scale:0.9}} onClick={startListening}
            className={`p-4 rounded-2xl transition-all shrink-0 ${
              listening
                ?"bg-red-500 text-white shadow-lg shadow-red-500/30"
                :"bg-purple-600 hover:bg-purple-500 text-white"
            }`}>
            <Mic className="w-6 h-6"/>
          </motion.button>

          <input value={input} onChange={e=>setInput(e.target.value)}
            onKeyDown={e=>{if(e.key==="Enter")processCommand(input);}}
            placeholder={listening?"Listening...":"Click mic and speak, or type here..."}
            disabled={loading}
            className="flex-1 bg-[#0f0f1a] text-white placeholder-gray-500 border border-purple-900/40 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-purple-500 disabled:opacity-60"/>

          <motion.button whileTap={{scale:0.9}} onClick={()=>processCommand(input)}
            disabled={loading||!input.trim()}
            className="p-3 bg-purple-600 hover:bg-purple-500 text-white rounded-xl transition-colors shrink-0 disabled:opacity-50">
            <Send className="w-5 h-5"/>
          </motion.button>

          <motion.button whileTap={{scale:0.9}}
            onClick={()=>{const last=messages.filter(m=>m.from==="assistant").at(-1);if(last)speak(cleanForSpeech(last.text));}}
            className="p-3 bg-[#0f0f1a] border border-purple-900/40 text-purple-300 hover:text-white rounded-xl transition-colors shrink-0">
            <Volume2 className="w-5 h-5"/>
          </motion.button>
        </div>

        {listening&&(
          <motion.div initial={{opacity:0,y:5}} animate={{opacity:1,y:0}}
            className="flex flex-col items-center gap-1 mt-3">
            <div className="flex gap-0.5">
              {[...Array(9)].map((_,i)=>(
                <motion.div key={i} animate={{scaleY:[0.2,1,0.2]}}
                  transition={{duration:0.5,repeat:Infinity,delay:i*0.06}}
                  className="w-1.5 h-6 bg-red-400 rounded-full"/>
              ))}
            </div>
            <span className="text-red-400 text-xs font-medium">Listening — speak your full sentence!</span>
          </motion.div>
        )}
      </div>

      {/* ── Rename Modal ── */}
      <AnimatePresence>
        {renaming&&(
          <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
            className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50"
            onClick={()=>setRenaming(null)}>
            <motion.div initial={{scale:0.9}} animate={{scale:1}}
              className="bg-[#1a1a2e] border border-purple-900/40 rounded-2xl p-6 w-full max-w-sm"
              onClick={e=>e.stopPropagation()}>
              <h3 className="text-white font-bold mb-1">Rename</h3>
              <p className="text-gray-500 text-xs mb-4 truncate">{renaming.name}</p>
              <input value={newName} onChange={e=>setNewName(e.target.value)}
                onKeyDown={e=>{if(e.key==="Enter")doRename();if(e.key==="Escape")setRenaming(null);}}
                className="w-full bg-[#0f0f1a] text-white border border-purple-900/40 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-purple-500 mb-4"
                autoFocus/>
              <div className="flex gap-3">
                <button onClick={()=>setRenaming(null)}
                  className="flex-1 py-2.5 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-xl text-sm">Cancel</button>
                <button onClick={doRename}
                  className="flex-1 py-2.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-sm font-semibold">Rename</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Send File Modal ── */}
      <AnimatePresence>
        {sendModal&&(
          <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
            className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
            <motion.div initial={{scale:0.85,y:20}} animate={{scale:1,y:0}}
              className="bg-[#1a1a2e] border border-purple-900/40 rounded-3xl p-6 w-full max-w-sm">
              {sendDone ? (
                <div className="flex flex-col items-center py-8 gap-4">
                  <motion.div initial={{scale:0}} animate={{scale:1}} transition={{type:"spring",stiffness:200}}
                    className="w-16 h-16 rounded-full bg-green-600 flex items-center justify-center">
                    <span className="text-white text-2xl">✓</span>
                  </motion.div>
                  <p className="text-white font-bold text-lg">Sent!</p>
                </div>
              ):(
                <>
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-white font-bold">Send File</h3>
                      <p className="text-gray-500 text-xs truncate max-w-[200px]">{sendModal.name}</p>
                    </div>
                    <button onClick={()=>{setSendModal(null);setSendTarget("");}}
                      className="text-gray-400 hover:text-white"><X className="w-5 h-5"/></button>
                  </div>

                  <div className="flex gap-2 mb-4">
                    <button onClick={()=>setSendPlat("email")}
                      className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all ${sendPlat==="email"?"bg-blue-600 text-white":"bg-[#0f0f1a] text-gray-400 border border-gray-700"}`}>
                      📧 Gmail
                    </button>
                    <button onClick={()=>setSendPlat("whatsapp")}
                      className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all ${sendPlat==="whatsapp"?"bg-green-600 text-white":"bg-[#0f0f1a] text-gray-400 border border-gray-700"}`}>
                      💬 WhatsApp
                    </button>
                  </div>

                  {sendPlat==="email"&&(
                    <div className={`mb-3 px-3 py-2 rounded-xl text-xs flex items-center gap-2 ${getGmailToken()?"bg-green-900/20 border border-green-700/30 text-green-300":"bg-orange-900/20 border border-orange-700/30 text-orange-300"}`}>
                      {getGmailToken()?<>✓ Gmail connected!</>:<>Connect Gmail in dashboard first</>}
                    </div>
                  )}

                  <label className="text-gray-500 text-xs uppercase tracking-wider mb-1 block">
                    {sendPlat==="email"?"Email address":"WhatsApp contact name"}
                  </label>
                  <input value={sendTarget} onChange={e=>setSendTarget(e.target.value)}
                    onKeyDown={e=>{if(e.key==="Enter")doSendFile();}}
                    placeholder={sendPlat==="email"?"example@gmail.com":"e.g. AMMA"}
                    className="w-full bg-[#0f0f1a] text-white border border-purple-900/30 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-purple-500 mb-4"/>

                  <div className="grid grid-cols-2 gap-3">
                    <button onClick={()=>{setSendModal(null);setSendTarget("");}}
                      className="py-3 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-2xl text-sm">Cancel</button>
                    <button onClick={doSendFile} disabled={sending||!sendTarget.trim()}
                      className={`py-3 text-white rounded-2xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50 transition-colors ${sendPlat==="email"?"bg-blue-600 hover:bg-blue-500":"bg-green-600 hover:bg-green-500"}`}>
                      {sending?(
                        <motion.div animate={{rotate:360}} transition={{duration:1,repeat:Infinity,ease:"linear"}}
                          className="w-4 h-4 border-2 border-white border-t-transparent rounded-full"/>
                      ):<><Send className="w-4 h-4"/>Send</>}
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modals */}
      <AnimatePresence>
        {callMode&&<VoiceCallMode onClose={()=>setCallMode(false)} onCommand={processCommand}/>}
      </AnimatePresence>

      <AnimatePresence>
        {msgModal&&(
          <AutoMessageModal
            platform={msgModal.platform} contact={msgModal.contact}
            message={msgModal.message} phone={msgModal.phone} email={msgModal.email}
            onClose={()=>setMsgModal(null)}
            onSent={result=>{setMsgModal(null);addBotMsg(result);}}/>
        )}
      </AnimatePresence>

    </div>
  );
}