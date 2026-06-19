import * as faceapi from "face-api.js";
import { useRef, useState, useCallback } from "react";

export function useFaceRecognition() {
  const videoRef          = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);

  // ── Load AI models ────────────────────────────────────────────────────────
  const loadModels = useCallback(async () => {
    await faceapi.nets.tinyFaceDetector.loadFromUri("/models");
    await faceapi.nets.faceLandmark68Net.loadFromUri("/models");
    await faceapi.nets.faceRecognitionNet.loadFromUri("/models");
    setReady(true);
  }, []);

  // ── Start camera ──────────────────────────────────────────────────────────
  const startCamera = useCallback(async (): Promise<boolean> => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: 640, height: 480 }
      });
      setStream(s);
      if (videoRef.current) {
        videoRef.current.srcObject = s;
        await new Promise(r => videoRef.current!.onloadedmetadata = r);
      }
      return true;
    } catch { return false; }
  }, []);

  // ── Stop camera ───────────────────────────────────────────────────────────
  const stopCamera = useCallback(() => {
    stream?.getTracks().forEach(t => t.stop());
    setStream(null);
  }, [stream]);

  // ── Get face descriptor (unique face fingerprint) ─────────────────────────
  const getFaceDescriptor = useCallback(async (): Promise<{
    descriptor: Float32Array | null;
    eyesOpen: boolean;
    faceFound: boolean;
  }> => {
    if (!videoRef.current) return { descriptor: null, eyesOpen: false, faceFound: false };

    const options = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 });

    const detection = await faceapi
      .detectSingleFace(videoRef.current, options)
      .withFaceLandmarks()
      .withFaceDescriptor();

    if (!detection) return { descriptor: null, eyesOpen: false, faceFound: false };

    // Check eyes open using landmarks
    const landmarks  = detection.landmarks;
    const leftEye    = landmarks.getLeftEye();
    const rightEye   = landmarks.getRightEye();
    const eyesOpen   = checkEyesOpenFromLandmarks(leftEye, rightEye);

    return {
      descriptor: detection.descriptor,
      eyesOpen,
      faceFound: true
    };
  }, []);

  // ── Check eyes using Eye Aspect Ratio (EAR) ───────────────────────────────
  const checkEyesOpenFromLandmarks = (
    leftEye: faceapi.Point[],
    rightEye: faceapi.Point[]
  ): boolean => {
    const ear = (eye: faceapi.Point[]) => {
      const h1 = dist(eye[1], eye[5]);
      const h2 = dist(eye[2], eye[4]);
      const w  = dist(eye[0], eye[3]);
      return (h1 + h2) / (2.0 * w);
    };

    const leftEAR  = ear(leftEye);
    const rightEAR = ear(rightEye);
    const avgEAR   = (leftEAR + rightEAR) / 2;

    return avgEAR > 0.2; // below 0.2 = eyes closed
  };

  const dist = (a: faceapi.Point, b: faceapi.Point) =>
    Math.sqrt(Math.pow(a.x - b.x, 2) + Math.pow(a.y - b.y, 2));

  // ── Save face descriptor to localStorage ──────────────────────────────────
  const saveFaceDescriptor = useCallback((descriptor: Float32Array, name: string) => {
    localStorage.setItem("face_descriptor", JSON.stringify(Array.from(descriptor)));
    localStorage.setItem("registered_name", name);
  }, []);

  // ── Load saved face descriptor ────────────────────────────────────────────
  const loadFaceDescriptor = useCallback((): Float32Array | null => {
    const saved = localStorage.getItem("face_descriptor");
    if (!saved) return null;
    return new Float32Array(JSON.parse(saved));
  }, []);

  // ── Compare two face descriptors ──────────────────────────────────────────
  const compareFaces = useCallback((
    descriptor1: Float32Array,
    descriptor2: Float32Array
  ): number => {
    return faceapi.euclideanDistance(descriptor1, descriptor2);
  }, []);

  return {
    videoRef, ready, loadModels,
    startCamera, stopCamera,
    getFaceDescriptor,
    saveFaceDescriptor, loadFaceDescriptor,
    compareFaces
  };
}