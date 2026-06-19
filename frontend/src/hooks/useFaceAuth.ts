import { useRef, useState, useCallback } from "react";

export function useFaceAuth() {
  const videoRef          = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError]   = useState("");

  const startCamera = useCallback(async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: 640, height: 480 }
      });
      setStream(s);
      if (videoRef.current) videoRef.current.srcObject = s;
      return true;
    } catch {
      setError("Camera access denied. Please allow camera.");
      return false;
    }
  }, []);

  const stopCamera = useCallback(() => {
    stream?.getTracks().forEach(t => t.stop());
    setStream(null);
  }, [stream]);

  // Capture face image as base64
  const captureFace = useCallback((): string => {
    if (!videoRef.current) return "";
    const canvas  = document.createElement("canvas");
    canvas.width  = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    canvas.getContext("2d")?.drawImage(videoRef.current, 0, 0);
    return canvas.toDataURL("image/jpeg", 0.9);
  }, []);

  // Check if eyes are open using basic brightness detection
  const checkEyesOpen = useCallback((): boolean => {
    if (!videoRef.current) return false;
    const canvas  = document.createElement("canvas");
    canvas.width  = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;
    const ctx     = canvas.getContext("2d");
    if (!ctx) return false;
    ctx.drawImage(videoRef.current, 0, 0);

    // Sample pixels from eye region (top 40% of face)
    const eyeRegion = ctx.getImageData(
      canvas.width * 0.2,
      canvas.height * 0.15,
      canvas.width * 0.6,
      canvas.height * 0.25
    );

    let brightness = 0;
    for (let i = 0; i < eyeRegion.data.length; i += 4) {
      brightness += (eyeRegion.data[i] + eyeRegion.data[i+1] + eyeRegion.data[i+2]) / 3;
    }
    brightness /= (eyeRegion.data.length / 4);

    // Eyes open = brighter eye region
    return brightness > 30;
  }, []);

  return { videoRef, error, startCamera, stopCamera, captureFace, checkEyesOpen };
}