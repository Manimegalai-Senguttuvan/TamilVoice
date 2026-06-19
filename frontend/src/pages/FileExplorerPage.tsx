import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Folder, ArrowLeft, HardDrive,
  RefreshCw, Home, ChevronRight, FileText,
  Image, Music, Video, Archive, Code, Table,
  Loader, Send, Check, X, Mail, MessageCircle
} from "lucide-react";
import { sendGmailAuto, getGmailToken } from "../services/gmailService";

interface FileItem {
  name: string; path: string; isDir: boolean;
  size?: string; modified?: string;
}
interface Drive {
  name: string; label: string; free: string; total: string;
}

const WA       = "http://localhost:5000/api/whatsapp";
const HOME     = "C:\\Users\\manim";
const ONEDRIVE = "C:\\Users\\manim\\OneDrive";

const QUICK = [
  { name:"Downloads", icon:"⬇️", path:`${HOME}\\Downloads`               },
  { name:"Documents", icon:"📄", path:`${ONEDRIVE}\\Documents`           },
  { name:"Desktop",   icon:"🖥",  path:`${ONEDRIVE}\\Documents\\Desktop`  },
  { name:"Pictures",  icon:"🖼",  path:`${ONEDRIVE}\\Pictures`            },
  { name:"Videos",    icon:"🎬", path:`${HOME}\\Videos`                  },
  { name:"Music",     icon:"🎵", path:`${HOME}\\Music`                   },
  { name:"OneDrive",  icon:"☁️",  path:`${ONEDRIVE}`                     },
];

export default function FileExplorerPage() {
  const [items, setItems]       = useState<FileItem[]>([]);
  const [drives, setDrives]     = useState<Drive[]>([]);
  const [loading, setLoading]   = useState(true);
  const [curPath, setCurPath]   = useState("");
  const [crumbs, setCrumbs]     = useState<{name:string,path:string}[]>([]);
  const [renaming, setRenaming] = useState<FileItem|null>(null);
  const [newName, setNewName]   = useState("");
  const [msg, setMsg]           = useState("");
  const [showSend, setShowSend] = useState(false);
  const [sendItem, setSendItem] = useState<FileItem|null>(null);
  const [target, setTarget]     = useState("");
  const [plat, setPlat]         = useState<"email"|"whatsapp">("email");
  const [sending, setSending]   = useState(false);
  const [sent, setSent]         = useState(false);
  const [voicing, setVoicing]   = useState(false);
  const recRef = useRef<any>(null);

  useEffect(() => { loadDrives(); }, []);

  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(""), 4000);
  };

  const speak = (t: string) => {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(
      t.replace(/[✅❌📁📄🖥🖼🎬🎵☁️⬇️]/g, "").trim()
    );
    u.lang = "en-IN"; u.rate = 1.0;
    window.speechSynthesis.speak(u);
  };

  // ── Load drives ────────────────────────────────────────────────────────
  const loadDrives = async () => {
    setLoading(true);
    setCurPath(""); setCrumbs([]); setItems([]);
    try {
      const r = await fetch(`${WA}/drives`);
      const d = await r.json();
      if (d.drives?.length > 0) {
        setDrives(d.drives);
        setLoading(false);
        return;
      }
    } catch {}
    setDrives([
      { name:"C:\\", label:"C", free:"", total:"" },
      { name:"D:\\", label:"D", free:"", total:"" },
    ]);
    setLoading(false);
  };

  // ── Load folder ────────────────────────────────────────────────────────
  const loadFolder = async (path: string) => {
    setLoading(true);
    setCurPath(path);
    setItems([]);
    try {
      const r = await fetch(
        `${WA}/list-folder?path=${encodeURIComponent(path)}`
      );
      const d = await r.json();
      if (d.items) {
        setItems(d.items);
      } else {
        flash(`Error: ${d.error || "Could not load folder"}`);
      }
    } catch {
      flash("Backend not connected. Run: dotnet run");
    }
    const parts = path.replace(/\\/g, "/").split("/").filter(Boolean);
    setCrumbs(parts.map((p, i) => ({
      name: p,
      path: parts.slice(0, i + 1).join("\\")
    })));
    setLoading(false);
  };

  // ── Open file ──────────────────────────────────────────────────────────
  const openItem = async (item: FileItem) => {
    if (item.isDir) { loadFolder(item.path); return; }
    try {
      await fetch(`${WA}/open-file`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: item.path })
      });
      flash(`Opened: ${item.name}`);
      speak(`Opened ${item.name}`);
    } catch {
      flash("Could not open file.");
    }
  };

  // ── Delete ─────────────────────────────────────────────────────────────
  const deleteItem = async (item: FileItem) => {
    if (!window.confirm(`Delete "${item.name}"?\nThis cannot be undone.`)) return;
    try {
      const r = await fetch(`${WA}/delete`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: item.path })
      });
      const d = await r.json();
      flash(d.message || "Deleted!");
      speak("Deleted!");
      loadFolder(curPath);
    } catch {
      flash("Could not delete.");
    }
  };

  // ── Rename ─────────────────────────────────────────────────────────────
  const doRename = async () => {
    if (!renaming || !newName.trim()) return;
    try {
      const r = await fetch(`${WA}/rename`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: renaming.path, newName })
      });
      const d = await r.json();
      flash(d.message || "Renamed!");
      speak(`Renamed to ${newName}`);
      loadFolder(curPath);
    } catch {
      flash("Could not rename.");
    }
    setRenaming(null);
    setNewName("");
  };

  // ── Open send modal ────────────────────────────────────────────────────
  const openSend = (item: FileItem) => {
    setSendItem(item);
    setTarget("");
    setPlat("email");
    setShowSend(true);
  };

  // ── Send file ──────────────────────────────────────────────────────────
  const doSend = async () => {
    if (!sendItem) return;
    if (!target.trim()) { speak("Please enter who to send to."); return; }
    setSending(true);
    speak(`Sending ${sendItem.name} to ${target}`);

    if (plat === "email") {
      const token = getGmailToken();
      if (!token) {
        flash("Gmail not connected. Connect Gmail in dashboard first.");
        speak("Gmail not connected.");
        setSending(false);
        return;
      }
      try {
        const r = await fetch(
          `${WA}/download?path=${encodeURIComponent(sendItem.path)}`
        );
        if (!r.ok) throw new Error(`Download failed: ${r.status}`);
        const blob = await r.blob();
        const file = new File([blob], sendItem.name, {
          type: blob.type || "application/octet-stream"
        });
        const res = await sendGmailAuto(
          target,
          `File: ${sendItem.name}`,
          `Hello,\n\nPlease find attached: ${sendItem.name}\n\nSent via Accessibility Assistant.`,
          [file]
        );
        flash(res.message);
        speak(res.success ? `${sendItem.name} sent to ${target}!` : res.message);
      } catch (e: any) {
        flash(`Email error: ${e.message}`);
        speak("Could not send email.");
      }
    } else {
      try {
        const r = await fetch(`${WA}/send-file`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contact: target, phone: "", filePath: sendItem.path
          })
        });
        const d = await r.json();
        flash(d.message);
        speak(d.message);
      } catch {
        flash("Backend not connected.");
      }
    }

    setSending(false);
    setSent(true);
    speak("Done!");
    setTimeout(() => {
      setShowSend(false);
      setSent(false);
      setSendItem(null);
      setTarget("");
    }, 2500);
  };

  // ── Voice input ────────────────────────────────────────────────────────
  const startVoice = () => {
    const SR = (window as any).SpeechRecognition ||
               (window as any).webkitSpeechRecognition;
    if (!SR) return;
    const r = new SR();
    r.lang = "en-IN"; r.continuous = false; r.interimResults = false;
    r.onstart  = () => setVoicing(true);
    r.onresult = (e: any) => {
      const t = e.results[0][0].transcript.toLowerCase()
        .replace(/\s+at\s+/g, "@")
        .replace(/\s+dot\s+/g, ".")
        .replace(/\s/g, "");
      setTarget(t);
      speak(`Set to ${t}`);
    };
    r.onerror = () => setVoicing(false);
    r.onend   = () => setVoicing(false);
    recRef.current = r;
    try { r.start(); } catch {}
  };

  // ── File icon ──────────────────────────────────────────────────────────
  const getIcon = (name: string) => {
    const e = (name.split(".").pop() || "").toLowerCase();
    if (["jpg","jpeg","png","gif","webp","svg"].includes(e))
      return <Image className="w-5 h-5 text-pink-400 shrink-0"/>;
    if (["mp4","mkv","avi","mov"].includes(e))
      return <Video className="w-5 h-5 text-red-400 shrink-0"/>;
    if (["mp3","wav","flac","aac"].includes(e))
      return <Music className="w-5 h-5 text-green-400 shrink-0"/>;
    if (["zip","rar","7z","tar"].includes(e))
      return <Archive className="w-5 h-5 text-yellow-400 shrink-0"/>;
    if (["js","ts","py","cs","html","css","json"].includes(e))
      return <Code className="w-5 h-5 text-blue-400 shrink-0"/>;
    if (["xls","xlsx","csv"].includes(e))
      return <Table className="w-5 h-5 text-green-500 shrink-0"/>;
    return <FileText className="w-5 h-5 text-gray-400 shrink-0"/>;
  };

  const goBack = () => {
    const p = crumbs[crumbs.length - 2];
    if (p) loadFolder(p.path);
    else { setCurPath(""); setCrumbs([]); setItems([]); }
  };

  const folders = items.filter(i => i.isDir);
  const files   = items.filter(i => !i.isDir);

  return (
    <div className="min-h-screen bg-[#0f0f1a] flex flex-col">

      {/* Navbar */}
      <nav className="bg-[#1a1a2e] border-b border-purple-900/40 px-4 py-3 flex items-center gap-2">
        <button
          onClick={() => window.location.href = "/dashboard"}
          className="text-gray-400 hover:text-white p-1.5 rounded-lg hover:bg-purple-900/30 transition-all shrink-0">
          <ArrowLeft className="w-5 h-5"/>
        </button>
        <div className="flex items-center gap-1 flex-1 overflow-x-auto">
          <button onClick={loadDrives}
            className="text-gray-400 hover:text-purple-400 p-1.5 rounded-lg shrink-0">
            <Home className="w-4 h-4"/>
          </button>
          {crumbs.map((b, i) => (
            <div key={i} className="flex items-center gap-1 shrink-0">
              <ChevronRight className="w-3 h-3 text-gray-600"/>
              <button onClick={() => loadFolder(b.path)}
                className="text-xs text-gray-400 hover:text-purple-400 px-2 py-1 rounded whitespace-nowrap">
                {b.name}
              </button>
            </div>
          ))}
        </div>
        <button
          onClick={() => curPath ? loadFolder(curPath) : loadDrives()}
          className="text-gray-400 hover:text-white p-1.5 rounded-lg shrink-0">
          <RefreshCw className="w-4 h-4"/>
        </button>
      </nav>

      <AnimatePresence>
        {msg && (
          <motion.div
            initial={{ opacity:0, y:-10 }}
            animate={{ opacity:1, y:0 }}
            exit={{ opacity:0 }}
            className="bg-purple-900/40 border-b border-purple-700/40 px-4 py-2 text-purple-200 text-sm text-center">
            {msg}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Content */}
      <div className="flex-1 p-4 overflow-y-auto">

        {/* Loading */}
        {loading ? (
          <div className="flex items-center justify-center h-48">
            <div className="flex flex-col items-center gap-3">
              <Loader className="w-8 h-8 text-purple-400 animate-spin"/>
              <p className="text-gray-400 text-sm">Loading...</p>
            </div>
          </div>

        /* Home screen */
        ) : curPath === "" ? (
          <div>
            <p className="text-gray-400 text-xs uppercase tracking-wider mb-3 font-medium">
              Drives
            </p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
              {drives.map(d => (
                <motion.button key={d.name}
                  whileHover={{ scale:1.02 }} whileTap={{ scale:0.98 }}
                  onClick={() => loadFolder(d.name)}
                  className="bg-[#1a1a2e] border border-purple-900/40 rounded-xl p-4 flex flex-col items-center gap-2 hover:border-purple-500/50 transition-all">
                  <HardDrive className="w-8 h-8 text-purple-400"/>
                  <p className="text-white text-sm font-bold">{d.name}</p>
                  {d.free  && <p className="text-green-400 text-xs">{d.free} free</p>}
                  {d.total && <p className="text-gray-500 text-xs">{d.total}</p>}
                </motion.button>
              ))}
            </div>

            <p className="text-gray-400 text-xs uppercase tracking-wider mb-3 font-medium">
              Quick Access
            </p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {QUICK.map(f => (
                <motion.button key={f.name}
                  whileHover={{ scale:1.01 }} whileTap={{ scale:0.99 }}
                  onClick={() => loadFolder(f.path)}
                  className="bg-[#1a1a2e] border border-purple-900/40 rounded-xl p-3 flex items-center gap-3 hover:border-purple-500/40 transition-all">
                  <span className="text-xl shrink-0">{f.icon}</span>
                  <div className="text-left min-w-0">
                    <p className="text-white text-sm font-medium">{f.name}</p>
                    <p className="text-gray-600 text-xs truncate">{f.path}</p>
                  </div>
                </motion.button>
              ))}
            </div>
          </div>

        /* Folder contents */
        ) : (
          <div>
            <button onClick={goBack}
              className="flex items-center gap-2 text-gray-400 hover:text-white text-sm mb-4 px-2 py-1 rounded hover:bg-purple-900/20 transition-colors">
              <ArrowLeft className="w-4 h-4"/> Back
            </button>

            {items.length === 0 ? (
              <div className="text-center text-gray-500 py-16">
                <Folder className="w-16 h-16 mx-auto mb-3 opacity-20"/>
                <p className="text-base">This folder is empty</p>
                <p className="text-xs text-gray-700 mt-1">{curPath}</p>
              </div>
            ) : (
              <div className="space-y-4">

                {/* ── FOLDERS ── */}
                {folders.length > 0 && (
                  <div>
                    <p className="text-gray-500 text-xs uppercase tracking-wider mb-2 font-medium">
                      Folders ({folders.length})
                    </p>
                    <div className="space-y-2">
                      {folders.map(item => (
                        <div key={item.path}
                          className="rounded-xl bg-[#1a1a2e] border border-purple-900/30 p-3">
                          {/* Info row */}
                          <div className="flex items-center gap-2 mb-2">
                            <Folder className="w-5 h-5 text-yellow-400 shrink-0"/>
                            <p className="text-white text-sm font-medium flex-1 truncate">
                              {item.name}
                            </p>
                            <p className="text-gray-600 text-xs shrink-0">{item.modified}</p>
                          </div>
                          {/* Buttons — ALWAYS VISIBLE */}
                          <div className="flex gap-2">
                            <button
                              onClick={() => loadFolder(item.path)}
                              className="flex-1 py-2 bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold rounded-lg transition-colors">
                              📂 Open
                            </button>
                            <button
                              onClick={() => { setRenaming(item); setNewName(item.name); }}
                              className="flex-1 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg transition-colors">
                              ✏️ Rename
                            </button>
                            <button
                              onClick={() => deleteItem(item)}
                              className="flex-1 py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-semibold rounded-lg transition-colors">
                              🗑️ Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ── FILES ── */}
                {files.length > 0 && (
                  <div>
                    <p className="text-gray-500 text-xs uppercase tracking-wider mb-2 font-medium">
                      Files ({files.length})
                    </p>
                    <div className="space-y-2">
                      {files.map(item => (
                        <div key={item.path}
                          className="rounded-xl bg-[#1a1a2e] border border-purple-900/30 p-3">
                          {/* Info row */}
                          <div className="flex items-center gap-2 mb-2">
                            {getIcon(item.name)}
                            <div className="flex-1 min-w-0">
                              <p className="text-white text-sm font-medium truncate">
                                {item.name}
                              </p>
                              <p className="text-gray-500 text-xs">
                                {item.size} • {item.modified}
                              </p>
                            </div>
                          </div>
                          {/* Buttons — ALWAYS VISIBLE, 4 buttons */}
                          <div className="grid grid-cols-4 gap-1.5">
                            <button
                              onClick={() => openItem(item)}
                              className="py-2 bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold rounded-lg transition-colors">
                              📄 Open
                            </button>
                            <button
                              onClick={() => openSend(item)}
                              className="py-2 bg-green-600 hover:bg-green-500 text-white text-xs font-semibold rounded-lg transition-colors">
                              📤 Send
                            </button>
                            <button
                              onClick={() => { setRenaming(item); setNewName(item.name); }}
                              className="py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg transition-colors">
                              ✏️ Rename
                            </button>
                            <button
                              onClick={() => deleteItem(item)}
                              className="py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-semibold rounded-lg transition-colors">
                              🗑️ Delete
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
        )}
      </div>

      {/* ── Rename Modal ── */}
      <AnimatePresence>
        {renaming && (
          <motion.div initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}
            className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50"
            onClick={() => setRenaming(null)}>
            <motion.div initial={{ scale:0.9 }} animate={{ scale:1 }}
              className="bg-[#1a1a2e] border border-purple-900/40 rounded-2xl p-6 w-full max-w-sm"
              onClick={e => e.stopPropagation()}>
              <h3 className="text-white font-bold text-lg mb-1">Rename</h3>
              <p className="text-gray-500 text-xs mb-4 truncate">{renaming.name}</p>
              <input
                value={newName}
                onChange={e => setNewName(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter") doRename();
                  if (e.key === "Escape") setRenaming(null);
                }}
                className="w-full bg-[#0f0f1a] text-white border border-purple-900/40 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-purple-500 mb-4"
                autoFocus/>
              <div className="flex gap-3">
                <button onClick={() => setRenaming(null)}
                  className="flex-1 py-2.5 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-xl text-sm">
                  Cancel
                </button>
                <button onClick={doRename}
                  className="flex-1 py-2.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-sm font-semibold">
                  Rename
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Send Modal ── */}
      <div className="hidden md:block"></div>
      <AnimatePresence>
        {showSend && (
          <motion.div initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}
            className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-50">
            <motion.div initial={{ scale:0.85, y:20 }} animate={{ scale:1, y:0 }}
              className="bg-[#1a1a2e] border border-purple-900/40 rounded-3xl p-6 w-full max-w-sm">

              {sent ? (
                <div className="flex flex-col items-center py-8 gap-4">
                  <motion.div initial={{ scale:0 }} animate={{ scale:1 }}
                    transition={{ type:"spring", stiffness:200 }}
                    className="w-20 h-20 rounded-full bg-green-600 flex items-center justify-center">
                    <Check className="w-10 h-10 text-white"/>
                  </motion.div>
                  <p className="text-white font-bold text-xl">Sent!</p>
                  <p className="text-gray-400 text-sm">{sendItem?.name}</p>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-white font-bold text-lg">Send File</h3>
                      {sendItem && (
                        <p className="text-gray-500 text-xs mt-0.5 truncate max-w-[220px]">
                          {sendItem.name}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => { setShowSend(false); setSendItem(null); setTarget(""); }}
                      className="text-gray-400 hover:text-white p-1">
                      <X className="w-5 h-5"/>
                    </button>
                  </div>

                  {/* Platform toggle */}
                  <div className="flex gap-2 mb-4">
                    <button onClick={() => setPlat("email")}
                      className={`flex-1 py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all ${
                        plat === "email"
                          ? "bg-blue-600 text-white"
                          : "bg-[#0f0f1a] text-gray-400 border border-gray-700 hover:border-blue-500"
                      }`}>
                      <Mail className="w-4 h-4"/> Gmail
                    </button>
                    <button onClick={() => setPlat("whatsapp")}
                      className={`flex-1 py-3 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all ${
                        plat === "whatsapp"
                          ? "bg-green-600 text-white"
                          : "bg-[#0f0f1a] text-gray-400 border border-gray-700 hover:border-green-500"
                      }`}>
                      <MessageCircle className="w-4 h-4"/> WhatsApp
                    </button>
                  </div>

                  {/* Gmail status */}
                  {plat === "email" && (
                    <div className={`mb-4 px-3 py-2.5 rounded-xl text-xs flex items-center gap-2 ${
                      getGmailToken()
                        ? "bg-green-900/20 border border-green-700/30 text-green-300"
                        : "bg-orange-900/20 border border-orange-700/30 text-orange-300"
                    }`}>
                      {getGmailToken()
                        ? <><Check className="w-3.5 h-3.5 shrink-0"/> Gmail connected — will send automatically!</>
                        : <>Connect Gmail in dashboard first</>}
                    </div>
                  )}

                  <label className="text-gray-500 text-xs uppercase tracking-wider mb-1.5 block">
                    {plat === "email" ? "Email address" : "WhatsApp contact name"}
                  </label>
                  <div className="flex gap-2 mb-2">
                    <input
                      value={target}
                      onChange={e => setTarget(e.target.value)}
                      onKeyDown={e => { if (e.key === "Enter") doSend(); }}
                      placeholder={plat === "email" ? "example@gmail.com" : "Contact name e.g. AMMA"}
                      className="flex-1 bg-[#0f0f1a] text-white border border-purple-900/30 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-purple-500"/>
                    <button onClick={startVoice}
                      className={`p-3 rounded-xl text-lg transition-all ${
                        voicing
                          ? "bg-red-500 text-white animate-pulse"
                          : "bg-purple-900/50 text-purple-300 hover:bg-purple-700"
                      }`}>
                      🎙
                    </button>
                  </div>

                  {plat === "email" && (
                    <p className="text-gray-600 text-xs mb-4">
                      Say: "mani at gmail dot com" → mani@gmail.com
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-3 mt-2">
                    <button
                      onClick={() => { setShowSend(false); setSendItem(null); setTarget(""); }}
                      className="py-3.5 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-2xl text-sm font-medium transition-colors">
                      Cancel
                    </button>
                    <button
                      onClick={doSend}
                      disabled={sending || !target.trim()}
                      className={`py-3.5 text-white rounded-2xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50 transition-colors ${
                        plat === "email"
                          ? "bg-blue-600 hover:bg-blue-500"
                          : "bg-green-600 hover:bg-green-500"
                      }`}>
                      {sending ? (
                        <motion.div animate={{ rotate:360 }}
                          transition={{ duration:1, repeat:Infinity, ease:"linear" }}
                          className="w-4 h-4 border-2 border-white border-t-transparent rounded-full"/>
                      ) : <><Send className="w-4 h-4"/> Send Now</>}
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}