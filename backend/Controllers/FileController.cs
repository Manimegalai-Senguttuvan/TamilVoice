using Microsoft.AspNetCore.Mvc;

namespace backend.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class FileController : ControllerBase
    {
        [HttpGet("list")]
        public IActionResult ListFiles([FromQuery] string path = "")
        {
            try
            {
                if (string.IsNullOrEmpty(path))
                    path = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);

                if (!Directory.Exists(path))
                    return BadRequest(new { error = "Path not found" });

                var dirs = Directory.GetDirectories(path)
                    .Select(d => new {
                        name     = Path.GetFileName(d),
                        path     = d,
                        type     = "folder",
                        modified = Directory.GetLastWriteTime(d).ToString("dd MMM yyyy")
                    });

                var files = Directory.GetFiles(path)
                    .Select(f => new {
                        name     = Path.GetFileName(f),
                        path     = f,
                        type     = "file",
                        ext      = Path.GetExtension(f).ToLower(),
                        size     = GetSize(new FileInfo(f).Length),
                       modified = System.IO.File.GetLastWriteTime(f).ToString("dd MMM yyyy")
                    });

                return Ok(new {
                    currentPath = path,
                    parent      = Directory.GetParent(path)?.FullName ?? "",
                    folders     = dirs,
                    files       = files
                });
            }
            catch (UnauthorizedAccessException)
            {
                return Ok(new { error = "Access denied to this folder." });
            }
            catch (Exception ex)
            {
                return BadRequest(new { error = ex.Message });
            }
        }

        [HttpPost("open")]
        public IActionResult OpenFile([FromBody] FileRequest request)
        {
            try
            {
                System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo
                {
                    FileName        = request.Path,
                    UseShellExecute = true
                });
                return Ok(new { success = true, message = $"Opened {Path.GetFileName(request.Path)}" });
            }
            catch (Exception ex)
            {
                return BadRequest(new { error = ex.Message });
            }
        }

        [HttpDelete("delete")]
        public IActionResult DeleteFile([FromBody] FileRequest request)
        {
            try
            {
                if (System.IO.File.Exists(request.Path))
                {
                    System.IO.File.Delete(request.Path);
                    return Ok(new { success = true, message = "File deleted." });
                }
                else if (Directory.Exists(request.Path))
                {
                    Directory.Delete(request.Path, true);
                    return Ok(new { success = true, message = "Folder deleted." });
                }
                return BadRequest(new { error = "File not found." });
            }
            catch (Exception ex)
            {
                return BadRequest(new { error = ex.Message });
            }
        }

        [HttpPost("rename")]
        public IActionResult RenameFile([FromBody] RenameRequest request)
        {
            try
            {
                string dir     = Path.GetDirectoryName(request.Path)!;
                string newPath = Path.Combine(dir, request.NewName);

                if (System.IO.File.Exists(request.Path))
                    System.IO.File.Move(request.Path, newPath);
                else if (Directory.Exists(request.Path))
                    Directory.Move(request.Path, newPath);

                return Ok(new { success = true, message = $"Renamed to {request.NewName}" });
            }
            catch (Exception ex)
            {
                return BadRequest(new { error = ex.Message });
            }
        }
[HttpGet("download")]
public IActionResult DownloadFile([FromQuery] string path)
{
    try
    {
        if (!System.IO.File.Exists(path))
            return NotFound(new { error = $"File not found: {path}" });

        var bytes       = System.IO.File.ReadAllBytes(path);
        var fileName    = System.IO.Path.GetFileName(path);
        var contentType = GetContentType(path);

        Response.Headers["Access-Control-Allow-Origin"]  = "*";
        Response.Headers["Access-Control-Allow-Headers"] = "*";

        return File(bytes, contentType, fileName);
    }
    catch (Exception ex)
    {
        return BadRequest(new { error = ex.Message });
    }
}

private string GetContentType(string path)
{
    var ext = System.IO.Path.GetExtension(path).ToLower();
    return ext switch
    {
        ".pdf"  => "application/pdf",
        ".jpg"  => "image/jpeg",
        ".jpeg" => "image/jpeg",
        ".png"  => "image/png",
        ".gif"  => "image/gif",
        ".mp4"  => "video/mp4",
        ".mp3"  => "audio/mpeg",
        ".doc"  => "application/msword",
        ".docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ".xls"  => "application/vnd.ms-excel",
        ".xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ".txt"  => "text/plain",
        ".zip"  => "application/zip",
        _       => "application/octet-stream"
    };
}

        [HttpPost("create-folder")]
        public IActionResult CreateFolder([FromBody] FileRequest request)
        {
            try
            {
                Directory.CreateDirectory(request.Path);
                return Ok(new { success = true, message = "Folder created." });
            }
            catch (Exception ex)
            {
                return BadRequest(new { error = ex.Message });
            }
        }

        
[HttpGet("userpath")]
public IActionResult GetUserPath()
{
    try
    {
        string userProfile = Environment.GetFolderPath(
            Environment.SpecialFolder.UserProfile);
        string desktop   = Environment.GetFolderPath(
            Environment.SpecialFolder.Desktop);
        string documents = Environment.GetFolderPath(
            Environment.SpecialFolder.MyDocuments);
        string downloads = Path.Combine(userProfile, "Downloads");
        string pictures  = Environment.GetFolderPath(
            Environment.SpecialFolder.MyPictures);
        string music     = Environment.GetFolderPath(
            Environment.SpecialFolder.MyMusic);
        string videos    = Environment.GetFolderPath(
            Environment.SpecialFolder.MyVideos);

        return Ok(new {
            userProfile,
            desktop,
            documents,
            downloads,
            pictures,
            music,
            videos,
            username = Environment.UserName
        });
    }
    catch (Exception ex)
    {
        return BadRequest(new { error = ex.Message });
    }
}
        [HttpGet("drives")]
        public IActionResult GetDrives()
        {
            var drives = DriveInfo.GetDrives()
                .Where(d => d.IsReady)
                .Select(d => new {
                    name  = d.Name,
                    label = d.VolumeLabel,
                    type  = d.DriveType.ToString(),
                    free  = GetSize(d.AvailableFreeSpace),
                    total = GetSize(d.TotalSize)
                });
            return Ok(drives);
        }

 
[HttpGet("search")]
public IActionResult SearchFile([FromQuery] string name)
{
    try
    {
        string userProfile = Environment.GetFolderPath(
            Environment.SpecialFolder.UserProfile);
        string userName = Environment.UserName;

        // ALL locations to search — priority order
        var searchPaths = new List<string>();

        // User folders first (most likely)
        searchPaths.AddRange(new[] {
            Path.Combine(userProfile, "Downloads"),
            Path.Combine(userProfile, "Documents"),
            Path.Combine(userProfile, "Desktop"),
            Path.Combine(userProfile, "Pictures"),
            Path.Combine(userProfile, "Videos"),
            Path.Combine(userProfile, "Music"),
            userProfile,
        });

        // OneDrive paths
        searchPaths.AddRange(new[] {
            Path.Combine(userProfile, "OneDrive"),
            Path.Combine(userProfile, "OneDrive", "Documents"),
            Path.Combine(userProfile, "OneDrive", "Desktop"),
            Path.Combine(userProfile, "OneDrive", "Pictures"),
        });

        // ALL drives on the system
        foreach (var drive in DriveInfo.GetDrives())
        {
            if (!drive.IsReady) continue;
            searchPaths.Add(drive.RootDirectory.FullName);
        }

        var found = new List<object>();
        string cleanName = name.Trim();

        foreach (var searchPath in searchPaths)
        {
            if (!Directory.Exists(searchPath)) continue;
            if (found.Count > 0) break;

            try
            {
                SearchOption option = searchPath == "C:\\" ||
                                      searchPath == "D:\\" ||
                                      searchPath == "E:\\"
                    ? SearchOption.TopDirectoryOnly
                    : SearchOption.AllDirectories;

                // 1. Exact match
                var exact = Directory.GetFiles(searchPath, cleanName, option);
                AddResults(exact, found);
                if (found.Count > 0) break;

                // 2. Wildcard match
                var wild = Directory.GetFiles(searchPath, $"*{cleanName}*", option);
                AddResults(wild, found);
                if (found.Count > 0) break;

                // 3. Name without extension
                string nameOnly = Path.GetFileNameWithoutExtension(cleanName);
                if (!string.IsNullOrEmpty(nameOnly) && nameOnly != cleanName)
                {
                    var noExt = Directory.GetFiles(searchPath, $"*{nameOnly}*", option);
                    AddResults(noExt, found);
                }
            }
            catch { }
        }

        // If still not found, do deep search on all drives
        if (found.Count == 0)
        {
            foreach (var drive in DriveInfo.GetDrives())
            {
                if (!drive.IsReady || found.Count > 0) continue;
                try
                {
                    DeepSearch(drive.RootDirectory.FullName, cleanName, found, 0, 5);
                }
                catch { }
            }
        }

        return Ok(new { files = found, count = found.Count });
    }
    catch (Exception ex)
    {
        return BadRequest(new { error = ex.Message });
    }
}

private void DeepSearch(
    string path, string name,
    List<object> found, int depth, int maxDepth)
{
    if (depth > maxDepth || found.Count >= 3) return;

    // Skip system folders
    string[] skip = {
        "Windows", "Program Files", "ProgramData",
        "$Recycle.Bin", "System Volume Information",
        "node_modules", ".git", "AppData\\Local\\Temp"
    };

    foreach (var s in skip)
        if (path.Contains(s, StringComparison.OrdinalIgnoreCase)) return;

    try
    {
        var files = Directory.GetFiles(path, $"*{name}*",
            SearchOption.TopDirectoryOnly);
        AddResults(files, found);

        if (found.Count < 3)
        {
            foreach (var dir in Directory.GetDirectories(path))
            {
                try { DeepSearch(dir, name, found, depth + 1, maxDepth); }
                catch { }
            }
        }
    }
    catch { }
}

private void AddResults(string[] files, List<object> found)
{
    foreach (var f in files.Take(3))
    {
        try
        {
            var info = new FileInfo(f);
            if (!found.Any(x => ((dynamic)x).path == f))
            {
                found.Add(new {
                    name     = info.Name,
                    path     = f,
                    size     = FormatSize(info.Length),
                    modified = info.LastWriteTime.ToString("dd MMM yyyy"),
                    folder   = Path.GetDirectoryName(f)
                });
            }
        }
        catch { }
    }
}

private string FormatSize(long bytes)
{
    if (bytes < 1024)             return $"{bytes} B";
    if (bytes < 1024 * 1024)     return $"{bytes / 1024} KB";
    if (bytes < 1024L*1024*1024) return $"{bytes / (1024*1024)} MB";
    return $"{bytes / (1024L*1024*1024)} GB";
}

private string GetSize(long bytes)
{
    if (bytes < 1024)        return $"{bytes} B";
    if (bytes < 1024 * 1024) return $"{bytes / 1024} KB";
    if (bytes < 1024L * 1024 * 1024) return $"{bytes / (1024 * 1024)} MB";
    return $"{bytes / (1024L * 1024 * 1024)} GB";
}
    }
    

    public class FileRequest   { public string Path    { get; set; } = ""; }
    public class RenameRequest { public string Path    { get; set; } = "";
                                 public string NewName { get; set; } = ""; }

                                 
}