import { sendGmailAuto, getGmailToken, fixEmailAddress } from "./gmailService";
import { askGemini } from "./gemini";

const API = "http://localhost:5000/api/file";
const WA  = "http://localhost:5000/api/whatsapp";

export interface FileSendResult {
  success: boolean;
  message: string;
}

// ── Smart extract filename ────────────────────────────────────────────────
function extractFileName(text: string): string {
  const lower = text.toLowerCase();

  // File extensions to look for
  const extensions = [
    "pdf","doc","docx","txt","jpg","jpeg","png","mp4","mp3",
    "xlsx","xls","ppt","pptx","zip","rar","csv","json","py",
    "js","ts","html","css","gif","webp","wav","flac","mkv","avi","mp3"
  ];

  // Direct match with extension
  for (const ext of extensions) {
    const regex = new RegExp(`([a-zA-Z0-9_\\-]+\\.${ext})`, "i");
    const match = text.match(regex);
    if (match) return match[1].trim();
  }

  // Voice pattern "mani dot txt" or "mani dot pdf"
  const dotPattern = /([a-zA-Z0-9_\-]+)\s+dot\s+([a-zA-Z0-9]+)/i;
  const dotMatch   = text.match(dotPattern);
  if (dotMatch) return `${dotMatch[1]}.${dotMatch[2]}`;

  // Word before "file" keyword
  const beforeFile = /(\S+)\s+(?:file|document|photo|image|video|picture)/i;
  const fileMatch  = text.match(beforeFile);
  if (fileMatch && !["the","my","this","a","an"].includes(fileMatch[1].toLowerCase())) {
    return fileMatch[1];
  }

  return "";
}

// ── Parse file send command ───────────────────────────────────────────────
export async function parseFileSendCommand(voiceCommand: string): Promise<{
  fileName:  string;
  email:     string;
  phone:     string;
  contact:   string;
  platform:  "email" | "whatsapp";
} | null> {
  // Quick local parse
  const localFileName = extractFileName(voiceCommand);
  const lower         = voiceCommand.toLowerCase();

  // Direct email
  const emailMatch = voiceCommand.match(
    /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/
  );
  const localEmail = emailMatch ? emailMatch[0] : fixEmailAddress(voiceCommand);

  // Quick platform detection
  const isWhatsApp = lower.includes("whatsapp") ||
                     lower.includes("watsapp")   ||
                     lower.includes("what's app");

  if (localFileName && (localEmail.includes("@") || isWhatsApp)) {
    return {
      fileName: localFileName,
      email:    localEmail.includes("@") ? localEmail : "",
      phone:    "",
      contact:  "",
      platform: isWhatsApp ? "whatsapp" : "email"
    };
  }

  // AI parse for complex commands
  const prompt = `Extract file sending details from: "${voiceCommand}"

Rules:
- "dot" = "." → "mani dot txt" = "mani.txt"
- "at" = "@" → "user at gmail dot com" = "user@gmail.com"
- Contact names like "AMMA", "John", "Boss" are WhatsApp contacts
- Phone numbers are for WhatsApp
- Email addresses are for email sending
- Ignore words like "from", "downloads", "folder" - they describe location not the target

Reply ONLY in JSON (no extra text):
{
  "fileName": "filename.ext or empty",
  "email": "email@domain.com or empty",
  "phone": "phone number or empty",
  "contact": "contact name like AMMA or Boss or empty",
  "platform": "email or whatsapp"
}`;

  try {
    const response = await askGemini(prompt, []);
    const clean    = response.replace(/```json|```/g, "").trim();
    const start    = clean.indexOf("{");
    const end      = clean.lastIndexOf("}");
    if (start === -1 || end === -1) return null;
    const data     = JSON.parse(clean.substring(start, end + 1));

    if (data.email)    data.email    = fixEmailAddress(data.email);
    if (data.fileName) data.fileName = data.fileName
      .replace(/\s+dot\s+/gi, ".")
      .replace(/\s/g, "");

    return data;
  } catch {
    return localFileName ? {
      fileName: localFileName,
      email:    localEmail.includes("@") ? localEmail : "",
      phone:    "",
      contact:  "",
      platform: isWhatsApp ? "whatsapp" : "email"
    } : null;
  }
}

// ── Search file on ALL drives ─────────────────────────────────────────────
export async function searchFile(fileName: string): Promise<{
  found:  boolean;
  path:   string;
  name:   string;
  size:   string;
  folder: string;
} | null> {
  try {
    const res  = await fetch(
      `${API}/search?name=${encodeURIComponent(fileName)}`
    );
    const data = await res.json();

    if (data.files && data.files.length > 0)
      return { found: true, ...data.files[0] };

    // Try without extension
    const nameOnly = fileName.replace(/\.[^/.]+$/, "");
    if (nameOnly !== fileName && nameOnly.length > 0) {
      const res2  = await fetch(
        `${API}/search?name=${encodeURIComponent(nameOnly)}`
      );
      const data2 = await res2.json();
      if (data2.files && data2.files.length > 0)
        return { found: true, ...data2.files[0] };
    }

    return null;
  } catch { return null; }
}

// ── Download file from backend ────────────────────────────────────────────
export async function downloadFile(filePath: string): Promise<File | null> {
  try {
    const res = await fetch(
      `${API}/download?path=${encodeURIComponent(filePath)}`
    );
    if (!res.ok) return null;
    const blob     = await res.blob();
    const fileName = filePath.split("\\").pop() || "file";
    return new File([blob], fileName, {
      type: blob.type || "application/octet-stream"
    });
  } catch { return null; }
}

// ── Auto send file via Gmail ──────────────────────────────────────────────
export async function autoSendFile(
  fileName:  string,
  toEmail:   string,
  onStatus:  (msg: string) => void
): Promise<FileSendResult> {
  const token = getGmailToken();
  if (!token) {
    return {
      success: false,
      message: "Gmail not connected. Please click Connect Gmail in the dashboard."
    };
  }

  onStatus(`Searching for "${fileName}" on all drives...`);
  const found = await searchFile(fileName);

  if (!found) {
    return {
      success: false,
      message: `Could not find "${fileName}" on your PC.\n\nCheck:\n• Is the file name correct?\n• Is the file saved somewhere on your PC?`
    };
  }

  onStatus(`Found "${found.name}"! Preparing to attach...`);
  const file = await downloadFile(found.path);

  if (!file) {
    return {
      success: false,
      message: "Found the file but could not read it. Please check permissions."
    };
  }

  onStatus(`Sending "${found.name}" to ${toEmail}...`);
  return await sendGmailAuto(
    toEmail,
    `File: ${found.name}`,
    `Hello,\n\nPlease find the attached file.\n\nFile: ${found.name}\nSize: ${found.size}\n\nSent via Accessibility Assistant.`,
    [file]
  );
}

// ── Auto send file via WhatsApp ───────────────────────────────────────────
export async function autoSendFileWhatsApp(
  fileName:    string,
  contactName: string,
  phone:       string,
  onStatus:    (msg: string) => void
): Promise<FileSendResult> {
  onStatus(`Searching for "${fileName}" on all drives...`);
  const found = await searchFile(fileName);

  if (!found) {
    return {
      success: false,
      message: `Could not find "${fileName}". Check the file name and try again.`
    };
  }

  onStatus(`Found "${found.name}"! Opening WhatsApp...`);

  try {
    const res  = await fetch(`${WA}/send-file`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({
        phone,
        contactName: contactName || phone,
        fileName:    found.name,
        filePath:    found.path,
        message:     `Please find the file: ${found.name}`
      })
    });
    const data = await res.json();
    return { success: data.success, message: data.message };
  } catch {
    return {
      success: false,
      message: "Could not connect to backend."
    };
  }
}

// ── Check if file send command ────────────────────────────────────────────
export function isFileSendCommand(cmd: string): boolean {
  const lower = cmd.toLowerCase();

  const hasFileKeyword =
    lower.includes(".pdf")       || lower.includes(".doc")   ||
    lower.includes(".docx")      || lower.includes(".txt")   ||
    lower.includes(".jpg")       || lower.includes(".jpeg")  ||
    lower.includes(".png")       || lower.includes(".mp4")   ||
    lower.includes(".mp3")       || lower.includes(".xlsx")  ||
    lower.includes(".pptx")      || lower.includes(".zip")   ||
    lower.includes(" dot pdf")   || lower.includes(" dot doc")||
    lower.includes(" dot txt")   || lower.includes(" dot jpg")||
    lower.includes(" dot png")   || lower.includes(" dot mp4")||
    (lower.includes("file")      && !lower.includes("file explorer") &&
     !lower.includes("file manager"));

  const hasSendKeyword =
    lower.includes("send")    ||
    lower.includes("share")   ||
    lower.includes("forward") ||
    lower.includes("attach");

  return hasFileKeyword && hasSendKeyword;
}