import { useState, useEffect, useRef, useCallback } from "react";
import { motion } from "framer-motion";
import { X, Zap, Activity } from "lucide-react";
import { askGemini, parseCommand } from "../services/gemini";

interface Props {
  onClose:   () => void;
  onCommand: (text: string) => void;
}

type Phase = "booting"|"listening"|"thinking"|"speaking"|"error";

const GROQ_KEY = import.meta.env.VITE_GROQ_KEY;

export default function VoiceCallMode({ onClose, onCommand }: Props) {
  const [phase,   setPhase]   = useState<Phase>("booting");
  const [display, setDisplay] = useState("Initializing Jarvis...");
  const [cmdLog,  setCmdLog]  = useState<string[]>([]);
  const [errMsg,  setErrMsg]  = useState("");
  const [history, setHistory] = useState<{role:string,text:string}[]>([]);

  const canvasRef      = useRef<HTMLCanvasElement>(null);
  const activeRef      = useRef(true);
  const speakingRef    = useRef(false);
  const processingRef  = useRef(false);
  const lastCmdRef     = useRef("");
  const animRef        = useRef<number>(0);
  const phaseRef       = useRef<Phase>("booting");
  const volRef         = useRef(0);

  // Audio recording refs
  const streamRef      = useRef<MediaStream|null>(null);
  const audioCtxRef    = useRef<AudioContext|null>(null);
  const recorderRef    = useRef<MediaRecorder|null>(null);
  const chunksRef      = useRef<Blob[]>([]);
  const silenceRef     = useRef<any>(null);
  const recordingRef   = useRef(false);

  useEffect(() => { phaseRef.current = phase; }, [phase]);

  // ── Canvas Jarvis Orb ─────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    let t = 0;
    let particles: any[] = [];
    const rings = [
      {r:1.4,dash:8,gap:4,speed:0.004},
      {r:1.2,dash:5,gap:6,speed:-0.006},
      {r:1.0,dash:3,gap:8,speed:0.009},
      {r:0.8,dash:2,gap:4,speed:-0.013},
    ];
    let ringAngles = [0,0,0,0];
    let stars: any[] = [];

    const resize = () => {
      canvas.width  = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;
      const W=canvas.width, H=canvas.height;
      const CX=W/2, CY=H/2;
      const BASE=Math.min(W,H)*0.28;
      particles = Array.from({length:200},(_,i)=>{
        const angle=(i/200)*Math.PI*2;
        const r=BASE*(0.8+Math.random()*0.4);
        return {
          ox:Math.cos(angle)*r, oy:Math.sin(angle)*r,
          x:(Math.random()-0.5)*W*0.8+CX,
          y:(Math.random()-0.5)*H*0.8+CY,
          size:Math.random()*2+0.5,
          alpha:Math.random()*0.7+0.2,
          phase:Math.random()*Math.PI*2,
          speed:Math.random()*0.02+0.005,
          isOrange:Math.random()>0.7
        };
      });
      stars = Array.from({length:80},()=>({
        x:Math.random()*W, y:Math.random()*H,
        s:Math.random()*1.5+0.3,
        a:Math.random()*0.5+0.1,
        sp:Math.random()*3+1
      }));
    };

    resize();
    window.addEventListener("resize",resize);

    const COLORS: Record<string,string> = {
      booting:"#7C3AED",listening:"#06B6D4",
      thinking:"#3B82F6",speaking:"#10B981",error:"#EF4444"
    };

    const draw = () => {
      const W=canvas.width,H=canvas.height,CX=W/2,CY=H/2;
      const BASE=Math.min(W,H)*0.28;
      ctx.fillStyle="rgba(2,2,10,0.18)";
      ctx.fillRect(0,0,W,H);
      t+=0.016;
      const phase=phaseRef.current;
      const vol=volRef.current;
      const col=COLORS[phase]||"#06B6D4";
      const assembled=phase!=="booting"&&phase!=="error";
      const intensity=phase==="listening"?1.8:phase==="speaking"?1.5:phase==="thinking"?1.2:0.6;

      ctx.strokeStyle="rgba(0,255,255,0.025)";ctx.lineWidth=0.5;
      for(let x=0;x<W;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();}
      for(let y=0;y<H;y+=40){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}

      stars.forEach(s=>{
        ctx.beginPath();ctx.arc(s.x,s.y,s.s,0,Math.PI*2);
        ctx.fillStyle="#fff";ctx.globalAlpha=s.a*(0.5+0.5*Math.sin(t*s.sp));
        ctx.fill();ctx.globalAlpha=1;
      });

      particles.forEach((p,i)=>{
        const tx=CX+p.ox*(1+0.08*Math.sin(t*0.3+p.phase));
        const ty=CY+p.oy*(1+0.08*Math.cos(t*0.3+p.phase));
        if(assembled){p.x+=(tx-p.x)*p.speed*4*(1+vol*2);p.y+=(ty-p.y)*p.speed*4*(1+vol*2);}
        else{p.x+=Math.sin(t*0.3+p.phase)*0.4;p.y+=Math.cos(t*0.25+p.phase)*0.3;
          p.x+=(CX+(Math.random()-0.5)*W*0.6-p.x)*0.001;
          p.y+=(CY+(Math.random()-0.5)*H*0.6-p.y)*0.001;}
        const sz=Math.max(0.3,p.size*(assembled?intensity*0.7:0.4));
        ctx.beginPath();ctx.arc(p.x,p.y,sz,0,Math.PI*2);
        ctx.fillStyle=p.isOrange?"#ff6600":col;
        ctx.globalAlpha=p.alpha*(assembled?1:0.35);ctx.fill();ctx.globalAlpha=1;
        if(assembled&&i%3===0){
          for(let j=i+1;j<particles.length;j+=3){
            const q=particles[j];
            const dx=p.x-q.x,dy=p.y-q.y,d=Math.sqrt(dx*dx+dy*dy);
            if(d<45){ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);
              ctx.strokeStyle=col;ctx.globalAlpha=(1-d/45)*0.12*intensity;
              ctx.lineWidth=0.5;ctx.stroke();ctx.globalAlpha=1;}
          }
        }
      });

      rings.forEach((ring,i)=>{
        ringAngles[i]+=ring.speed*(assembled?intensity:0.3);
        ctx.save();ctx.translate(CX,CY);ctx.rotate(ringAngles[i]);
        ctx.strokeStyle=col;ctx.globalAlpha=assembled?0.25*intensity:0.06;
        ctx.lineWidth=0.8;ctx.setLineDash([ring.dash,ring.gap]);
        ctx.beginPath();ctx.arc(0,0,BASE*ring.r,0,Math.PI*2);
        ctx.stroke();ctx.setLineDash([]);ctx.restore();ctx.globalAlpha=1;
      });

      if(assembled){
        ctx.save();ctx.translate(CX,CY);
        ctx.rotate(t*(phase==="listening"?1.5:0.7));
        const rg=ctx.createRadialGradient(0,0,0,0,0,BASE*1.2);
        rg.addColorStop(0,col+"55");rg.addColorStop(1,col+"00");
        ctx.fillStyle=rg;ctx.globalAlpha=0.35;
        ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,BASE*1.2,-0.4,0.4);
        ctx.closePath();ctx.fill();ctx.restore();ctx.globalAlpha=1;
      }

      if(phase==="listening"||phase==="speaking"){
        for(let i=0;i<32;i++){
          const a=(i/32)*Math.PI*2;
          const bh=15+Math.sin(t*5+i*0.7)*12+(vol*25)+Math.random()*4;
          const r1=BASE*1.35,r2=r1+bh;
          ctx.beginPath();ctx.moveTo(CX+Math.cos(a)*r1,CY+Math.sin(a)*r1);
          ctx.lineTo(CX+Math.cos(a)*r2,CY+Math.sin(a)*r2);
          ctx.strokeStyle=col;ctx.globalAlpha=0.5+vol*0.3;
          ctx.lineWidth=2.5;ctx.lineCap="round";ctx.stroke();ctx.globalAlpha=1;
        }
      }

      const coreR=BASE*0.22;
      [3,2,1].forEach(layer=>{
        const cr=coreR*(1+layer*0.6);
        const cg=ctx.createRadialGradient(CX-cr*0.3,CY-cr*0.3,0,CX,CY,cr);
        cg.addColorStop(0,layer===1?"#ffffff88":col+"55");
        cg.addColorStop(0.4,col+(layer===1?"aa":"44"));cg.addColorStop(1,col+"00");
        ctx.beginPath();ctx.arc(CX,CY,cr,0,Math.PI*2);ctx.fillStyle=cg;
        ctx.globalAlpha=assembled?0.35/layer:0.1/layer;ctx.fill();ctx.globalAlpha=1;
      });

      const cg2=ctx.createRadialGradient(CX-coreR*0.4,CY-coreR*0.4,0,CX,CY,coreR);
      cg2.addColorStop(0,"#ffffff");cg2.addColorStop(0.5,col);cg2.addColorStop(1,col+"44");
      ctx.beginPath();ctx.arc(CX,CY,coreR,0,Math.PI*2);ctx.fillStyle=cg2;
      ctx.globalAlpha=assembled?0.95:0.35;ctx.fill();ctx.globalAlpha=1;

      const pr=coreR+6+Math.sin(t*4)*3;
      ctx.beginPath();ctx.arc(CX,CY,pr,0,Math.PI*2);ctx.strokeStyle=col;
      ctx.globalAlpha=0.5;ctx.lineWidth=1.5;ctx.stroke();ctx.globalAlpha=1;

      const bsz=18,pad=16;
      [[pad,pad,1,1],[W-pad,pad,-1,1],[pad,H-pad,1,-1],[W-pad,H-pad,-1,-1]].forEach(([x,y,dx,dy])=>{
        ctx.strokeStyle=col+"88";ctx.lineWidth=1.5;ctx.globalAlpha=0.5;
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+dx*bsz,y);ctx.stroke();
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+dy*bsz);ctx.stroke();
        ctx.globalAlpha=1;
      });

      animRef.current=requestAnimationFrame(draw);
    };
    draw();
    return ()=>{cancelAnimationFrame(animRef.current);window.removeEventListener("resize",resize);};
  },[]);

  // ── Speak ──────────────────────────────────────────────────────────────
  const speak = useCallback((text: string, onDone?: ()=>void) => {
    window.speechSynthesis.cancel();
    speakingRef.current=true;
    // Stop recording while speaking so mic doesn't pick up Jarvis voice
    stopRecording();

    const clean=text.replace(/[\u{1F300}-\u{1FFFF}]/gu,"")
      .replace(/[*#•`]/g,"").replace(/\n+/g,". ").substring(0,400).trim();
    if(!clean){speakingRef.current=false;onDone?.();return;}

    const doSpeak=()=>{
      const vs=window.speechSynthesis.getVoices();
      const utt=new SpeechSynthesisUtterance(clean);
      utt.lang="en-IN";utt.rate=1.0;utt.pitch=0.9;utt.volume=1;
      const best=vs.find(v=>v.name.includes("Google UK English Female")||
        v.name.includes("Microsoft Zira")||v.name.includes("Google US English"))||
        vs.find(v=>v.lang.startsWith("en"))||vs[0];
      if(best)utt.voice=best;
      utt.onend=()=>{
        speakingRef.current=false;
        onDone?.();
        // Restart listening after speaking
        if(activeRef.current) setTimeout(startRecording, 300);
      };
      utt.onerror=()=>{speakingRef.current=false;onDone?.();
        if(activeRef.current) setTimeout(startRecording,300);};
      if(window.speechSynthesis.paused)window.speechSynthesis.resume();
      window.speechSynthesis.speak(utt);
      setTimeout(()=>{if(speakingRef.current&&!window.speechSynthesis.speaking){
        speakingRef.current=false;onDone?.();
        if(activeRef.current) setTimeout(startRecording,300);
      }},8000);
    };

    const vs=window.speechSynthesis.getVoices();
    if(vs.length>0)doSpeak();
    else{window.speechSynthesis.addEventListener("voiceschanged",doSpeak,{once:true});
      setTimeout(()=>{if(speakingRef.current&&!window.speechSynthesis.speaking)doSpeak();},1000);}
  },[]);

  // ── Transcribe with Groq Whisper ───────────────────────────────────────
  const transcribe = useCallback(async (blob: Blob): Promise<string> => {
    if (blob.size < 2000) return ""; // too short = silence
    try {
      const form = new FormData();
      form.append("file", blob, "audio.webm");
      form.append("model", "whisper-large-v3");
      form.append("language", "en");
      form.append("response_format", "json");
      form.append("temperature", "0");
      // Prompt helps Whisper understand Indian English and common commands
      form.append("prompt",
        "Indian English speaker. Commands: send message to AMMA on WhatsApp, " +
        "call AMMA, play song on YouTube, open Chrome, take screenshot, battery status. " +
        "Names: AMMA, APPA, Boss, Anna, Akka, Mani, John, Kabilan."
      );

      const res = await fetch(
        "https://api.groq.com/openai/v1/audio/transcriptions",
        { method:"POST", headers:{"Authorization":`Bearer ${GROQ_KEY}`}, body:form }
      );
      if (!res.ok) return "";
      const data = await res.json();
      const text = (data.text||"").trim();
      // Filter noise
      if (text.length < 2) return "";
      if (/^[\s.,!?]+$/.test(text)) return "";
      return text;
    } catch {
      return "";
    }
  }, []);

  // ── Stop recording ─────────────────────────────────────────────────────
  const stopRecording = useCallback(() => {
    clearTimeout(silenceRef.current);
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
    }
    recordingRef.current = false;
  }, []);

  // ── Start recording with VAD (Voice Activity Detection) ───────────────
  const startRecording = useCallback(async () => {
    if (!activeRef.current || speakingRef.current ||
        processingRef.current || recordingRef.current) return;

    recordingRef.current = true;
    setPhase("listening");
    setDisplay("Listening, Boss...");

    try {
      // Get mic stream with noise cancellation
      let stream = streamRef.current;
      if (!stream || stream.getTracks().every(t=>t.readyState==="ended")) {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,  // remove echo
            noiseSuppression: true,  // remove background noise
            autoGainControl:  true,  // normalize volume
            sampleRate:       16000, // optimal for Whisper
            channelCount:     1      // mono
          }
        });
        streamRef.current = stream;
      }

      // AudioContext for voice activity detection
      if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
        audioCtxRef.current = new AudioContext({ sampleRate: 16000 });
      }
      const ctx    = audioCtxRef.current;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);

      const buf   = new Uint8Array(analyser.frequencyBinCount);
      chunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus" : "audio/webm";
      const recorder  = new MediaRecorder(stream, { mimeType });
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        recordingRef.current = false;
        if (!activeRef.current || speakingRef.current) return;
        if (chunksRef.current.length === 0) {
          if (activeRef.current && !speakingRef.current) startRecording();
          return;
        }

        const blob = new Blob(chunksRef.current, { type: mimeType });
        chunksRef.current = [];

        if (blob.size < 3000) {
          // Too short — probably silence
          if (activeRef.current && !speakingRef.current && !processingRef.current) {
            setTimeout(startRecording, 200);
          }
          return;
        }

        processingRef.current = true;
        setPhase("thinking");
        setDisplay("Processing your voice, Boss...");

        // Transcribe with Groq Whisper
        const text = await transcribe(blob);

        if (!text || text.length < 2) {
          processingRef.current = false;
          if (activeRef.current && !speakingRef.current) {
            setTimeout(startRecording, 200);
          }
          return;
        }

        // Got text — process command
        await processCommand(text);
      };

      recorder.start(100); // collect in 100ms chunks

      // Voice Activity Detection loop
      let silenceMs   = 0;
      let speechMs    = 0;
      let hasSpeech   = false;

      const vad = setInterval(() => {
        if (!activeRef.current || speakingRef.current ||
            recorder.state !== "recording") {
          clearInterval(vad);
          return;
        }

        analyser.getByteFrequencyData(buf);
        const avg = buf.reduce((a,b)=>a+b,0)/buf.length;

        // Update visual volume
        volRef.current = Math.min(1, avg / 80);

        if (avg > 25) {
          // Voice detected
          speechMs  += 100;
          silenceMs  = 0;
          if (!hasSpeech && speechMs > 200) {
            hasSpeech = true;
            setDisplay("I hear you, Boss...");
          }
        } else {
          // Silence
          silenceMs += 100;
          if (hasSpeech && silenceMs > 1500) {
            // Speech ended — stop and transcribe
            clearInterval(vad);
            volRef.current = 0;
            if (recorder.state === "recording") recorder.stop();
          } else if (!hasSpeech && silenceMs > 8000) {
            // No speech for 8 seconds — restart
            clearInterval(vad);
            volRef.current = 0;
            if (recorder.state === "recording") recorder.stop();
          }
        }
      }, 100);

      silenceRef.current = ()=>clearInterval(vad);

    } catch (err: any) {
      recordingRef.current = false;
      if (err.name === "NotAllowedError") {
        setPhase("error");
        setErrMsg("Microphone blocked! Click 🔒 in address bar → Allow Microphone → Refresh page.");
      } else {
        console.error("Mic error:", err);
        if (activeRef.current) setTimeout(startRecording, 2000);
      }
    }
  }, [transcribe]);

  // ── Process command ────────────────────────────────────────────────────
  const processCommand = useCallback(async (input: string) => {
    const t2 = input.trim();
    if (!t2 || t2 === lastCmdRef.current) {
      processingRef.current = false;
      if (activeRef.current && !speakingRef.current) setTimeout(startRecording, 300);
      return;
    }
    lastCmdRef.current = t2;

    setDisplay(`"${t2}"`);
    setCmdLog(p => [t2, ...p].slice(0, 4));

    const lower = t2.toLowerCase();

    // Stop command
    if (["stop","close","exit","goodbye","bye","sleep"].some(w=>lower.includes(w))) {
      setPhase("speaking");
      setDisplay("Goodbye Boss. Jarvis offline.");
      speak("Goodbye Boss. Jarvis signing off.", () => {
        processingRef.current = false;
        if (activeRef.current) onClose();
      });
      return;
    }

    // Parse with AI
    const parsed = await parseCommand(t2);

    if (parsed && parsed.action !== "general_question") {
      const { action, contact, phone, message, email, app, query, fileName } = parsed;
      const who = contact || phone || "";

      let response = "";
      let cmd      = "";

      if (action==="send_whatsapp" && who && message) {
        response = `Sending "${message}" to ${who} on WhatsApp, Boss!`;
        cmd      = `send ${message} to ${who} on whatsapp`;
      } else if (action==="call_whatsapp" && who) {
        response = `Calling ${who} on WhatsApp now, Boss!`;
        cmd      = `call ${who} on whatsapp`;
      } else if (action==="video_call_whatsapp" && who) {
        response = `Video calling ${who} on WhatsApp, Boss!`;
        cmd      = `video call ${who} on whatsapp`;
      } else if (action==="send_file_whatsapp" && fileName) {
        response = `Sending ${fileName} to ${who || "contact"} on WhatsApp, Boss!`;
        cmd      = `send ${fileName} to ${who} on whatsapp`;
      } else if (action==="send_email" && email) {
        response = `Sending email to ${email}, Boss!`;
        cmd      = `send email to ${email}`;
      } else if (action==="play_youtube" && query) {
        response = `Playing ${query} on YouTube right away, Boss!`;
        cmd      = `play ${query} on youtube`;
      } else if (action==="open_app" && app) {
        response = `Opening ${app}, Boss!`;
        cmd      = `open ${app}`;
      } else if (action==="take_screenshot") {
        response = "Taking screenshot, Boss!";
        cmd      = "take screenshot";
      } else if (action==="check_battery") {
        response = "Checking battery, Boss!";
        cmd      = "battery status";
      } else if (action==="lock_computer") {
        response = "Locking your computer, Boss!";
        cmd      = "lock computer";
      } else if (action==="search_google" && query) {
        response = `Searching for ${query}, Boss!`;
        cmd      = `search ${query}`;
      }

      if (response && cmd) {
        setPhase("speaking");
        setDisplay(response);
        speak(response, () => {
          processingRef.current = false;
          if (!activeRef.current) return;
          onCommand(cmd);
        });
        return;
      }
    }

    // AI general conversation
    try {
      const res = await askGemini(t2, history);
      setHistory(p=>[...p.slice(-6),{role:"user",text:t2},{role:"model",text:res}]);
      const short = res.length>200 ? res.substring(0,200)+"..." : res;
      setPhase("speaking");
      setDisplay(short);
      speak(res, () => {
        processingRef.current = false;
      });
    } catch {
      processingRef.current = false;
      speak("Sorry Boss, please try again.", () => {
        if (activeRef.current && !speakingRef.current) setTimeout(startRecording, 300);
      });
    }
  }, [history, speak, onCommand, onClose, startRecording]);

  // ── Init ──────────────────────────────────────────────────────────────
  useEffect(() => {
    window.speechSynthesis.getVoices();
    activeRef.current    = true;
    processingRef.current = false;
    recordingRef.current  = false;
    volRef.current        = 0;
    setPhase("booting");

    setTimeout(() => {
      speak(
        "Good day Boss! Jarvis is online and ready. " +
        "You can say: send hi to AMMA on WhatsApp, " +
        "call AMMA, play a song on YouTube, or ask me anything.",
        () => {
          if (!activeRef.current) return;
          startRecording();
        }
      );
    }, 800);

    return () => {
      activeRef.current = false;
      stopRecording();
      streamRef.current?.getTracks().forEach(t=>t.stop());
      audioCtxRef.current?.close();
      window.speechSynthesis.cancel();
    };
  }, []);

  const PHASE_COLOR: Record<string,string> = {
    booting:"#7C3AED",listening:"#06B6D4",
    thinking:"#3B82F6",speaking:"#10B981",error:"#EF4444"
  };
  const col = PHASE_COLOR[phase];
  const label = {
    booting:"Initializing",listening:"Listening, Boss",
    thinking:"Processing",speaking:"Responding",error:"Error"
  }[phase];

  const suggestions = [
    "Send hi to AMMA on WhatsApp",
    "Call AMMA on WhatsApp",
    "Play BTS Butter on YouTube",
    "Open Chrome",
    "Take screenshot",
    "What time is it"
  ];

  return (
    <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
      className="fixed inset-0 z-50 flex flex-col" style={{background:"#02020A"}}>

      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full"/>

      <div className="relative z-10 flex flex-col h-full pointer-events-none">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4">
          <div className="flex items-center gap-3">
            <motion.div className="w-7 h-7 rounded flex items-center justify-center"
              style={{background:col+"22",border:`1px solid ${col}55`}}
              animate={{boxShadow:[`0 0 6px ${col}44`,`0 0 16px ${col}88`,`0 0 6px ${col}44`]}}
              transition={{duration:2,repeat:Infinity}}>
              <Zap className="w-3.5 h-3.5" style={{color:col}}/>
            </motion.div>
            <div>
              <p className="text-white font-bold tracking-widest text-xs uppercase">Jarvis</p>
              <p className="text-xs" style={{color:col+"99"}}>
                Powered by Groq Whisper
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full"
              style={{background:`${col}18`,border:`1px solid ${col}33`}}>
              <motion.div className="w-1.5 h-1.5 rounded-full" style={{background:col}}
                animate={phase==="listening"?{scale:[1,1.6,1],opacity:[1,0.3,1]}:{scale:1}}
                transition={{duration:0.8,repeat:Infinity}}/>
              <span className="text-xs font-mono" style={{color:col}}>{label}</span>
            </div>
            <button onClick={onClose}
              className="pointer-events-auto p-1.5 rounded-lg"
              style={{background:"rgba(255,255,255,0.06)",color:"#ffffff66"}}>
              <X className="w-4 h-4"/>
            </button>
          </div>
        </div>

        {/* Center */}
        <div className="flex-1 flex flex-col items-center justify-center px-6">
          {phase==="error" ? (
            <div className="text-center max-w-xs">
              <div className="w-16 h-16 rounded-full mx-auto mb-4 flex items-center justify-center"
                style={{background:"#EF444422",border:"1px solid #EF444466"}}>
                <Activity className="w-7 h-7 text-red-400"/>
              </div>
              <p className="text-red-400 font-bold mb-2">Microphone Required</p>
              <p className="text-gray-500 text-xs mb-4 leading-relaxed">{errMsg}</p>
              <div className="text-left rounded-xl p-3 text-xs mb-4"
                style={{background:"#1a1a2e",border:"1px solid #333"}}>
                <p className="text-white font-semibold mb-2">Fix:</p>
                <p className="text-gray-400">1. Click 🔒 in browser address bar</p>
                <p className="text-gray-400">2. Set Microphone → Allow</p>
                <p className="text-gray-400">3. Refresh the page (F5)</p>
                <p className="text-gray-400">4. Click 📞 again</p>
              </div>
              <button onClick={onClose}
                className="pointer-events-auto px-5 py-2 text-white text-sm rounded-xl"
                style={{background:"#7C3AED"}}>
                Close
              </button>
            </div>
          ) : (
            <>
              <div style={{height:"240px"}}/>
              <motion.p key={display}
                initial={{opacity:0,y:8}} animate={{opacity:1,y:0}}
                className="text-white text-sm text-center font-medium leading-relaxed max-w-xs">
                {display}
              </motion.p>
              {cmdLog.length > 0 && (
                <div className="mt-3 w-full max-w-xs">
                  {cmdLog.map((c,i) => (
                    <p key={i+c} className="text-xs py-0.5 text-center font-mono"
                      style={{color:i===0?col+"cc":"#ffffff22"}}>
                      {i===0?"▸ ":""}{c}
                    </p>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Suggestions */}
        {phase !== "error" && (
          <div className="px-4 pb-5 pointer-events-auto">
            <p className="text-center text-xs mb-2 font-mono tracking-widest"
              style={{color:"#ffffff18"}}>TRY SAYING, BOSS</p>
            <div className="grid grid-cols-2 gap-1.5 max-w-sm mx-auto">
              {suggestions.map(s => (
                <button key={s} onClick={() => {
                  processingRef.current = false;
                  stopRecording();
                  setTimeout(() => processCommand(s), 100);
                }}
                  className="text-left text-xs px-3 py-2 rounded-lg font-mono transition-all"
                  style={{background:"rgba(255,255,255,0.03)",
                          border:"1px solid rgba(255,255,255,0.06)",
                          color:"#ffffff44"}}
                  onMouseEnter={e=>{
                    const b=e.currentTarget;
                    b.style.background="rgba(255,255,255,0.08)";
                    b.style.color="#ffffff99";
                    b.style.borderColor=col+"55";
                  }}
                  onMouseLeave={e=>{
                    const b=e.currentTarget;
                    b.style.background="rgba(255,255,255,0.03)";
                    b.style.color="#ffffff44";
                    b.style.borderColor="rgba(255,255,255,0.06)";
                  }}>
                  {s}
                </button>
              ))}
            </div>
            <p className="text-center text-xs mt-3 font-mono"
              style={{color:"#ffffff14"}}>
              SAY "GOODBYE" TO EXIT
            </p>
          </div>
        )}
      </div>
    </motion.div>
  );
}