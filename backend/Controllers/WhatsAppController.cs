using Microsoft.AspNetCore.Mvc;
using System.Diagnostics;
using System.Text.Json;

namespace backend.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class WhatsAppController : ControllerBase
    {
        private readonly string _script;
        private readonly string _python;

        public WhatsAppController()
        {
            _script = Path.Combine(
                Directory.GetCurrentDirectory(), "ai_assistant.py");
            _python = FindPython();
        }

        [HttpGet("debug")]
        public IActionResult Debug() => Ok(new {
            python       = _python,
            found        = !string.IsNullOrEmpty(_python),
            script       = _script,
            scriptExists = System.IO.File.Exists(_script),
            dir          = Directory.GetCurrentDirectory()
        });

        // ── THIS WAS MISSING — now added ──────────────────────────────────
        [HttpGet("user-paths")]
        public async Task<IActionResult> UserPaths()
            => Ok(await Run(new { action = "get_user_paths" }));

        [HttpGet("drives")]
        public async Task<IActionResult> Drives()
            => Ok(await Run(new { action = "get_drives" }));

        [HttpGet("list-folder")]
        public async Task<IActionResult> ListFolder([FromQuery] string path)
            => Ok(await Run(new { action = "list_folder", path }));

        [HttpGet("search-file")]
        public async Task<IActionResult> SearchFile([FromQuery] string name)
            => Ok(await Run(new { action = "search_file", filename = name }));

        [HttpPost("send")]
        public async Task<IActionResult> Send([FromBody] WaMsg req)
            => Ok(await Run(new {
                action  = "send_whatsapp",
                contact = req.Contact ?? "",
                phone   = req.Phone   ?? "",
                message = req.Message ?? ""
            }));

        [HttpPost("call")]
        public async Task<IActionResult> Call([FromBody] WaCall req)
            => Ok(await Run(new {
                action  = "call_whatsapp",
                contact = req.Contact ?? "",
                phone   = req.Phone   ?? "",
                video   = req.Video
            }));

        [HttpPost("send-file")]
        public async Task<IActionResult> SendFile([FromBody] WaFile req)
            => Ok(await Run(new {
                action   = "send_whatsapp_file",
                contact  = req.Contact  ?? "",
                phone    = req.Phone    ?? "",
                filePath = req.FilePath ?? ""
            }));

        [HttpPost("open")]
        public async Task<IActionResult> Open()
            => Ok(await Run(new { action = "open_whatsapp" }));

        [HttpPost("open-file")]
        public async Task<IActionResult> OpenFile([FromBody] PathReq req)
            => Ok(await Run(new { action = "open_file", path = req.Path ?? "" }));

        [HttpDelete("delete")]
        public async Task<IActionResult> Delete([FromBody] PathReq req)
            => Ok(await Run(new { action = "delete_item", path = req.Path ?? "" }));

        [HttpPost("rename")]
        public async Task<IActionResult> Rename([FromBody] RenameReq req)
            => Ok(await Run(new {
                action  = "rename_item",
                path    = req.Path    ?? "",
                newName = req.NewName ?? ""
            }));

        // ── Download file for Gmail attachment ────────────────────────────
        [HttpGet("download")]
        public IActionResult Download([FromQuery] string path)
        {
            try
            {
                if (!System.IO.File.Exists(path))
                    return NotFound(new { error = $"File not found: {path}" });
                var    bytes    = System.IO.File.ReadAllBytes(path);
                var    fileName = Path.GetFileName(path);
                string mime     = GetMime(path);
                Response.Headers["Access-Control-Allow-Origin"] = "*";
                return File(bytes, mime, fileName);
            }
            catch (Exception ex)
            {
                return BadRequest(new { error = ex.Message });
            }
        }

        private string GetMime(string path) =>
            Path.GetExtension(path).ToLower() switch {
                ".pdf"  => "application/pdf",
                ".doc"  => "application/msword",
                ".docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                ".jpg"  => "image/jpeg",
                ".jpeg" => "image/jpeg",
                ".png"  => "image/png",
                ".gif"  => "image/gif",
                ".mp4"  => "video/mp4",
                ".mp3"  => "audio/mpeg",
                ".txt"  => "text/plain",
                ".zip"  => "application/zip",
                ".xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                ".csv"  => "text/csv",
                _       => "application/octet-stream"
            };

        private async Task<object> Run(object data)
        {
            if (string.IsNullOrEmpty(_python))
                return new { success=false, message="Python not found. Install from python.org" };
            if (!System.IO.File.Exists(_script))
                return new { success=false, message=$"Script not found: {_script}" };

            string tmp = Path.Combine(Path.GetTempPath(), $"ai_{Guid.NewGuid()}.json");
            try
            {
                await System.IO.File.WriteAllTextAsync(tmp, JsonSerializer.Serialize(data));
                var psi = new ProcessStartInfo {
                    FileName               = _python,
                    Arguments              = $"\"{_script}\" \"{tmp}\"",
                    UseShellExecute        = false,
                    RedirectStandardOutput = true,
                    RedirectStandardError  = true,
                    CreateNoWindow         = true,
                    WorkingDirectory       = Directory.GetCurrentDirectory()
                };
                using var proc = new Process { StartInfo = psi };
                proc.Start();
                var outTask = proc.StandardOutput.ReadToEndAsync();
                var errTask = proc.StandardError.ReadToEndAsync();
                await proc.WaitForExitAsync();
                string output = (await outTask).Trim();
                string error  = (await errTask).Trim();
                try { System.IO.File.Delete(tmp); } catch { }
                if (!string.IsNullOrEmpty(output))
                {
                    try { return JsonSerializer.Deserialize<object>(output)!; }
                    catch { return new { success=true, message=output }; }
                }
                return new {
                    success = false,
                    message = string.IsNullOrEmpty(error)
                        ? "No response"
                        : $"Python error: {error}\n\nRun: pip install pyautogui pyperclip pywin32 pillow"
                };
            }
            catch (Exception ex)
            {
                try { System.IO.File.Delete(tmp); } catch { }
                return new { success=false, message=ex.Message };
            }
        }

        private string FindPython()
        {
            string[] list = {
                "python","python3",
                @"C:\Python312\python.exe",@"C:\Python311\python.exe",
                @"C:\Python310\python.exe",@"C:\Python39\python.exe",
                Path.Combine(Environment.GetFolderPath(
                    Environment.SpecialFolder.LocalApplicationData),
                    @"Programs\Python\Python312\python.exe"),
                Path.Combine(Environment.GetFolderPath(
                    Environment.SpecialFolder.LocalApplicationData),
                    @"Programs\Python\Python311\python.exe"),
            };
            foreach (var p in list)
            {
                try {
                    var psi = new ProcessStartInfo {
                        FileName=p, Arguments="--version",
                        UseShellExecute=false,
                        RedirectStandardOutput=true, RedirectStandardError=true,
                        CreateNoWindow=true
                    };
                    using var proc = Process.Start(psi);
                    proc?.WaitForExit(3000);
                    if (proc?.ExitCode==0) return p;
                } catch { }
            }
            return "";
        }
    }

    public class WaMsg    { public string? Contact{get;set;} public string? Phone{get;set;} public string? Message{get;set;} }
    public class WaFile   { public string? Contact{get;set;} public string? Phone{get;set;} public string? FilePath{get;set;} }
    public class WaCall   { public string? Contact{get;set;} public string? Phone{get;set;} public bool Video{get;set;} }
    public class PathReq  { public string? Path{get;set;} }
    public class RenameReq{ public string? Path{get;set;} public string? NewName{get;set;} }
}