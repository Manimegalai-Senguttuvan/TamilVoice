import { Clock, ArrowLeft, CheckCircle, XCircle } from "lucide-react";

const mockHistory = [
  { id: 1, text: "open notepad",    response: "Opening Notepad",      success: true,  time: "10:30 AM" },
  { id: 2, text: "what time is it", response: "The time is 10:31 AM", success: true,  time: "10:31 AM" },
  { id: 3, text: "open xyz",        response: "Could not open xyz",   success: false, time: "10:32 AM" },
  { id: 4, text: "battery status",  response: "Battery is at 85%",    success: true,  time: "10:33 AM" },
  { id: 5, text: "take screenshot", response: "Screenshot saved",      success: true,  time: "10:34 AM" },
];

export default function HistoryPage() {
  return (
    <div className="min-h-screen bg-[#0f0f1a] p-6">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <button onClick={() => window.location.href = "/dashboard"}
            className="text-gray-400 hover:text-white transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-white font-bold text-xl flex items-center gap-2">
            <Clock className="w-5 h-5 text-purple-400" /> Command History
          </h1>
        </div>

        <div className="space-y-3">
          {mockHistory.map(item => (
            <div key={item.id}
              className="bg-[#1a1a2e] border border-purple-900/40 rounded-xl p-4 flex items-start gap-3">
              {item.success
                ? <CheckCircle className="w-5 h-5 text-green-400 shrink-0 mt-0.5" />
                : <XCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />}
              <div className="flex-1">
                <p className="text-white text-sm font-medium">{item.text}</p>
                <p className="text-gray-400 text-xs mt-1">{item.response}</p>
              </div>
              <span className="text-gray-500 text-xs shrink-0">{item.time}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
