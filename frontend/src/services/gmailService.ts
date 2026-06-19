// ── Gmail API Service ─────────────────────────────────────────────────────

let accessToken: string | null = null;

export function setGmailToken(token: string) {
  accessToken = token;
  localStorage.setItem("gmail_token", token);
}

export function getGmailToken(): string | null {
  if (accessToken) return accessToken;
  return localStorage.getItem("gmail_token");
}

// ── Fix voice email address ───────────────────────────────────────────────
export function fixEmailAddress(voiceText: string): string {
  let text = voiceText.toLowerCase().trim();
  
  // Fix common voice patterns
  text = text
    .replace(/\s+at\s+/gi, "@")
    .replace(/\s+dot\s+/gi, ".")
    .replace(/\s+underscore\s+/gi, "_")
    .replace(/\s+hyphen\s+/gi, "-")
    .replace(/\s+dash\s+/gi, "-")
    .replace(/\s+forward slash\s+/gi, "/");

  // Extract just the email part
  const emailMatch = text.match(/[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}/);
  if (emailMatch) return emailMatch[0];

  // Remove spaces if it looks like email
  if (text.includes("@")) {
    return text.replace(/\s/g, "");
  }

  return text;
}

// ── Send email automatically via Gmail API ────────────────────────────────
export async function sendGmailAuto(
  to:      string,
  subject: string,
  body:    string,
  attachments?: File[]
): Promise<{ success: boolean; message: string }> {
  const token = getGmailToken();

  if (!token) {
    return {
      success: false,
      message: "Not logged in to Gmail. Please connect Gmail first."
    };
  }

  try {
    let emailContent: string;

    if (attachments && attachments.length > 0) {
      emailContent = await buildMultipartEmail(to, subject, body, attachments);
    } else {
      emailContent = buildSimpleEmail(to, subject, body);
    }

    const res = await fetch(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
      {
        method:  "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type":  "application/json"
        },
        body: JSON.stringify({ raw: emailContent })
      }
    );

    if (res.status === 401) {
      localStorage.removeItem("gmail_token");
      accessToken = null;
      return {
        success: false,
        message: "Gmail session expired. Please reconnect Gmail."
      };
    }

    if (!res.ok) {
      const err = await res.json();
      return {
        success: false,
        message: `Gmail error: ${err.error?.message || "Unknown error"}`
      };
    }

    return { success: true, message: `Email sent to ${to} successfully!` };
  } catch (err: any) {
    return { success: false, message: `Failed to send: ${err.message}` };
  }
}

// ── Build simple email ────────────────────────────────────────────────────
function buildSimpleEmail(to: string, subject: string, body: string): string {
  const email = [
    `To: ${to}`,
    `Subject: ${subject}`,
    `MIME-Version: 1.0`,
    `Content-Type: text/plain; charset=utf-8`,
    `Content-Transfer-Encoding: 7bit`,
    ``,
    body
  ].join("\r\n");

  return btoa(unescape(encodeURIComponent(email)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

// ── Build multipart email with attachments ────────────────────────────────
async function buildMultipartEmail(
  to:          string,
  subject:     string,
  body:        string,
  attachments: File[]
): Promise<string> {
  const boundary = "boundary_" + Math.random().toString(36).substring(2);

  let email = [
    `To: ${to}`,
    `Subject: ${subject}`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    ``,
    `--${boundary}`,
    `Content-Type: text/plain; charset=utf-8`,
    ``,
    body,
    ``
  ].join("\r\n");

  for (const file of attachments) {
    const base64 = await fileToBase64(file);
    email += [
      `--${boundary}`,
      `Content-Type: ${file.type || "application/octet-stream"}`,
      `Content-Transfer-Encoding: base64`,
      `Content-Disposition: attachment; filename="${file.name}"`,
      ``,
      base64,
      ``
    ].join("\r\n");
  }

  email += `--${boundary}--`;

  return btoa(unescape(encodeURIComponent(email)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

// ── File to base64 ────────────────────────────────────────────────────────
function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader  = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(",")[1]);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ── Get Gmail user email ──────────────────────────────────────────────────
export async function getGmailUser(): Promise<string> {
  const token = getGmailToken();
  if (!token) return "";
  try {
    const res  = await fetch(
      "https://gmail.googleapis.com/gmail/v1/users/me/profile",
      { headers: { "Authorization": `Bearer ${token}` } }
    );
    const data = await res.json();
    return data.emailAddress || "";
  } catch {
    return "";
  }
}