import { ArrowLeft, User, Shield, Mic, Camera, Bell } from "lucide-react";
import { useState } from "react";

export default function SettingsPage() {
  const [voice, setVoice] = useState(true);
  const [notif, setNotif] = useState(true);
  const [lang, setLang]   = useState("en-IN");

  const Toggle = ({ value, onChange }: { value: boolean; onChange: () => void }) => (
    <button onClick={onChange}
      className={`w-11 h-6 rounded-full transition-colors relative ${value ? "bg-purple-600" : "bg-gray-700"}`}>
      <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full transition-transform ${value ? "translate-x-5" : "translate-x-0.5"}`} />
    </button>
  );

  return (
    <div className="min-h-screen bg-[#0f0f1a] p-6">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <button onClick={() => window.location.href = "/dashboard"}
            className="text-gray-400 hover:text-white transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-white font-bold text-xl">Settings</h1>
        </div>

        <div className="space-y-4">

          <div className="bg-[#1a1a2e] border border-purple-900/40 rounded-xl p-4">
            <div className="flex items-center gap-3 mb-4">
              <User className="w-5 h-5 text-purple-400" />
              <h2 className="text-white font-medium">Profile</h2>
            </div>
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-purple-900/50 rounded-full flex items-center justify-center text-2xl">👤</div>
              <div>
                <p className="text-white font-medium">Manimegalai</p>
                <p className="text-gray-400 text-sm">Admin user</p>
              </div>
            </div>
          </div>

          <div className="bg-[#1a1a2e] border border-purple-900/40 rounded-xl p-4">
            <div className="flex items-center gap-3 mb-4">
              <Shield className="w-5 h-5 text-purple-400" />
              <h2 className="text-white font-medium">Biometric Security</h2>
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Camera className="w-4 h-4 text-gray-400" />
                  <span className="text-gray-300 text-sm">Face Recognition</span>
                </div>
                <span className="text-green-400 text-xs bg-green-900/30 px-2 py-1 rounded-full">Registered</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Mic className="w-4 h-4 text-gray-400" />
                  <span className="text-gray-300 text-sm">Voice Passphrase</span>
                </div>
                <span className="text-green-400 text-xs bg-green-900/30 px-2 py-1 rounded-full">Registered</span>
              </div>
            </div>
          </div>

          <div className="bg-[#1a1a2e] border border-purple-900/40 rounded-xl p-4">
            <div className="flex items-center gap-3 mb-4">
              <Bell className="w-5 h-5 text-purple-400" />
              <h2 className="text-white font-medium">Preferences</h2>
            </div>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-gray-300 text-sm">Voice responses</span>
                <Toggle value={voice} onChange={() => setVoice(!voice)} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-300 text-sm">Notifications</span>
                <Toggle value={notif} onChange={() => setNotif(!notif)} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-300 text-sm">Language</span>
                <select value={lang} onChange={e => setLang(e.target.value)}
                  className="bg-[#0f0f1a] text-white border border-purple-900/40 rounded-lg px-3 py-1.5 text-sm focus:outline-none">
                  <option value="en-IN">English (India)</option>
                  <option value="en-US">English (US)</option>
                  <option value="ta-IN">Tamil</option>
                  <option value="hi-IN">Hindi</option>
                </select>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}