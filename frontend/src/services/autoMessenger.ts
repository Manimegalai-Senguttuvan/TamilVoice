import { askGemini } from "./gemini";
import { fixEmailAddress } from "./gmailService";

export interface MessageData {
  platform: "whatsapp" | "email" | "gmail";
  contact:  string;
  message:  string;
  phone?:   string;
  email?:   string;
}

// ── Parse voice command using AI ──────────────────────────────────────────
export async function parseMessageCommand(
  voiceCommand: string
): Promise<MessageData | null> {
  const prompt = `Extract messaging details from this voice command: "${voiceCommand}"

Reply ONLY in this exact JSON format, nothing else:
{
  "platform": "whatsapp" or "email" or "gmail",
  "contact": "the contact name",
  "message": "the message to send",
  "phone": "phone number if mentioned else empty string",
  "email": "email address if mentioned else empty string"
}

Important rules:
- If user says "at" between words it means @ symbol in email
- If user says "dot" it means . in email
- Examples:
  "Send WhatsApp to Mani saying I will be late" → platform: whatsapp, contact: Mani, message: I will be late
  "Email to 717824i136 at kce dot ac dot in saying hello" → platform: gmail, contact: 717824i136, email: 717824i136@kce.ac.in, message: hello
  "Send message to John good morning" → platform: whatsapp, contact: John, message: good morning`;

  try {
    const response = await askGemini(prompt, []);
    const clean    = response.replace(/```json|```/g, "").trim();
    const start    = clean.indexOf("{");
    const end      = clean.lastIndexOf("}");
    if (start === -1 || end === -1) return null;
    const data     = JSON.parse(clean.substring(start, end + 1));

    // Fix email address from voice
    if (data.email) data.email = fixEmailAddress(data.email);

    return data as MessageData;
  } catch {
    return null;
  }
}

// ── Check if command is a message command ─────────────────────────────────
export function isMessageCommand(cmd: string): boolean {
  const lower = cmd.toLowerCase();

  // Exclude file send commands - handle separately
  if (
    lower.includes("send file")     ||
    lower.includes("send photo")    ||
    lower.includes("send document") ||
    lower.includes("send image")    ||
    lower.includes("send video")    ||
    (lower.includes("send") && lower.includes("file"))
  ) return false;

  return (
    lower.includes("send whatsapp")    ||
    lower.includes("send message")     ||
    lower.includes("whatsapp to")      ||
    lower.includes("message to")       ||
    lower.includes("send email")       ||
    lower.includes("email to")         ||
    lower.includes("send mail")        ||
    lower.includes("gmail to")         ||
    lower.includes("send gmail")       ||
    (lower.includes("send") && (
      lower.includes("whatsapp") ||
      lower.includes("email")    ||
      lower.includes("message")  ||
      lower.includes("mail")     ||
      lower.includes("gmail")
    ))
  );
}