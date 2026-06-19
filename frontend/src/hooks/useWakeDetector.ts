import { useEffect, useRef, useCallback } from "react";

interface Options {
  onClap:     () => void;
  onWakeWord: () => void;
  enabled:    boolean;
}

export function useWakeDetector({ onClap, onWakeWord, enabled }: Options) {
  const audioCtxRef  = useRef<AudioContext|null>(null);
  const streamRef    = useRef<MediaStream|null>(null);
  const clapTimesRef = useRef<number[]>([]);
  const recRef       = useRef<any>(null);
  const rafRef       = useRef<number>(0);
  const activeRef    = useRef(false);

  const startClap = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation:true, noiseSuppression:false, autoGainControl:false }
      });
      streamRef.current = stream;
      const ctx      = new AudioContext();
      audioCtxRef.current = ctx;
      const src      = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;

      // High-pass filter isolates clap frequencies
      const hpf = ctx.createBiquadFilter();
      hpf.type="highpass"; hpf.frequency.value=800;
      src.connect(hpf); hpf.connect(analyser);

      const buf = new Uint8Array(analyser.frequencyBinCount);
      let lastClap = 0;

      const detect = () => {
        if (!activeRef.current) return;
        analyser.getByteFrequencyData(buf);
        const peak = Math.max(...Array.from(buf));
        const avg  = buf.reduce((a,b)=>a+b,0)/buf.length;
        const now  = Date.now();

        // Clap = sudden loud burst in high freq
        if (peak > 180 && avg > 60 && now-lastClap > 150) {
          lastClap = now;
          clapTimesRef.current = [...clapTimesRef.current.filter(t=>now-t<700), now];
          if (clapTimesRef.current.length >= 2) {
            clapTimesRef.current = [];
            onClap();
          }
        }
        rafRef.current = requestAnimationFrame(detect);
      };
      detect();
    } catch { }
  }, [onClap]);

  const startWake = useCallback(() => {
    const SR=(window as any).SpeechRecognition||(window as any).webkitSpeechRecognition;
    if (!SR) return ()=>{};
    let active = true;

    const session = () => {
      if (!active||!activeRef.current) return;
      const r=new SR();
      r.lang="en-IN"; r.continuous=false; r.interimResults=false;

      r.onresult=(e:any)=>{
        const text=e.results[0][0].transcript.toLowerCase().trim();
        if (text.includes("jarvis")||text.includes("hey jarvis")||
            text.includes("ok jarvis")||text.includes("jarwis")||text.includes("jarvas")) {
          onWakeWord();
        }
      };
      r.onend  = ()=>{ if(active&&activeRef.current) setTimeout(session,600); };
      r.onerror= (e:any)=>{
        const delay = e.error==="no-speech"?600:2000;
        if(active&&activeRef.current) setTimeout(session,delay);
      };
      try{ r.start(); }catch{ if(active) setTimeout(session,1000); }
      recRef.current=r;
    };

    session();
    return ()=>{ active=false; recRef.current?.abort?.(); recRef.current?.stop?.(); };
  }, [onWakeWord]);

  useEffect(()=>{
    if (!enabled) return;
    activeRef.current=true;
    startClap();
    const stopWake=startWake();
    return ()=>{
      activeRef.current=false;
      cancelAnimationFrame(rafRef.current);
      audioCtxRef.current?.close();
      streamRef.current?.getTracks().forEach(t=>t.stop());
      stopWake();
    };
  }, [enabled, startClap, startWake]);
}