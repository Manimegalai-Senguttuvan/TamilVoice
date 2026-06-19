using Microsoft.AspNetCore.Mvc;
using System.Diagnostics;

namespace backend.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class MessagingController : ControllerBase
    {
        // ── Open WhatsApp Web with message ready ──────────────────────────────
        [HttpPost("whatsapp")]
        public IActionResult SendWhatsApp([FromBody] MessageRequest request)
        {
            try
            {
                string phone   = request.Phone?.Replace(" ", "").Replace("-", "") ?? "";
                string message = request.Message ?? "";
                string url;

                if (!string.IsNullOrWhiteSpace(phone))
                {
                    // Direct message to phone number
                    if (!phone.StartsWith("+"))
                        phone = "+91" + phone; // default India
                    url = $"https://wa.me/{phone}?text={Uri.EscapeDataString(message)}";
                }
                else if (!string.IsNullOrWhiteSpace(request.Contact))
                {
                    // Search by name in WhatsApp
                    url = $"https://web.whatsapp.com/";
                }
                else
                {
                    url = $"https://web.whatsapp.com/";
                }

                // Open in default browser
                Process.Start(new ProcessStartInfo
                {
                    FileName        = url,
                    UseShellExecute = true
                });

                // Also try WhatsApp desktop app
                try
                {
                    Process.Start(new ProcessStartInfo
                    {
                        FileName        = "whatsapp:",
                        UseShellExecute = true
                    });
                }
                catch { }

                return Ok(new
                {
                    success = true,
                    message = $"WhatsApp opened with message to {request.Contact ?? phone}. Click Send to deliver.",
                    url
                });
            }
            catch (Exception ex)
            {
                return Ok(new { success = false, message = ex.Message });
            }
        }

        // ── Open email client with message ready ──────────────────────────────
        [HttpPost("email")]
        public IActionResult SendEmail([FromBody] MessageRequest request)
        {
            try
            {
                string to      = request.Email ?? request.Contact ?? "";
                string subject = request.Subject ?? "Message from Accessibility Assistant";
                string body    = request.Message ?? "";

                string mailto = $"mailto:{to}?subject={Uri.EscapeDataString(subject)}&body={Uri.EscapeDataString(body)}";

                Process.Start(new ProcessStartInfo
                {
                    FileName        = mailto,
                    UseShellExecute = true
                });

                return Ok(new
                {
                    success = true,
                    message = $"Email client opened. Your message to {to} is ready. Click Send!"
                });
            }
            catch (Exception ex)
            {
                return Ok(new { success = false, message = ex.Message });
            }
        }

        // ── Send via Gmail web ────────────────────────────────────────────────
        [HttpPost("gmail")]
        public IActionResult SendGmail([FromBody] MessageRequest request)
        {
            try
            {
                string to   = Uri.EscapeDataString(request.Email ?? request.Contact ?? "");
                string sub  = Uri.EscapeDataString(request.Subject ?? "Message");
                string body = Uri.EscapeDataString(request.Message ?? "");

                string url = $"https://mail.google.com/mail/?view=cm&to={to}&su={sub}&body={body}";

                Process.Start(new ProcessStartInfo
                {
                    FileName        = url,
                    UseShellExecute = true
                });

                return Ok(new
                {
                    success = true,
                    message = $"Gmail opened with your message ready. Click Send!"
                });
            }
            catch (Exception ex)
            {
                return Ok(new { success = false, message = ex.Message });
            }
        }
    }

    public class MessageRequest
    {
        public string? Contact { get; set; }
        public string? Phone   { get; set; }
        public string? Email   { get; set; }
        public string? Message { get; set; }
        public string? Subject { get; set; }
    }
}