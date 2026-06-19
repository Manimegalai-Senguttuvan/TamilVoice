import { useState } from "react";
import { motion } from "framer-motion";
import { Send, X, MessageCircle, Mail } from "lucide-react";

interface Props {
  type:     "whatsapp" | "email";
  contact:  string;
  message:  string;
  onClose:  () => void;
  onSend:   () => void;
}

export default function WhatsAppEmail({ type, contact, message, onClose, onSend }: Props) {
  const [editMsg, setEditMsg]     = useState(message);
  const [editContact, setContact] = useState(contact);
  const [sent, setSent]           = useState(false);

  const handleSend = () => {
    if (type === "whatsapp") {
      // Open WhatsApp with pre-filled message
      const phone = editContact.replace(/[^0-9]/g, "");
      const url   = phone
        ? `https://wa.me/${phone}?text=${encodeURIComponent(editMsg)}`
        : `https://wa.me/?text=${encodeURIComponent(editMsg)}`;
      window.open(url, "_blank");
    } else {
      // Open email client
      const url = `mailto:${editContact}?subject=Message from Accessibility Assistant&body=${encodeURIComponent(editMsg)}`;
      window.open(url, "_blank");
    }
    setSent(true);
    setTimeout(onSend, 1500);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50"
    >
      <motion.div
        initial={{ scale: 0.9, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        className="bg-[#1a1a2e] border border-purple-900/40 rounded-2xl p-6 w-full max-w-md shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            {type === "whatsapp"
              ? <MessageCircle className="w-6 h-6 text-green-400" />
              : <Mail className="w-6 h-6 text-blue-400" />
            }
            <h3 className="text-white font-bold text-lg">
              {type === "whatsapp" ? "Send WhatsApp" : "Send Email"}
            </h3>
          </div>
          <button onClick={onClose}
            className="text-gray-400 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Contact */}
        <label className="text-gray-400 text-sm mb-1 block">
          {type === "whatsapp" ? "Phone number" : "Email address"}
        </label>
        <input
          value={editContact}
          onChange={e => setContact(e.target.value)}
          placeholder={type === "whatsapp" ? "+91 98765 43210" : "example@gmail.com"}
          className="w-full bg-[#0f0f1a] text-white border border-purple-900/40 rounded-xl px-4 py-3 text-sm mb-4 focus:outline-none focus:border-purple-500"
        />

        {/* Message */}
        <label className="text-gray-400 text-sm mb-1 block">Message</label>
        <textarea
          value={editMsg}
          onChange={e => setEditMsg(e.target.value)}
          rows={4}
          className="w-full bg-[#0f0f1a] text-white border border-purple-900/40 rounded-xl px-4 py-3 text-sm mb-5 focus:outline-none focus:border-purple-500 resize-none"
        />

        {/* Send button */}
        {sent ? (
          <div className="w-full py-3 bg-green-700/40 text-green-300 rounded-xl text-center font-medium">
            ✅ {type === "whatsapp" ? "WhatsApp" : "Email"} opened!
          </div>
        ) : (
          <button
            onClick={handleSend}
            className={`w-full py-3 rounded-xl text-white font-semibold flex items-center justify-center gap-2 transition-colors ${
              type === "whatsapp"
                ? "bg-green-600 hover:bg-green-500"
                : "bg-blue-600 hover:bg-blue-500"
            }`}
          >
            <Send className="w-4 h-4" />
            Send {type === "whatsapp" ? "WhatsApp Message" : "Email"}
          </button>
        )}

        <p className="text-gray-500 text-xs text-center mt-3">
          {type === "whatsapp"
            ? "Opens WhatsApp with your message ready to send"
            : "Opens your email app with message ready to send"}
        </p>
      </motion.div>
    </motion.div>
  );
}