const GROQ_KEY = import.meta.env.VITE_GROQ_KEY;

export async function askGemini(
  message: string,
  history: { role: string; text: string }[]
): Promise<string> {
  const messages = [
    {
      role: "system",
      content: `You are Jarvis, an AI assistant for a blind/disabled person named Manisha (Boss).
You help with:
- WhatsApp messages and calls
- Sending emails via Gmail  
- Opening apps and websites
- File management
- System commands
- General questions

When Boss gives a command, understand it accurately even with Indian English accent.
Always respond concisely. Address the user as "Boss".
For actions say "Done Boss" or "On it Boss".`
    },
    ...history.slice(-6).map(h => ({
      role: h.role === "user" ? "user" : "assistant",
      content: h.text
    })),
    { role: "user", content: message }
  ];

  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${GROQ_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model:       "llama-3.1-8b-instant",
      max_tokens:  400,
      temperature: 0.3,
      messages
    })
  });

  if (!res.ok) throw new Error(`Groq error: ${res.status}`);
  const data = await res.json();
  return data.choices?.[0]?.message?.content || "Sorry Boss, no response.";
}

// Parse WhatsApp/Email commands with AI
export async function parseCommand(userSaid: string): Promise<{
  action:   string;
  contact?: string;
  phone?:   string;
  message?: string;
  fileName?: string;
  email?:   string;
  app?:     string;
  query?:   string;
} | null> {
  const prompt = `Parse this voice command from an Indian user: "${userSaid}"

Extract the action and details. Return ONLY valid JSON, nothing else.

Possible actions: send_whatsapp, call_whatsapp, video_call_whatsapp, send_email, open_app, play_youtube, search_google, take_screenshot, check_battery, lock_computer, send_file_whatsapp, send_file_email, open_file, general_question

Rules:
- Contact names: AMMA=mother, APPA=father, Boss, Anna=brother, Akka=sister
- "hi" or "hii" or "hello" are valid messages
- "watsapp"/"whatsup"/"what's app" = whatsapp
- Extract EXACT contact name mentioned
- "send hii to amma on whatsapp" → action:send_whatsapp, contact:AMMA, message:hi
- "call amma" → action:call_whatsapp, contact:AMMA
- "open youtube and play bts butter" → action:play_youtube, query:bts butter
- "open chrome" → action:open_app, app:chrome
- "send mani.pdf to amma" → action:send_file_whatsapp, contact:AMMA, fileName:mani.pdf
- "email report to boss@gmail.com" → action:send_email, email:boss@gmail.com

Return JSON like:
{"action":"send_whatsapp","contact":"AMMA","message":"hi"}`;

  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${GROQ_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        max_tokens: 200,
        temperature: 0,
        messages: [{ role: "user", content: prompt }]
      })
    });

    if (!res.ok) return null;
    const data = await res.json();
    const text = data.choices?.[0]?.message?.content || "";
    const s = text.indexOf("{");
    const e = text.lastIndexOf("}");
    if (s === -1 || e === -1) return null;
    return JSON.parse(text.substring(s, e + 1));
  } catch {
    return null;
  }
}