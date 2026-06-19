import { useState, useRef, useCallback } from "react";

export function useCamera() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError]   = useState("");
  const [active, setActive] = useState(false);
  const videoRef            = useRef<HTMLVideoElement>(null);

  const startCamera = useCallback(async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: true });
      setStream(s);
      setActive(true);
      if (videoRef.current) videoRef.current.srcObject = s;
    } catch {
      setError("Camera not found. Please allow camera access.");
    }
  }, []);

  const stopCamera = useCallback(() => {
    stream?.getTracks().forEach(t => t.stop());
    setStream(null);
    setActive(false);
  }, [stream]);

  const capturePhoto = useCallback((): string => {
    if (!videoRef.current) return "";
    const canvas = document.createElement("canvas");
    canvas.width  = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    canvas.getContext("2d")?.drawImage(videoRef.current, 0, 0);
    return canvas.toDataURL("image/jpeg");
  }, []);

  return { videoRef, active, error, startCamera, stopCamera, capturePhoto };
}