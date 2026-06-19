import sys
import json
import os
import time
import subprocess
import ctypes
import string
import shutil

try:
    import pyautogui
    import pyperclip
    pyautogui.FAILSAFE = False
    pyautogui.PAUSE    = 0.05
    HAS_GUI = True
except:
    HAS_GUI = False

user32 = ctypes.windll.user32

# Your real home is C:\Users\manim
HOME = r"C:\Users\manim"

def find_whatsapp():
    found = [None]
    def cb(hwnd, _):
        if user32.IsWindowVisible(hwnd):
            buf = ctypes.create_unicode_buffer(512)
            user32.GetWindowTextW(hwnd, buf, 512)
            if "whatsapp" in buf.value.lower():
                found[0] = hwnd
        return True
    CB = ctypes.WINFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p)
    user32.EnumWindows(CB(cb), 0)
    return found[0]

def open_whatsapp():
    hwnd = find_whatsapp()
    if hwnd:
        user32.ShowWindow(hwnd, 9)
        user32.SetForegroundWindow(hwnd)
        time.sleep(2)
        return hwnd
    try:
        os.startfile("whatsapp:")
    except:
        for p in [
            os.path.expandvars(r"%LOCALAPPDATA%\WhatsApp\WhatsApp.exe"),
            os.path.expandvars(r"%APPDATA%\WhatsApp\WhatsApp.exe"),
        ]:
            if os.path.exists(p):
                subprocess.Popen([p])
                break
    for _ in range(12):
        time.sleep(1)
        hwnd = find_whatsapp()
        if hwnd:
            user32.SetForegroundWindow(hwnd)
            time.sleep(2)
            return hwnd
    return None
def play_youtube(query):
    """Open YouTube and search + play video automatically"""
    import webbrowser
    import urllib.parse
    search = urllib.parse.quote(query + " official")
    url    = f"https://www.youtube.com/results?search_query={search}"
    webbrowser.open(url)
    time.sleep(3)

    # Use pyautogui to click first video result
    if HAS_GUI:
        try:
            # Press Tab to navigate to first video and Enter to play
            pyautogui.hotkey("ctrl", "l")  # Focus address bar
            time.sleep(0.5)
            pyautogui.press("tab")
            time.sleep(0.3)
            # Navigate to first result
            time.sleep(2)
            # Click first video
            pyautogui.hotkey("alt", "d")
            time.sleep(0.3)
            direct_url = f"https://www.youtube.com/results?search_query={search}"
            pyperclip.copy(direct_url)
            pyautogui.hotkey("ctrl", "v")
            time.sleep(0.3)
            pyautogui.press("enter")
            time.sleep(3)
            # Press Tab several times to reach first video then Enter
            for _ in range(8):
                pyautogui.press("tab")
                time.sleep(0.2)
            pyautogui.press("enter")
        except:
            pass
    return {"success": True, "message": f"Playing {query} on YouTube!"}

def open_browser_url(url):
    """Open any URL in default browser"""
    import webbrowser
    webbrowser.open(url)
    return {"success": True, "message": f"Opened: {url}"}

def system_volume(action):
    """Control system volume"""
    try:
        if action == "up":
            for _ in range(5):
                pyautogui.press("volumeup")
        elif action == "down":
            for _ in range(5):
                pyautogui.press("volumedown")
        elif action == "mute":
            pyautogui.press("volumemute")
        return {"success": True, "message": f"Volume {action}!"}
    except Exception as e:
        return {"success": False, "message": str(e)}

def take_screenshot():
    """Take screenshot"""
    try:
        import subprocess
        subprocess.Popen(["snippingtool", "/clip"])
        return {"success": True, "message": "Screenshot taken!"}
    except:
        try:
            subprocess.Popen(["powershell", "-Command",
                "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('%{PRTSC}')"])
            return {"success": True, "message": "Screenshot taken!"}
        except Exception as e:
            return {"success": False, "message": str(e)}
def go_to_contact(hwnd, target):
    if not HAS_GUI:
        return False, "pyautogui not installed"
    try:
        # Step 1 — Force focus on WhatsApp
        user32.ShowWindow(hwnd, 9)
        user32.SetForegroundWindow(hwnd)
        time.sleep(1.5)

        # Step 2 — Click top-left of WhatsApp to make sure
        # the sidebar has focus, not the chat input
        import ctypes.wintypes
        rect = ctypes.wintypes.RECT()
        ctypes.windll.user32.GetWindowRect(hwnd, ctypes.byref(rect))
        w = rect.right  - rect.left
        h = rect.bottom - rect.top
        x = rect.left
        y = rect.top

        # Click the WhatsApp logo/home area (top left corner)
        pyautogui.click(x + 30, y + 30)
        time.sleep(0.5)

        # Step 3 — Press Escape many times to exit any open chat
        for _ in range(8):
            pyautogui.press("escape")
            time.sleep(0.15)
        time.sleep(0.8)

        # Step 4 — Click the new chat / pencil button
        # It's usually at top-right of the sidebar (~75% right, 6% down)
        pencil_x = x + int(w * 0.27)
        pencil_y = y + int(h * 0.06)
        pyautogui.click(pencil_x, pencil_y)
        time.sleep(1.5)

        # Step 5 — If new chat opened, type contact name
        # If not, try Ctrl+F
        pyperclip.copy(str(target).strip())
        pyautogui.hotkey("ctrl", "v")
        time.sleep(1)

        # Check if something was typed — if not, use Ctrl+F
        pyautogui.hotkey("ctrl", "a")
        time.sleep(0.2)
        pyautogui.press("delete")
        time.sleep(0.2)

        # Use Ctrl+F as reliable fallback
        pyautogui.hotkey("ctrl", "f")
        time.sleep(2)

        # Clear and type
        pyautogui.hotkey("ctrl", "a")
        time.sleep(0.2)
        pyautogui.press("delete")
        time.sleep(0.2)
        pyperclip.copy(str(target).strip())
        pyautogui.hotkey("ctrl", "v")
        time.sleep(3)

        # Step 6 — Select first result
        pyautogui.press("down")
        time.sleep(1)
        pyautogui.press("enter")
        time.sleep(2.5)

        return True, "OK"
    except Exception as e:
        return False, str(e)
    
def send_message(contact, message, phone=""):
    if not HAS_GUI:
        return {"success": False, "message": "pyautogui not installed. Run: pip install pyautogui pyperclip"}
    hwnd = open_whatsapp()
    if not hwnd:
        return {"success": False, "message": "WhatsApp not found. Install WhatsApp desktop app."}
    target = str(contact).strip() if contact else str(phone).strip()
    ok, err = go_to_contact(hwnd, target)
    if not ok:
        return {"success": False, "message": f"Contact error: {err}"}
    try:
        pyperclip.copy(str(message))
        pyautogui.hotkey("ctrl", "v")
        time.sleep(0.8)
        pyautogui.press("enter")
        time.sleep(0.5)
        return {"success": True, "message": f"Message sent to {target}!"}
    except Exception as e:
        return {"success": False, "message": str(e)}

def make_call(contact, phone="", video=False):
    if not HAS_GUI:
        return {"success": False, "message": "pyautogui not installed"}
    hwnd = open_whatsapp()
    if not hwnd:
        return {"success": False, "message": "WhatsApp not found"}
    target = str(contact).strip() if contact else str(phone).strip()
    ok, err = go_to_contact(hwnd, target)
    if not ok:
        return {"success": False, "message": f"Contact not found: {err}"}
    time.sleep(1)
    try:
        if video:
            pyautogui.hotkey("ctrl", "shift", "v")
        else:
            pyautogui.hotkey("ctrl", "shift", "p")
        time.sleep(1.5)
        return {"success": True, "message": f"{'Video' if video else 'Voice'} call started with {target}!"}
    except Exception as e:
        return {"success": False, "message": str(e)}

def send_whatsapp_file(contact, file_path, phone=""):
    if not HAS_GUI:
        return {"success": False, "message": "pyautogui not installed"}
    if not os.path.exists(file_path):
        return {"success": False, "message": f"File not found: {file_path}"}
    hwnd = open_whatsapp()
    if not hwnd:
        return {"success": False, "message": "WhatsApp not found"}
    target = str(contact).strip() if contact else str(phone).strip()
    ok, err = go_to_contact(hwnd, target)
    if not ok:
        return {"success": False, "message": f"Contact not found: {err}"}

    ext = os.path.splitext(file_path)[1].lower()
    img_exts = [".jpg", ".jpeg", ".png", ".gif", ".bmp", ".webp"]

    if ext in img_exts:
        try:
            import win32clipboard
            from PIL import Image
            import io
            img = Image.open(file_path)
            output = io.BytesIO()
            img.convert("RGB").save(output, "BMP")
            data = output.getvalue()[14:]
            output.close()
            win32clipboard.OpenClipboard()
            win32clipboard.EmptyClipboard()
            win32clipboard.SetClipboardData(win32clipboard.CF_DIB, data)
            win32clipboard.CloseClipboard()
            pyautogui.hotkey("ctrl", "v")
            time.sleep(2)
            pyautogui.press("enter")
            time.sleep(1)
            return {"success": True, "message": f"Image sent to {target}!"}
        except Exception as e1:
            try:
                ps = f"Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Clipboard]::SetImage([System.Drawing.Image]::FromFile('{file_path}'))"
                subprocess.run(["powershell", "-Command", ps], capture_output=True, timeout=10)
                time.sleep(0.5)
                pyautogui.hotkey("ctrl", "v")
                time.sleep(2)
                pyautogui.press("enter")
                time.sleep(1)
                return {"success": True, "message": f"Image sent to {target}!"}
            except Exception as e2:
                return {"success": False, "message": f"Image error: {str(e2)}"}
    else:
        subprocess.Popen(f'explorer /select,"{file_path}"')
        pyperclip.copy(file_path)
        return {"success": True, "message": f"File explorer opened with {os.path.basename(file_path)} selected."}

def search_file(filename):
    skip = {"windows", "program files", "programdata", "$recycle",
            "system32", "node_modules", ".git", "temp", "winsxs"}

    locations = [
        os.path.join(HOME, "Downloads"),
        os.path.join(HOME, "Documents"),
        os.path.join(HOME, "Desktop"),
        os.path.join(HOME, "Pictures"),
        os.path.join(HOME, "Videos"),
        os.path.join(HOME, "Music"),
        os.path.join(HOME, "OneDrive"),
        os.path.join(HOME, "OneDrive", "Documents"),
        HOME,
    ]
    for letter in string.ascii_uppercase:
        p = f"{letter}:\\"
        if os.path.exists(p):
            locations.append(p)

    def is_bad(path):
        return any(s in path.lower() for s in skip)

    def search_dir(directory, name, depth=0):
        if depth > 5 or is_bad(directory):
            return []
        results = []
        try:
            for entry in os.scandir(directory):
                if len(results) >= 5: break
                try:
                    if entry.is_file(follow_symlinks=False):
                        if name.lower() in entry.name.lower():
                            stat = entry.stat()
                            sz = stat.st_size
                            size = f"{sz} B" if sz < 1024 else \
                                   f"{sz // 1024} KB" if sz < 1024 * 1024 else \
                                   f"{sz // (1024 * 1024)} MB"
                            results.append({
                                "name": entry.name,
                                "path": entry.path,
                                "size": size,
                                "folder": directory
                            })
                    elif entry.is_dir(follow_symlinks=False) and depth < 4:
                        if not is_bad(entry.path):
                            results.extend(search_dir(entry.path, name, depth + 1))
                except:
                    pass
        except:
            pass
        return results

    for loc in locations:
        if not os.path.exists(loc): continue
        found = search_dir(loc, filename)
        if found:
            return {"files": found, "count": len(found)}
    return {"files": [], "count": 0}

def list_folder(folder_path):
    try:
        if not os.path.exists(folder_path):
            return {"error": f"Not found: {folder_path}", "items": []}
        items = []
        for entry in os.scandir(folder_path):
            try:
                is_dir = entry.is_dir(follow_symlinks=False)
                stat = entry.stat()
                sz = stat.st_size
                size = f"{sz} B" if sz < 1024 else \
                       f"{sz // 1024} KB" if sz < 1024 * 1024 else \
                       f"{sz // (1024 * 1024)} MB"
                items.append({
                    "name": entry.name,
                    "path": entry.path,
                    "isDir": is_dir,
                    "size": "" if is_dir else size,
                    "modified": time.strftime("%d %b %Y", time.localtime(stat.st_mtime))
                })
            except:
                pass
        items.sort(key=lambda x: (not x["isDir"], x["name"].lower()))
        return {"items": items, "count": len(items), "path": folder_path}
    except Exception as e:
        return {"error": str(e), "items": []}

def get_drives():
    drives = []
    for letter in string.ascii_uppercase:
        path = f"{letter}:\\"
        if os.path.exists(path):
            try:
                total, used, free = shutil.disk_usage(path)
                drives.append({
                    "name": path, "label": letter,
                    "free": f"{free // (1024 ** 3)} GB",
                    "total": f"{total // (1024 ** 3)} GB"
                })
            except:
                drives.append({"name": path, "label": letter, "free": "?", "total": "?"})
    return {"drives": drives}

def get_user_paths():
    return {
        "home":      HOME,
        "downloads": os.path.join(HOME, "Downloads"),
        "documents": os.path.join(HOME, "Documents"),
        "desktop":   os.path.join(HOME, "Desktop"),
        "pictures":  os.path.join(HOME, "Pictures"),
        "videos":    os.path.join(HOME, "Videos"),
        "music":     os.path.join(HOME, "Music"),
        "username":  "manim"
    }

def delete_item(path):
    try:
        if os.path.isfile(path):   os.remove(path)
        elif os.path.isdir(path):  shutil.rmtree(path)
        else: return {"success": False, "message": "Not found"}
        return {"success": True, "message": f"Deleted: {os.path.basename(path)}"}
    except Exception as e:
        return {"success": False, "message": str(e)}

def rename_item(path, new_name):
    try:
        new_path = os.path.join(os.path.dirname(path), new_name)
        os.rename(path, new_path)
        return {"success": True, "message": f"Renamed to: {new_name}", "newPath": new_path}
    except Exception as e:
        return {"success": False, "message": str(e)}

def open_file(path):
    try:
        os.startfile(path)
        return {"success": True, "message": f"Opened: {os.path.basename(path)}"}
    except Exception as e:
        return {"success": False, "message": str(e)}

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"error": "No input file given"}))
        sys.exit(1)
    try:
        with open(sys.argv[1], "r", encoding="utf-8") as f:
            cmd = json.load(f)
    except Exception as e:
        print(json.dumps({"success": False, "message": f"Read error: {str(e)}"}))
        sys.exit(1)

    action = cmd.get("action", "")
    if   action == "send_whatsapp":
        result = send_message(cmd.get("contact",""), cmd.get("message",""), cmd.get("phone",""))
    elif action == "send_whatsapp_file":
        result = send_whatsapp_file(cmd.get("contact",""), cmd.get("filePath",""), cmd.get("phone",""))
    elif action == "call_whatsapp":
        result = make_call(cmd.get("contact",""), cmd.get("phone",""), cmd.get("video",False))
    elif action == "search_file":
        result = search_file(cmd.get("filename",""))
    elif action == "list_folder":
        result = list_folder(cmd.get("path",""))
    elif action == "get_drives":
        result = get_drives()
    elif action == "get_user_paths":
        result = get_user_paths()
    elif action == "delete_item":
        result = delete_item(cmd.get("path",""))
    elif action == "rename_item":
        result = rename_item(cmd.get("path",""), cmd.get("newName",""))
    elif action == "open_file":
        result = open_file(cmd.get("path",""))
    elif action == "open_whatsapp":
        hwnd   = open_whatsapp()
        result = {"success": bool(hwnd), "message": "WhatsApp opened!" if hwnd else "WhatsApp not found."}
    elif action == "play_youtube":
         result = play_youtube(cmd.get("query", ""))
    elif action == "open_url":
        result = open_browser_url(cmd.get("url", ""))
    elif action == "volume":
        result = system_volume(cmd.get("direction", "up"))
    elif action == "screenshot":
        result = take_screenshot()
    else:
        result = {"success": False, "message": f"Unknown: {action}"}
    

    print(json.dumps(result))