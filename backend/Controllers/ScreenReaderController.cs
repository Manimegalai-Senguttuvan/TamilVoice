using Microsoft.AspNetCore.Mvc;
using System.Diagnostics;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text;

namespace backend.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class ScreenReaderController : ControllerBase
    {
        // ── Read active window title ──────────────────────────────────────────
        [HttpGet("active-window")]
        public IActionResult GetActiveWindow()
        {
            try
            {
                IntPtr hwnd  = GetForegroundWindow();
                var sb       = new StringBuilder(256);
                GetWindowText(hwnd, sb, sb.Capacity);
                string title = sb.ToString();

                // Get process name
                GetWindowThreadProcessId(hwnd, out uint pid);
                var proc     = Process.GetProcessById((int)pid);
                string app   = proc.ProcessName;

                return Ok(new { title, app, success = true });
            }
            catch (Exception ex)
            {
                return Ok(new { title = "", app = "", success = false, error = ex.Message });
            }
        }

        // ── Read all visible window text ──────────────────────────────────────
        [HttpGet("read-screen")]
        public IActionResult ReadScreen()
        {
            try
            {
                IntPtr hwnd  = GetForegroundWindow();
                var sb       = new StringBuilder(256);
                GetWindowText(hwnd, sb, sb.Capacity);
                string title = sb.ToString();

                // Get all child window texts
                var texts    = new List<string>();
                texts.Add(title);

                EnumChildWindows(hwnd, (childHwnd, _) =>
                {
                    var childSb = new StringBuilder(512);
                    GetWindowText(childHwnd, childSb, childSb.Capacity);
                    string text = childSb.ToString().Trim();
                    if (!string.IsNullOrWhiteSpace(text) && text != title)
                        texts.Add(text);
                    return true;
                }, IntPtr.Zero);

                string combined = string.Join(". ", texts.Distinct().Take(20));
                return Ok(new { text = combined, success = true });
            }
            catch (Exception ex)
            {
                return Ok(new { text = "", success = false, error = ex.Message });
            }
        }

        // ── Take screenshot and return as base64 ──────────────────────────────
        [HttpGet("screenshot-base64")]
        public IActionResult ScreenshotBase64()
        {
            try
            {
                int w = 1920, h = 1080;
                using var bmp    = new Bitmap(w, h);
                using var g      = Graphics.FromImage(bmp);
                g.CopyFromScreen(0, 0, 0, 0, new Size(w, h));

                using var ms = new MemoryStream();
                bmp.Save(ms, System.Drawing.Imaging.ImageFormat.Jpeg);
                string base64 = Convert.ToBase64String(ms.ToArray());

                return Ok(new { image = base64, success = true });
            }
            catch (Exception ex)
            {
                return Ok(new { image = "", success = false, error = ex.Message });
            }
        }

        // ── Read clipboard content ─────────────────────────────────────────────
        [HttpGet("clipboard")]
        public IActionResult ReadClipboard()
        {
            try
            {
                string text = "";
                // Run in STA thread for clipboard access
                var thread = new Thread(() =>
                {
                    text = System.Windows.Forms.Clipboard.GetText();
                });
                thread.SetApartmentState(ApartmentState.STA);
                thread.Start();
                thread.Join();

                return Ok(new { text, success = true });
            }
            catch (Exception ex)
            {
                return Ok(new { text = "", success = false, error = ex.Message });
            }
        }

        // ── Win32 imports ─────────────────────────────────────────────────────
        [DllImport("user32.dll")]
        private static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll", CharSet = CharSet.Auto)]
        private static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

        private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool EnumChildWindows(IntPtr hWndParent, EnumWindowsProc lpEnumFunc, IntPtr lParam);
    }
}