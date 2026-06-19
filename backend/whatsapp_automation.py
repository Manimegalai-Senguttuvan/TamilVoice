import sys
import json
import time
import os
import ctypes
import pyautogui
import pyperclip

pyautogui.FAILSAFE = False
pyautogui.PAUSE = 0.3

user32 = ctypes.windll.user32


# ---------------- FIND WHATSAPP WINDOW ----------------
def find_whatsapp():
    found = [None]

    def cb(hwnd, _):
        if user32.IsWindowVisible(hwnd):
            buf = ctypes.create_unicode_buffer(256)
            user32.GetWindowTextW(hwnd, buf, 256)
            if "whatsapp" in buf.value.lower():
                found[0] = hwnd
        return True

    CB = ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
    user32.EnumWindows(CB(cb), 0)
    return found[0]


# ---------------- OPEN WHATSAPP ----------------
def open_whatsapp():
    hwnd = find_whatsapp()

    if hwnd:
        user32.ShowWindow(hwnd, 9)
        user32.SetForegroundWindow(hwnd)
        time.sleep(2)
        return True

    # fallback open
    try:
        os.startfile("whatsapp:")
        time.sleep(6)
    except:
        pass

    hwnd = find_whatsapp()

    if hwnd:
        user32.SetForegroundWindow(hwnd)
        time.sleep(2)
        return True

    return False


# ---------------- FORCE FOCUS FIX ----------------
def force_focus():
    time.sleep(1)

    # IMPORTANT: break VS Code focus
    pyautogui.hotkey("alt", "tab")
    time.sleep(1)

    pyautogui.click()
    time.sleep(1)


# ---------------- SEND MESSAGE ----------------
def send_message(contact, message):
    if not open_whatsapp():
        return {"success": False, "message": "WhatsApp not found"}

    force_focus()

    # ---------------- SEARCH CONTACT ----------------
    pyautogui.press("esc")
    time.sleep(0.5)

    pyautogui.hotkey("ctrl", "f")
    time.sleep(1.5)

    pyperclip.copy(contact)
    pyautogui.hotkey("ctrl", "v")
    time.sleep(2)

    pyautogui.press("down")
    pyautogui.press("enter")
    time.sleep(3)

    # ---------------- MESSAGE BOX FIX ----------------
    pyautogui.click(x=800, y=900)  # IMPORTANT FIX (adjust if needed)
    time.sleep(1)

    # ---------------- SEND MESSAGE ----------------
    pyperclip.copy(message)
    pyautogui.hotkey("ctrl", "v")
    time.sleep(1)

    pyautogui.press("enter")

    return {"success": True, "message": "Message sent successfully"}


# ---------------- MAIN ----------------
if __name__ == "__main__":

    if len(sys.argv) < 2:
        print(json.dumps({"success": False, "message": "No input file"}))
        sys.exit(1)

    try:
        with open(sys.argv[1], "r", encoding="utf-8") as f:
            cmd = json.load(f)
    except Exception as e:
        print(json.dumps({"success": False, "message": str(e)}))
        sys.exit(1)

    action = cmd.get("action", "")

    if action == "open":
        result = {
            "success": open_whatsapp(),
            "message": "WhatsApp opened"
        }

    elif action == "send_whatsapp":
        result = send_message(
            cmd.get("contact", ""),
            cmd.get("message", "")
        )

    else:
        result = {"success": False, "message": f"Unknown action: {action}"}

    print(json.dumps(result))