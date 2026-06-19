import axios from "axios";

const API = axios.create({
  baseURL: "http://localhost:5000/api",
  headers: { "Content-Type": "application/json" },
});

export const authService = {
  verifyFace: async (imageData: string) => {
    const res = await API.post("/auth/face", { imageData });
    return res.data;
  },
  verifyVoice: async (audioData: string) => {
    const res = await API.post("/auth/voice", { audioData });
    return res.data;
  },
  register: async (name: string, imageData: string, passphrase: string) => {
    const res = await API.post("/auth/register", { name, imageData, passphrase });
    return res.data;
  },
};

export const commandService = {
  sendCommand: async (text: string) => {
    const res = await API.post("/command", { text });
    return res.data;
  },
  getHistory: async () => {
    const res = await API.get("/command/history");
    return res.data;
  },
};