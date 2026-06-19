import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Mail, Check, LogOut } from "lucide-react";
import { setGmailToken, getGmailToken, getGmailUser } from "../services/gmailService";

interface Props {
  onConnected: (email: string) => void;
}

export default function GmailConnect({ onConnected }: Props) {
  const [connected, setConnected] = useState(false);
  const [userEmail, setUserEmail] = useState("");
  const [loading, setLoading]     = useState(false);

  const CLIENT_ID = import.meta.env.VITE_GMAIL_CLIENT_ID;
  const SCOPES    = [
    "https://www.googleapis.com/auth/gmail.send",
    "https://www.googleapis.com/auth/gmail.readonly"
  ].join(" ");

  useEffect(() => {
    // Check URL for token (after OAuth redirect)
    const hash = window.location.hash;
    if (hash.includes("access_token")) {
      const params = new URLSearchParams(hash.substring(1));
      const token  = params.get("access_token");
      if (token) {
        setGmailToken(token);
        window.location.hash = "";
        getGmailUser().then(email => {
          if (email) {
            setConnected(true);
            setUserEmail(email);
            onConnected(email);
          }
        });
        return;
      }
    }

    // Check saved token
    const saved = getGmailToken();
    if (saved) {
      getGmailUser().then(email => {
        if (email) {
          setConnected(true);
          setUserEmail(email);
          onConnected(email);
        } else {
          localStorage.removeItem("gmail_token");
        }
      });
    }
  }, []);

  const handleConnect = () => {
    if (!CLIENT_ID) {
      alert(
        "Gmail API not configured!\n\n" +
        "1. Go to https://console.cloud.google.com\n" +
        "2. Create project → Enable Gmail API\n" +
        "3. Create OAuth 2.0 credentials\n" +
        "4. Add VITE_GMAIL_CLIENT_ID=your_client_id to .env\n" +
        "5. Restart npm run dev"
      );
      return;
    }

    setLoading(true);

    const params = new URLSearchParams({
      client_id:     CLIENT_ID,
      redirect_uri:  window.location.origin + "/dashboard",
      response_type: "token",
      scope:         SCOPES,
      prompt:        "consent"
    });

    window.location.href =
      `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
  };

  const handleDisconnect = () => {
    localStorage.removeItem("gmail_token");
    setConnected(false);
    setUserEmail("");
  };

  if (connected) {
    return (
      <div className="flex items-center gap-2 bg-green-900/20 border border-green-700/40 rounded-xl px-3 py-1.5">
        <Check className="w-3.5 h-3.5 text-green-400 shrink-0" />
        <span className="text-green-300 text-xs truncate max-w-24">{userEmail}</span>
        <button
          onClick={handleDisconnect}
          className="text-gray-500 hover:text-red-400 transition-colors ml-1"
        >
          <LogOut className="w-3 h-3" />
        </button>
      </div>
    );
  }

  return (
    <motion.button
      whileTap={{ scale: 0.95 }}
      onClick={handleConnect}
      disabled={loading}
      className="flex items-center gap-1.5 bg-red-900/30 hover:bg-red-800/40 border border-red-700/40 text-red-300 rounded-xl px-3 py-1.5 text-xs font-medium transition-all disabled:opacity-50"
    >
      <Mail className="w-3.5 h-3.5" />
      {loading ? "Connecting..." : "Connect Gmail"}
    </motion.button>
  );
}