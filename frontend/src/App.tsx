import { BrowserRouter, Routes, Route } from "react-router-dom";
import LoginPage        from "./pages/LoginPage";
import RegisterPage     from "./pages/RegisterPage";
import DashboardPage    from "./pages/DashboardPage";
import HistoryPage      from "./pages/HistoryPage";
import SettingsPage     from "./pages/SettingsPage";
import FileExplorerPage from "./pages/FileExplorerPage";
import WhatsAppPage     from "./pages/WhatsAppPage";

function App() {
  console.log("Groq Key:", import.meta.env.VITE_GROQ_KEY ? "YES ✅" : "NO ❌");
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/"          element={<LoginPage />} />
        <Route path="/register"  element={<RegisterPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/history"   element={<HistoryPage />} />
        <Route path="/settings"  element={<SettingsPage />} />
        <Route path="/files"     element={<FileExplorerPage />} />
        <Route path="/whatsapp"  element={<WhatsAppPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;