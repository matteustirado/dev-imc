using System;
using System.Drawing;
using System.Drawing.Printing;
using System.IO;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

internal static class Program
{
    private const string AppName = "Vortice Impressão Direta";
    private const string StartupName = "VorticeDirectPrint";
    private const string StartupKey = @"Software\Microsoft\Windows\CurrentVersion\Run";
    private const string BaseUrl = "https://app.ipanemamensclub.rio/api/printer/direct";
    private const int MaxBytes = 256000;
    private static readonly string AppDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Vortice", "ImpressaoDireta");
    private static readonly string ConfigFile = Path.Combine(AppDir, "conector.dat");
    private static readonly string StatusFile = Path.Combine(AppDir, "estado.txt");
    private static readonly string Installed = Path.Combine(AppDir, "VorticeImpressaoDireta.exe");
    private static readonly JavaScriptSerializer Json = new JavaScriptSerializer();
    private static string lastStatus;

    [DllImport("winspool.drv", EntryPoint = "OpenPrinterW", ExactSpelling = true, CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool OpenPrinter(string name, out IntPtr handle, IntPtr defaults);

    [DllImport("winspool.drv", EntryPoint = "GetPrinterW", ExactSpelling = true, SetLastError = true)]
    private static extern bool GetPrinter(IntPtr handle, uint level, IntPtr buffer, uint length, out uint needed);

    [DllImport("winspool.drv", ExactSpelling = true, SetLastError = true)]
    private static extern bool ClosePrinter(IntPtr handle);

    private static bool IsPrinterReady(string printer)
    {
        IntPtr handle;
        if (!new PrinterSettings { PrinterName = printer }.IsValid || !OpenPrinter(printer, out handle, IntPtr.Zero)) return false;
        try
        {
            uint bytes;
            GetPrinter(handle, 6, IntPtr.Zero, 0, out bytes);
            if (bytes < 4 || bytes > 1024) return false;
            var buffer = Marshal.AllocHGlobal((int)bytes);
            try
            {
                const int blocked = 0x1 | 0x2 | 0x8 | 0x10 | 0x40 | 0x80 | 0x1000 | 0x100000 | 0x400000;
                return GetPrinter(handle, 6, buffer, bytes, out bytes) && (Marshal.ReadInt32(buffer) & blocked) == 0;
            }
            finally { Marshal.FreeHGlobal(buffer); }
        }
        finally { ClosePrinter(handle); }
    }

    private sealed class Config
    {
        public string token { get; set; }
        public string printer { get; set; }
        public int paperWidth { get; set; }
    }

    [STAThread]
    private static void Main(string[] args)
    {
        if (args.Length == 1 && args[0] == "--worker")
        {
            RunWorker();
            return;
        }
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(CreateSetup());
    }

    private static Form CreateSetup()
    {
        var form = new Form { Text = AppName, ClientSize = new Size(520, 322), StartPosition = FormStartPosition.CenterScreen, MinimizeBox = false, MaximizeBox = false, FormBorderStyle = FormBorderStyle.FixedDialog };
        var panel = new TableLayoutPanel { Dock = DockStyle.Fill, Padding = new Padding(20), ColumnCount = 1, RowCount = 8 };
        var printers = new ComboBox { DropDownStyle = ComboBoxStyle.DropDownList, Dock = DockStyle.Top };
        foreach (string printer in PrinterSettings.InstalledPrinters)
            if (!printer.Equals("Microsoft Print to PDF", StringComparison.OrdinalIgnoreCase) && !printer.Equals("Microsoft XPS Document Writer", StringComparison.OrdinalIgnoreCase))
                printers.Items.Add(printer);
        var code = new TextBox { Dock = DockStyle.Top, MaxLength = 64, UseSystemPasswordChar = true };
        var netStatus = new Label { AutoSize = true, MaximumSize = new Size(470, 0) };
        netStatus.Text = File.Exists(ConfigFile) ? "Conector já vinculado neste usuário do Windows." : "Gere o código em Impressora Térmica & Reimpressão no Vórtice.";
        var install = new Button { Text = "Vincular e iniciar com o Windows", AutoSize = true };
        var disable = new Button { Text = "Desativar neste PC", AutoSize = true, Enabled = File.Exists(ConfigFile) };
        var buttons = new FlowLayoutPanel { AutoSize = true, Dock = DockStyle.Top };
        buttons.Controls.Add(install);
        buttons.Controls.Add(disable);
        panel.Controls.Add(new Label { Text = "Impressora deste caixa", AutoSize = true });
        panel.Controls.Add(printers);
        panel.Controls.Add(new Label { Text = "Código de vinculação do Vórtice", AutoSize = true });
        panel.Controls.Add(code);
        panel.Controls.Add(buttons);
        panel.Controls.Add(netStatus);
        form.Controls.Add(panel);
        foreach (var item in printers.Items)
            if (item.ToString().IndexOf("Elgin", StringComparison.OrdinalIgnoreCase) >= 0) { printers.SelectedItem = item; break; }
        form.AcceptButton = install;
        install.Click += async (sender, ev) =>
        {
            var selected = printers.SelectedItem as string;
            var pairing = code.Text.Trim().ToLowerInvariant();
            if (selected == null || !IsToken(pairing))
            {
                netStatus.Text = "Escolha uma impressora instalada e cole o código de vinculação completo.";
                return;
            }
            install.Enabled = false;
            try
            {
                await System.Threading.Tasks.Task.Run(() => Install(pairing, selected));
                code.Clear();
                disable.Enabled = true;
                netStatus.Text = "Vinculado. Aguarde o painel do Vórtice indicar Conectada.";
            }
            catch (WebException) { netStatus.Text = "O Vórtice não aceitou o código ou está indisponível. Confira o painel."; }
            catch (Exception) { netStatus.Text = "Não foi possível vincular e iniciar o conector neste Windows."; }
            finally { install.Enabled = true; }
        };
        disable.Click += (sender, ev) =>
        {
            if (MessageBox.Show("Desativar o conector neste usuário do Windows? Desvincule este caixa no Vórtice para revogar seu acesso.", AppName, MessageBoxButtons.YesNo) != DialogResult.Yes) return;
            using (var key = Registry.CurrentUser.OpenSubKey(StartupKey, true))
                if (key != null) key.DeleteValue(StartupName, false);
            if (File.Exists(ConfigFile)) File.Delete(ConfigFile);
            WriteState("Desativado.");
            disable.Enabled = false;
            netStatus.Text = "Início automático desativado. O conector encerra sozinho.";
        };
        return form;
    }

    private static bool IsToken(string s)
    {
        return s != null && System.Text.RegularExpressions.Regex.IsMatch(s,"\\A[a-f0-9]{64}\\z");
    }

    private static void Install(string pairing, string printer)
    {
        if (!new PrinterSettings { PrinterName = printer }.IsValid) throw new InvalidOperationException();
        Directory.CreateDirectory(AppDir);
        if (!Path.GetFullPath(Assembly.GetExecutingAssembly().Location).Equals(Installed, StringComparison.OrdinalIgnoreCase))
            File.Copy(Assembly.GetExecutingAssembly().Location, Installed, true);
        using (var response = Post("/enroll", null, new { pairingCode = pairing }))
        using (var reader = new StreamReader(response.GetResponseStream(), Encoding.UTF8))
        {
            var remote = Json.Deserialize<Config>(reader.ReadToEnd());
            if (!IsToken(remote.token) || (remote.paperWidth != 58 && remote.paperWidth != 80)) throw new InvalidDataException();
            remote.printer = printer;
            var encoded = Encoding.UTF8.GetBytes(Json.Serialize(remote));
            File.WriteAllBytes(ConfigFile, ProtectedData.Protect(encoded, null, DataProtectionScope.CurrentUser));
        }
        using (var key = Registry.CurrentUser.CreateSubKey(StartupKey))
            key.SetValue(StartupName, "\"" + Installed + "\" --worker", RegistryValueKind.String);
        System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(Installed, "--worker") { UseShellExecute = false, CreateNoWindow = true });
    }

    private static Config ReadConfig()
    {
        return Json.Deserialize<Config>(Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(ConfigFile), null, DataProtectionScope.CurrentUser)));
    }

    private static void WriteState(string value)
    {
        if (lastStatus == value) return;
        try { File.WriteAllText(StatusFile, value); lastStatus = value; } catch (IOException) { } catch (UnauthorizedAccessException) { }
    }

    private static HttpWebResponse Post(string path, string token, object data)
    {
        var req = (HttpWebRequest)WebRequest.Create(BaseUrl + path);
        req.Method = "POST";
        req.ContentType = "application/json";
        req.AllowAutoRedirect = false;
        req.Timeout = 6000;
        req.ReadWriteTimeout = 6000;
        if (token != null) req.Headers[HttpRequestHeader.Authorization] = "Bearer " + token;
        var bytes = Encoding.UTF8.GetBytes(Json.Serialize(data));
        req.ContentLength = bytes.Length;
        using (var stream = req.GetRequestStream()) stream.Write(bytes, 0, bytes.Length);
        return (HttpWebResponse)req.GetResponse();
    }

    private static void RunWorker()
    {
        using (var instance = new Mutex(false, @"Local\VorticeDirectPrintClient"))
        {
            if (!instance.WaitOne(0)) return;
            try
            {
                int backoff = 1;
                while (File.Exists(ConfigFile))
                {
                    try
                    {
                        var config = ReadConfig();
                        if (!IsToken(config.token)) return;
                        Poll(config);
                        backoff = 1;
                    }
                    catch (WebException e)
                    {
                        using (var response = e.Response as HttpWebResponse)
                        {
                            if (response != null && response.StatusCode == HttpStatusCode.Unauthorized)
                            {
                                WriteState("Conector desvinculado. Abra o instalador para vincular novamente.");
                                return;
                            }
                        }
                        WriteState("Sem comunicação com o Vórtice.");
                        backoff = Math.Min(20, backoff * 2);
                    }
                    catch (Exception) { WriteState("Falha no conector: consulte o painel."); backoff = Math.Min(20, backoff * 2); }
                    Thread.Sleep(backoff * 1700);
                }
            }
            finally { instance.ReleaseMutex(); }
        }
    }

    private static void Poll(Config config)
    {
        var ready = IsPrinterReady(config.printer);
        byte[] b;
        string jobId;
        using (var response = Post("/next",config.token,new { ready = ready }))
        {
            WriteState(ready ? "Conectado." : "Impressora indisponível.");
            if (response.StatusCode == HttpStatusCode.NoContent) return;
            jobId = response.Headers["X-Print-Job"];
            Guid parsed;
            if (!Guid.TryParseExact(jobId, "D", out parsed)) return;
            if (response.ContentType != "image/png" || response.ContentLength < 33 || response.ContentLength > MaxBytes) return;
            b = new byte[response.ContentLength];
            using (var source = response.GetResponseStream())
                for (int offset = 0; offset < b.Length;)
                {
                    int read = source.Read(b, offset, b.Length - offset);
                    if (read <= 0) return;
                    offset += read;
                }
        }
        var result = "REJECTED";
        try
        {
            var expectedWidth = config.paperWidth == 58 ? 432 : 544;
            if (b[0] != 137 || b[1] != 80 || b[2] != 78 || b[3] != 71) throw new InvalidDataException();
            var w = ReadInt(b, 16);
            var h = ReadInt(b, 20);
            if (w != expectedWidth || h < 16 || h > 3200) throw new InvalidDataException();
            using (var input = new MemoryStream(b, false))
            using (var image = Image.FromStream(input, false, true))
            using (var doc = new PrintDocument())
            {
                doc.PrinterSettings.PrinterName = config.printer;
                if (!doc.PrinterSettings.IsValid) throw new InvalidOperationException();
                doc.PrinterSettings.Copies = 1;
                doc.DocumentName = "Vortice " + jobId.Substring(0, 8);
                doc.PrintController = new StandardPrintController();
                doc.DefaultPageSettings.Landscape = false;
                doc.DefaultPageSettings.Margins = new Margins(0, 0, 0, 0);
                int at = 0;
                doc.PrintPage += (sender, page) =>
                {
                    page.Graphics.PageUnit = GraphicsUnit.Display;
                    page.Graphics.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                    var natural = config.paperWidth == 58 ? 204.72f : 267.72f;
                    var target = Math.Min(natural, page.PageSettings.PrintableArea.Width);
                    var left = Math.Max(0, (page.PageSettings.PrintableArea.Width - target) / 2);
                    if (target < natural * 0.85f || page.PageSettings.PrintableArea.Height < 100) throw new InvalidOperationException();
                    var sourceHeight = Math.Min(h - at, (int)Math.Floor(page.PageSettings.PrintableArea.Height * w / target));
                    if (sourceHeight < 1) throw new InvalidOperationException();
                    page.Graphics.DrawImage(image, new RectangleF(left, 0, target, target * sourceHeight / w),
                        new RectangleF(0, at, w, sourceHeight), GraphicsUnit.Pixel);
                    at += sourceHeight;
                    page.HasMorePages = at < h;
                };
                result = "UNKNOWN";
                doc.Print();
                result = "SPOOLED";
            }
        }
        catch (Exception) {}
        using (Post("/jobs/" + jobId + "/result", config.token, new { result = result })) {}
    }

    private static int ReadInt(byte[] b, int i)
    {
        return (b[i] << 24) | (b[i+1] << 16) | (b[i+2] << 8) | b[i+3];
    }
}
