using Microsoft.AspNetCore.Mvc;
using System.Diagnostics;
using System.Threading;

namespace backend.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class CommandController : ControllerBase
    {
        // ── Main command endpoint ─────────────────────────────────────────────
        [HttpPost]
        public IActionResult Execute([FromBody] CommandRequest request)
        {
            string cmd      = request.Text.ToLower().Trim();
            string response = ProcessCommand(cmd);
            return Ok(new { response, success = true });
        }

        // ── Smart open endpoint ───────────────────────────────────────────────
        [HttpPost("smart-open")]
        public IActionResult SmartOpen([FromBody] CommandRequest request)
        {
            string appName   = request.Text.ToLower().Trim();
            bool   installed = IsInstalled(appName);

            if (installed)
            {
                string result = Launch(GetExeName(appName), $"Opening {appName}");
                return Ok(new
                {
                    response  = result,
                    installed = true,
                    action    = "opened"
                });
            }
            else
            {
                return Ok(new
                {
                    response    = $"{appName} is not installed on your PC. Want me to find it?",
                    installed   = false,
                    action      = "not_found",
                    downloadUrl = GetDownloadUrl(appName)
                });
            }
        }

        // ── Process command ───────────────────────────────────────────────────
        private string ProcessCommand(string cmd)
        {
            // ── Desktop apps ──────────────────────────────────────────────────
            if (cmd.Contains("open file manager") ||
            cmd.Contains("open explorer")     ||
            cmd.Contains("open file explorer")||
            cmd.Contains("my files")          ||
            cmd.Contains("show files"))
            return Launch("explorer", "Opening Windows File Explorer");
            // These are ALWAYS on Windows — use LaunchUri not Launch
if (cmd.Contains("open camera"))
    return LaunchUri("microsoft.windows.camera:", "Opening Camera");

if (cmd.Contains("open settings"))
    return LaunchUri("ms-settings:", "Opening Windows Settings");

if (cmd.Contains("open calculator"))
    return LaunchUri("calculator:", "Opening Calculator");
            if (cmd.Contains("open chrome"))
                return Launch("chrome", "Opening Chrome");
            if (cmd.Contains("open edge"))
                return Launch("msedge", "Opening Edge");
            if (cmd.Contains("open firefox"))
                return Launch("firefox", "Opening Firefox");
            if (cmd.Contains("open notepad"))
                return Launch("notepad", "Opening Notepad");
            if (cmd.Contains("open calculator"))
                return Launch("calc", "Opening Calculator");
            if (cmd.Contains("open paint"))
                return Launch("mspaint", "Opening Paint");
            if (cmd.Contains("open task manager"))
                return Launch("taskmgr", "Opening Task Manager");
            if (cmd.Contains("open file manager") || cmd.Contains("open explorer"))
                return Launch("explorer", "Opening File Manager");
            if (cmd.Contains("open vs code") || cmd.Contains("open vscode") || cmd.Contains("open code"))
                return Launch("code", "Opening VS Code");
            if (cmd.Contains("open discord"))
                return Launch("discord", "Opening Discord");
            if (cmd.Contains("open zoom"))
                return Launch("zoom", "Opening Zoom");
            if (cmd.Contains("open word"))
                return Launch("winword", "Opening Microsoft Word");
            if (cmd.Contains("open excel"))
                return Launch("excel", "Opening Microsoft Excel");
            if (cmd.Contains("open powerpoint"))
                return Launch("powerpnt", "Opening PowerPoint");
            if (cmd.Contains("open cmd") || cmd.Contains("open command"))
                return Launch("cmd", "Opening Command Prompt");
            if (cmd.Contains("open git"))
                return Launch("git-bash", "Opening Git Bash");
            if (cmd.Contains("open python"))
                return Launch("python", "Opening Python");
            if (cmd.Contains("open vlc"))
                return Launch("vlc", "Opening VLC");

            // ── Store / UWP apps ──────────────────────────────────────────────
            if (cmd.Contains("open whatsapp"))
                return LaunchUri("whatsapp:", "Opening WhatsApp");
            if (cmd.Contains("open spotify"))
                return LaunchUri("spotify:", "Opening Spotify");
            if (cmd.Contains("open telegram"))
                return LaunchUri("tg:", "Opening Telegram");
            if (cmd.Contains("open teams"))
                return LaunchUri("msteams:", "Opening Microsoft Teams");
            if (cmd.Contains("open settings"))
                return LaunchUri("ms-settings:", "Opening Settings");
            if (cmd.Contains("open store"))
                return LaunchUri("ms-windows-store:", "Opening Microsoft Store");
            if (cmd.Contains("open camera"))
                return LaunchUri("microsoft.windows.camera:", "Opening Camera");
            if (cmd.Contains("open clock"))
                return LaunchUri("ms-clock:", "Opening Clock");
            if (cmd.Contains("open photos"))
                return LaunchUri("ms-photos:", "Opening Photos");
            if (cmd.Contains("open maps"))
                return LaunchUri("bingmaps:", "Opening Maps");
            if (cmd.Contains("open mail"))
                return LaunchUri("outlookmail:", "Opening Mail");
            if (cmd.Contains("open calendar"))
                return LaunchUri("outlookcal:", "Opening Calendar");

            // ── Web apps ──────────────────────────────────────────────────────
            if (cmd.Contains("open youtube"))
                return LaunchUri("https://youtube.com", "Opening YouTube");
            if (cmd.Contains("open instagram"))
                return LaunchUri("https://instagram.com", "Opening Instagram");
            if (cmd.Contains("open facebook"))
                return LaunchUri("https://facebook.com", "Opening Facebook");
            if (cmd.Contains("open twitter"))
                return LaunchUri("https://twitter.com", "Opening Twitter");
            if (cmd.Contains("open gmail"))
                return LaunchUri("https://gmail.com", "Opening Gmail");
            if (cmd.Contains("open google"))
                return LaunchUri("https://google.com", "Opening Google");
            if (cmd.Contains("open linkedin"))
                return LaunchUri("https://linkedin.com", "Opening LinkedIn");
            if (cmd.Contains("open github"))
                return LaunchUri("https://github.com", "Opening GitHub");
            if (cmd.Contains("open netflix"))
                return LaunchUri("https://netflix.com", "Opening Netflix");
            if (cmd.Contains("open amazon"))
                return LaunchUri("https://amazon.in", "Opening Amazon");

            // ── System commands ───────────────────────────────────────────────
            if (cmd.Contains("shutdown") || cmd.Contains("shut down"))
                return RunCmd("shutdown /s /t 5", "Shutting down in 5 seconds");
            if (cmd.Contains("restart") || cmd.Contains("reboot"))
                return RunCmd("shutdown /r /t 5", "Restarting in 5 seconds");
            if (cmd.Contains("lock") || cmd.Contains("lock screen"))
                return RunCmd("rundll32.exe user32.dll,LockWorkStation", "Locking your computer");
            if (cmd.Contains("sleep") || cmd.Contains("hibernate"))
                return RunCmd("rundll32.exe powrprof.dll,SetSuspendState 0,1,0", "Going to sleep");
            if (cmd.Contains("screenshot") || cmd.Contains("screen shot"))
                return TakeScreenshot();
            if (cmd.Contains("close window"))
                return CloseWindow();
            if (cmd.Contains("empty recycle") || cmd.Contains("recycle bin"))
                return EmptyRecycleBin();

            // ── Volume control ────────────────────────────────────────────────
            if (cmd.Contains("volume up"))
                return RunCmd("nircmd.exe changesysvolume 5000", "Volume increased");
            if (cmd.Contains("volume down"))
                return RunCmd("nircmd.exe changesysvolume -5000", "Volume decreased");
            if (cmd.Contains("mute"))
                return RunCmd("nircmd.exe mutesysvolume 1", "Muted");
            if (cmd.Contains("unmute"))
                return RunCmd("nircmd.exe mutesysvolume 0", "Unmuted");

            // ── Info commands ─────────────────────────────────────────────────
            if (cmd.Contains("time") || cmd.Contains("what time"))
                return $"The current time is {DateTime.Now:hh:mm tt}.";
            if (cmd.Contains("date") || cmd.Contains("what date") || cmd.Contains("today"))
                return $"Today is {DateTime.Now:dddd, MMMM dd, yyyy}.";
            if (cmd.Contains("day") || cmd.Contains("what day"))
                return $"Today is {DateTime.Now:dddd}.";
            if (cmd.Contains("year"))
                return $"The current year is {DateTime.Now.Year}.";
            if (cmd.Contains("battery") || cmd.Contains("charge"))
                return GetBattery();
            if (cmd.Contains("disk") || cmd.Contains("storage") || cmd.Contains("space"))
                return GetDiskSpace();
            if (cmd.Contains("ip address") || cmd.Contains("my ip"))
                return GetIpAddress();
            if (cmd.Contains("computer name") || cmd.Contains("pc name"))
                return $"Your computer name is {Environment.MachineName}.";
            if (cmd.Contains("username") || cmd.Contains("who am i"))
                return $"Your username is {Environment.UserName}.";
            if (cmd.Contains("os") || cmd.Contains("windows version"))
                return $"You are running {Environment.OSVersion}.";
            if (cmd.Contains("processor") || cmd.Contains("cpu"))
                return $"Processor: {Environment.GetEnvironmentVariable("PROCESSOR_IDENTIFIER")}.";

            // ── Greetings ─────────────────────────────────────────────────────
            if (cmd.Contains("hello") || cmd.Contains("hi") || cmd.Contains("hey"))
                return "Hello! How can I help you today? 😊";
            if (cmd.Contains("how are you"))
                return "I am doing great and ready to assist you! 😄";
            if (cmd.Contains("good morning"))
                return "Good morning! Hope you have a wonderful day! ☀️";
            if (cmd.Contains("good afternoon"))
                return "Good afternoon! How can I assist you? 😊";
            if (cmd.Contains("good evening"))
                return "Good evening! How can I help you? 🌙";
            if (cmd.Contains("good night"))
                return "Good night! Have a great rest! 😴";
            if (cmd.Contains("thank") || cmd.Contains("thanks"))
                return "You are most welcome! Happy to help! 😊";
            if (cmd.Contains("bye") || cmd.Contains("goodbye"))
                return "Goodbye! Have a great day! 👋";

            // ── Help ──────────────────────────────────────────────────────────
            if (cmd.Contains("help") || cmd.Contains("what can you do"))
                return "I can help you with:\n" +
                       "• Open apps: Chrome, VS Code, WhatsApp, Spotify...\n" +
                       "• System: shutdown, restart, lock, screenshot\n" +
                       "• Info: time, date, battery, disk space, IP\n" +
                       "• Files: browse, open, rename, delete\n" +
                       "• Answer any question via AI\n" +
                       "Just ask me anything!";

            // ── Smart open fallback ───────────────────────────────────────────
            if (cmd.Contains("open "))
            {
                string appName = cmd.Replace("open ", "").Trim();
                if (!string.IsNullOrWhiteSpace(appName))
                {
                    if (IsInstalled(appName))
                        return Launch(GetExeName(appName), $"Opening {appName}");
                    else
                        return $"{appName} is not installed. Try saying 'download {appName}' to find it online.";
                }
            }

            return $"I heard: '{cmd}'. Say 'help' to see what I can do!";
        }

        // ── Is app installed ──────────────────────────────────────────────────
        private bool IsInstalled(string appName)
{
    // Always installed Windows built-in apps
    string[] alwaysInstalled = {
        "notepad", "calculator", "calc", "paint", "mspaint",
        "taskmgr", "task manager", "explorer", "file manager",
        "wordpad", "regedit", "cmd", "powershell", "mspaint",
        "snipping", "magnifier", "narrator", "osk"
    };

    if (alwaysInstalled.Any(a => appName.Contains(a)))
        return true;

    // Map friendly names to exe names
    var appMap = new Dictionary<string, string[]>
    {
        { "vs code",   new[] { "code", "Code.exe" } },
        { "vscode",    new[] { "code", "Code.exe" } },
        { "code",      new[] { "code", "Code.exe" } },
        { "chrome",    new[] { "chrome", "chrome.exe" } },
        { "firefox",   new[] { "firefox", "firefox.exe" } },
        { "discord",   new[] { "discord", "Discord.exe" } },
        { "zoom",      new[] { "zoom", "Zoom.exe" } },
        { "vlc",       new[] { "vlc", "vlc.exe" } },
        { "git",       new[] { "git", "git.exe" } },
        { "python",    new[] { "python", "python.exe" } },
        { "node",      new[] { "node", "node.exe" } },
        { "postman",   new[] { "postman", "Postman.exe" } },
        { "obs",       new[] { "obs64", "obs.exe" } },
    };

    string[] exeNames = appMap.ContainsKey(appName)
        ? appMap[appName]
        : new[] { appName, appName + ".exe" };

    // Check PATH environment variable
    var pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
    foreach (var dir in pathEnv.Split(';'))
    {
        if (string.IsNullOrWhiteSpace(dir)) continue;
        try
        {
            foreach (var exe in exeNames)
            {
                if (System.IO.File.Exists(Path.Combine(dir, exe)))           return true;
                if (System.IO.File.Exists(Path.Combine(dir, exe + ".exe"))) return true;
            }
        }
        catch { }
    }

    // Search common install paths
    string[] searchPaths = {
        @"C:\Program Files",
        @"C:\Program Files (x86)",
        Path.Combine("C:\\Users", Environment.UserName, "AppData", "Local", "Programs"),
        Path.Combine("C:\\Users", Environment.UserName, "AppData", "Local"),
        Path.Combine("C:\\Users", Environment.UserName, "AppData", "Roaming"),
    };

    foreach (var searchPath in searchPaths)
    {
        if (!Directory.Exists(searchPath)) continue;
        try
        {
            foreach (var exe in exeNames)
            {
                var files = Directory.GetFiles(searchPath, exe + ".exe",
                    SearchOption.AllDirectories);
                if (files.Length > 0) return true;
            }
        }
        catch { }
    }

    // Check registry
    string[] regKeys = {
        @"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall",
        @"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"
    };

    foreach (var regKey in regKeys)
    {
        try
        {
            using var key = Microsoft.Win32.Registry.LocalMachine.OpenSubKey(regKey);
            if (key == null) continue;
            foreach (var name in key.GetSubKeyNames())
            {
                using var sub       = key.OpenSubKey(name);
                var displayName     = sub?.GetValue("DisplayName")?.ToString()?.ToLower() ?? "";
                var installLocation = sub?.GetValue("InstallLocation")?.ToString()?.ToLower() ?? "";
                if (displayName.Contains(appName) || installLocation.Contains(appName))
                    return true;
            }
        }
        catch { }
    }

    // Try launching directly as last resort
    try
    {
        var p = Process.Start(new ProcessStartInfo
        {
            FileName        = exeNames[0],
            UseShellExecute = false,
            CreateNoWindow  = true,
            WindowStyle     = ProcessWindowStyle.Hidden
        });
        Thread.Sleep(500);
        if (p != null)
        {
            bool running = !p.HasExited;
            if (running) p.Kill();
            return true;
        }
    }
    catch { }

    return false;
}

        // ── Get exe name from friendly name ───────────────────────────────────
        private string GetExeName(string appName) => appName.ToLower() switch
        {
            "vs code"    => "code",
            "vscode"     => "code",
            "code"       => "code",
            "chrome"     => "chrome",
            "edge"       => "msedge",
            "firefox"    => "firefox",
            "notepad"    => "notepad",
            "calculator" => "calc",
            "paint"      => "mspaint",
            "discord"    => "discord",
            "zoom"       => "zoom",
            "word"       => "winword",
            "excel"      => "excel",
            "powerpoint" => "powerpnt",
            "vlc"        => "vlc",
            "python"     => "python",
            "git"        => "git",
            "node"       => "node",
            _            => appName
        };

        // ── Get download URL ──────────────────────────────────────────────────
        private string GetDownloadUrl(string appName) => appName.ToLower() switch
        {
            "chrome"     => "https://www.google.com/chrome",
            "firefox"    => "https://www.mozilla.org/firefox",
            "vs code"    => "https://code.visualstudio.com",
            "vscode"     => "https://code.visualstudio.com",
            "code"       => "https://code.visualstudio.com",
            "zoom"       => "https://zoom.us/download",
            "discord"    => "https://discord.com/download",
            "spotify"    => "https://www.spotify.com/download",
            "telegram"   => "https://telegram.org",
            "vlc"        => "https://www.videolan.org/vlc",
            "git"        => "https://git-scm.com/downloads",
            "python"     => "https://www.python.org/downloads",
            "node"       => "https://nodejs.org",
            "postman"    => "https://www.postman.com/downloads",
            "obs"        => "https://obsproject.com",
            _            => $"https://www.google.com/search?q=download+{appName}"
        };

        // ── Launch app ────────────────────────────────────────────────────────
        private string Launch(string app, string msg)
        {
            try
            {
                Process.Start(new ProcessStartInfo
                {
                    FileName        = app,
                    UseShellExecute = true
                });
                return msg;
            }
            catch
            {
                return $"Could not open {app}. Make sure it is installed.";
            }
        }

        // ── Launch URI or URL ─────────────────────────────────────────────────
        private string LaunchUri(string uri, string msg)
        {
            try
            {
                Process.Start(new ProcessStartInfo
                {
                    FileName        = uri,
                    UseShellExecute = true
                });
                return msg;
            }
            catch
            {
                return $"Could not open {uri}.";
            }
        }

        // ── Run shell command ─────────────────────────────────────────────────
        private string RunCmd(string command, string msg)
        {
            try
            {
                Process.Start(new ProcessStartInfo
                {
                    FileName        = "cmd.exe",
                    Arguments       = $"/c {command}",
                    UseShellExecute = false,
                    CreateNoWindow  = true
                });
                return msg;
            }
            catch
            {
                return "Could not execute that command.";
            }
        }

        // ── Take screenshot ───────────────────────────────────────────────────
        private string TakeScreenshot()
        {
            try
            {
                string path = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.Desktop),
                    $"Screenshot_{DateTime.Now:yyyyMMdd_HHmmss}.png");

                int w = 1920, h = 1080;
                using var bmp = new System.Drawing.Bitmap(w, h);
                using var g   = System.Drawing.Graphics.FromImage(bmp);
                g.CopyFromScreen(0, 0, 0, 0, new System.Drawing.Size(w, h));
                bmp.Save(path);
                return $"Screenshot saved to your Desktop!";
            }
            catch (Exception ex)
            {
                return $"Screenshot failed: {ex.Message}";
            }
        }

        // ── Close active window ───────────────────────────────────────────────
        private string CloseWindow()
        {
            try
            {
                IntPtr hwnd = GetForegroundWindow();
                PostMessage(hwnd, 0x0010, IntPtr.Zero, IntPtr.Zero);
                return "Closing the active window.";
            }
            catch
            {
                return "Could not close the window.";
            }
        }

        // ── Empty recycle bin ─────────────────────────────────────────────────
        private string EmptyRecycleBin()
        {
            try
            {
                SHEmptyRecycleBin(IntPtr.Zero, null, 0x00000001 | 0x00000002);
                return "Recycle Bin has been emptied!";
            }
            catch
            {
                return "Could not empty Recycle Bin.";
            }
        }

        // ── Get battery status ────────────────────────────────────────────────
        private string GetBattery()
        {
            try
            {
                var s       = System.Windows.Forms.SystemInformation.PowerStatus;
                int percent = (int)(s.BatteryLifePercent * 100);
                string ch   = s.PowerLineStatus == System.Windows.Forms.PowerLineStatus.Online
                              ? "charging" : "not charging";
                return $"Battery is at {percent}% and is {ch}.";
            }
            catch
            {
                return "Could not get battery status.";
            }
        }

        // ── Get disk space ────────────────────────────────────────────────────
        private string GetDiskSpace()
        {
            try
            {
                var d        = new DriveInfo("C");
                long freeGb  = d.AvailableFreeSpace / (1024 * 1024 * 1024);
                long totalGb = d.TotalSize           / (1024 * 1024 * 1024);
                return $"Drive C has {freeGb} GB free out of {totalGb} GB total.";
            }
            catch
            {
                return "Could not get disk space.";
            }
        }

        // ── Get IP address ────────────────────────────────────────────────────
        private string GetIpAddress()
        {
            try
            {
                var host = System.Net.Dns.GetHostEntry(System.Net.Dns.GetHostName());
                foreach (var ip in host.AddressList)
                    if (ip.AddressFamily == System.Net.Sockets.AddressFamily.InterNetwork)
                        return $"Your IP address is {ip}.";
                return "Could not find IP address.";
            }
            catch
            {
                return "Could not get IP address.";
            }
        }

        // ── Win32 imports ─────────────────────────────────────────────────────
        [System.Runtime.InteropServices.DllImport("user32.dll")]
        private static extern IntPtr GetForegroundWindow();

        [System.Runtime.InteropServices.DllImport("user32.dll")]
        private static extern bool PostMessage(
            IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);

        [System.Runtime.InteropServices.DllImport("Shell32.dll",
            CharSet = System.Runtime.InteropServices.CharSet.Unicode)]
        private static extern uint SHEmptyRecycleBin(
            IntPtr hwnd, string? pszRootPath, uint dwFlags);
    }

    // ── Request model ─────────────────────────────────────────────────────────
    public class CommandRequest
    {
        public string Text { get; set; } = "";
    }
}