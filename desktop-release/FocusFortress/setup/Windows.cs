using Microsoft.Win32;
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Drawing;
using System.Linq;
using System.Net;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

static class Platform
{
    public static bool KeyExists(string path)
    {
        using (var key = Registry.CurrentUser.OpenSubKey(path)) return key != null;
    }

    public static void CreateKey(string path)
    {
        if (KeyExists(path)) throw new IOException("已存在注册项：HKCU\\" + path);
        using (Registry.CurrentUser.CreateSubKey(path)) { }
    }

    public static object Read(string path, string name)
    {
        using (var key = Registry.CurrentUser.OpenSubKey(path))
            return key == null ? null : key.GetValue(name, null, RegistryValueOptions.DoNotExpandEnvironmentNames);
    }

    public static void Write(string path, string name, string value)
    {
        using (var key = Registry.CurrentUser.OpenSubKey(path, true))
            key.SetValue(name, value, RegistryValueKind.String);
    }

    public static void DeleteMatching(string path, string name, string value)
    {
        if (!value.Equals(Read(path, name))) return;
        using (var key = Registry.CurrentUser.OpenSubKey(path, true))
            if (key != null) key.DeleteValue(name, false);
    }

    public static void DropEmptyKey(string path)
    {
        using (var key = Registry.CurrentUser.OpenSubKey(path))
            if (key == null || key.SubKeyCount != 0 || key.ValueCount != 0) return;
        Registry.CurrentUser.DeleteSubKey(path, false);
    }

    static string Shortcut(string path, string target)
    {
        dynamic shell = Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell", true));
        dynamic link = null;
        try {
            link = shell.CreateShortcut(path);
            if (target != null) {
                link.TargetPath = target;
                link.WorkingDirectory = Path.GetDirectoryName(target);
                link.IconLocation = Path.Combine(Path.GetDirectoryName(target), "icon.ico") + ",0";
                link.Save();
            }
            return link.TargetPath;
        } finally {
            if (link != null) Marshal.FinalReleaseComObject(link);
            Marshal.FinalReleaseComObject(shell);
        }
    }

    public static void Link(string path, string target)
    {
        if (File.Exists(path)) throw new IOException("已有同名快捷方式：" + path);
        Shortcut(path, target);
    }

    public static bool IsLinkTo(string path, string target)
    {
        try { return target.Equals(Shortcut(path, null), StringComparison.OrdinalIgnoreCase); }
        catch (COMException) { return false; }
    }

    public static bool Running(string root)
    {
        bool running = false;
        foreach (string name in new[] { "FocusFortress", "Bridge", "Panel" })
            foreach (var process in Process.GetProcessesByName(name))
                using (process) {
                    try {
                        if (process.SessionId != Process.GetCurrentProcess().SessionId) continue;
                        string own = Path.Combine(root, name + ".exe");
                        if (own.Equals(process.MainModule.FileName, StringComparison.OrdinalIgnoreCase))
                            running = true;
                        else if (name == "FocusFortress")
                            throw new IOException("另一个位置的 FocusFortress 仍在运行。请先退出该版本，再重试。");
                    } catch (InvalidOperationException) { /* process already stopped */ }
                }
        return running;
    }

    static void RequestQuit(string data)
    {
        string file = Path.Combine(data, "run.json");
        if (!File.Exists(file) || new FileInfo(file).Length > 65536) return;
        var info = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(File.ReadAllText(file));
        object rawPort, rawToken;
        if (info == null || !info.TryGetValue("port", out rawPort) || !(rawPort is int)
            || !info.TryGetValue("admin", out rawToken) || !(rawToken is string)) return;
        int port = (int)rawPort;
        string token = (string)rawToken;
        if (port < 1 || port > 65535 || String.IsNullOrWhiteSpace(token)
            || token.Contains("\n") || token.Contains("\r")) return;
        var request = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + port + "/api");
        request.Proxy = null;
        request.AllowAutoRedirect = false;
        request.Timeout = request.ReadWriteTimeout = 1500;
        request.Method = "POST";
        request.ContentType = "application/json";
        request.Headers[HttpRequestHeader.Authorization] = "Bearer " + token;
        var body = Encoding.UTF8.GetBytes("{\"op\":\"quit\"}");
        request.ContentLength = body.Length;
        using (var stream = request.GetRequestStream()) stream.Write(body, 0, body.Length);
        using (request.GetResponse()) { }
    }

    public static void Stop(string root, string data)
    {
        if (!Running(root)) return;
        try { RequestQuit(data); }
        catch (Exception) { /* A stale descriptor is harmless if the program already exited. */ }
        for (int i = 0; i < 50; i++) {
            if (!Running(root)) return;
            Thread.Sleep(200);
        }
        throw new IOException("FocusFortress 或浏览器通信程序还在运行。请在托盘退出应用，并关闭关联扩展后重试。若托盘图标消失，请注销再登录后卸载。");
    }

    public static void Finish(string uninstaller)
    {
        // Windows locks the executing EXE. After exit, remove only that exact binary,
        // verifying its hash again, then attempt non-recursive removal of its folder.
        const string cleanup = @"
            Wait-Process -Id ([int]$env:FF_CLEAN_PID) -ErrorAction SilentlyContinue
            $exe = $env:FF_CLEAN_FILE
            if ((Get-FileHash -LiteralPath $exe -Algorithm SHA256).Hash -eq $env:FF_CLEAN_SHA) {
                Remove-Item -LiteralPath $exe -ErrorAction Stop
                $dir = [IO.Path]::GetDirectoryName($exe)
                if ([IO.Directory]::GetFileSystemEntries($dir).Length -eq 0) {
                    [IO.Directory]::Delete($dir, $false)
                }
            }";
        var info = new ProcessStartInfo {
            FileName = Path.Combine(Environment.SystemDirectory, @"WindowsPowerShell\v1.0\powershell.exe"),
            Arguments = "-NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -Command \"" + cleanup + "\"",
            WorkingDirectory = Environment.SystemDirectory,
            UseShellExecute = false, CreateNoWindow = true, WindowStyle = ProcessWindowStyle.Hidden
        };
        info.EnvironmentVariables["FF_CLEAN_PID"] = Process.GetCurrentProcess().Id.ToString();
        info.EnvironmentVariables["FF_CLEAN_FILE"] = uninstaller;
        using (var sha = SHA256.Create())
            info.EnvironmentVariables["FF_CLEAN_SHA"] =
                BitConverter.ToString(sha.ComputeHash(File.ReadAllBytes(uninstaller))).Replace("-", "");
        using (Process.Start(info)) { }
    }
}

static class Setup
{
#if !UNINSTALL
    static bool ConfirmInstall(Deployment job, out bool desktop)
    {
        using (var form = new Form {
            Text = "安装 FocusFortress", Font = SystemFonts.MessageBoxFont,
            FormBorderStyle = FormBorderStyle.FixedDialog, StartPosition = FormStartPosition.CenterScreen,
            MaximizeBox = false, MinimizeBox = false, AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink,
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath), BackColor = SystemColors.Window
        }) {
            var content = new TableLayoutPanel { AutoSize = true, ColumnCount = 1, Padding = new Padding(20) };
            var destination = new Label {
                AutoSize = true, MaximumSize = new Size(460, 0), UseMnemonic = false,
                Text = "为当前用户安装到\n" + job.Root
            };
            var options = new CheckBox {
                Text = "创建桌面快捷方式", AutoSize = true, Checked = true, Margin = new Padding(3, 18, 3, 8)
            };
            var details = new Label {
                AutoSize = true, ForeColor = SystemColors.GrayText,
                Text = "同时添加开始菜单快捷方式和浏览器通信配置。\n不会自动启动或更改开机设置。"
            };
            var actions = new FlowLayoutPanel {
                AutoSize = true, WrapContents = false, Anchor = AnchorStyles.Right, Margin = new Padding(0, 18, 0, 0)
            };
            var install = new Button { Text = "安装", AutoSize = true, DialogResult = DialogResult.OK };
            var cancel = new Button { Text = "取消", AutoSize = true, DialogResult = DialogResult.Cancel };
            actions.Controls.Add(install);
            actions.Controls.Add(cancel);
            content.Controls.Add(destination);
            content.Controls.Add(options);
            content.Controls.Add(details);
            content.Controls.Add(actions);
            form.Controls.Add(content);
            form.AcceptButton = install;
            form.CancelButton = cancel;
            bool confirmed = form.ShowDialog() == DialogResult.OK;
            desktop = options.Checked;
            return confirmed;
        }
    }
#endif

    [STAThread]
    static int Main(string[] args)
    {
        Application.EnableVisualStyles();
        const string title = "FocusFortress";
        bool first;
        using (var mutex = new Mutex(true, @"Local\FocusFortress.Setup", out first)) {
            try {
                if (!first) throw new IOException("另一个安装或卸载窗口已打开。");
                var job = new Deployment(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    Environment.GetFolderPath(Environment.SpecialFolder.Programs),
                    Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory));
#if UNINSTALL
                if (!String.Equals(Application.ExecutablePath, job.Uninstaller, StringComparison.OrdinalIgnoreCase))
                    throw new IOException("请在原安装目录运行卸载器：\n" + job.Uninstaller);
                var answer = MessageBox.Show("卸载 FocusFortress 时保留设置和用时记录吗？\n\n"
                    + "是：保留个人数据，以便下次安装时使用。\n否：删除应用数据。\n取消：不卸载。",
                    title, MessageBoxButtons.YesNoCancel, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2);
                if (answer == DialogResult.Cancel) return 0;
                job.Uninstall(answer == DialogResult.Yes);
                MessageBox.Show("已卸载。若浏览器中还装有 FocusFortress，请在扩展管理页移除。\n"
                    + "已修改的文件和其他个人文件会保留。", title);
#else
                bool requested = args.Contains("--update");
                if (requested || job.Installed()) {
                    if (!job.Installed()) throw new IOException("找不到原安装目录，请重新安装。");
                    Version previous;
                    if (!Version.TryParse(Platform.Read(Deployment.UninstallKey, "DisplayVersion") as string, out previous)
                        || previous >= new Version(Release.Version))
                        throw new IOException("已安装相同或更新的版本。");
                    if (!requested && MessageBox.Show("更新到 FocusFortress " + Release.Version
                        + "？\n将退出当前程序并保留名单、设置和记录。", title,
                        MessageBoxButtons.OKCancel, MessageBoxIcon.Question) != DialogResult.OK) return 0;
                    Platform.Stop(job.Root, job.Data);
                    string flags = args.Contains("--start-paused") ? " --start-paused" : "";
                    if (args.Contains("--start-manual")) flags += " --start-manual";
                    string cached = Path.Combine(job.Data, "updates", "FocusFortress-Setup.exe");
                    if (requested && cached.Equals(Application.ExecutablePath, StringComparison.OrdinalIgnoreCase))
                        flags += " --clear-update";
                    try {
                        job.Upgrade();
                    } catch {
                        if (requested && File.Exists(job.App)) Process.Start(job.App, flags);
                        throw;
                    }
                    Process.Start(new ProcessStartInfo(job.App, flags) { WorkingDirectory = job.Root });
                    return 0;
                }
                bool desktop;
                if (!ConfirmInstall(job, out desktop)) return 0;
                if (Platform.Running(job.Root)) throw new IOException("请先退出正在运行的 FocusFortress，再安装。");
                job.Install(desktop);
                MessageBox.Show("安装完成。请从" + (desktop ? "桌面或开始菜单" : "开始菜单") + "打开 FocusFortress。\n\n"
                    + "网页限制需要浏览器扩展。请打开「设置」，点击「添加扩展」按引导完成安装。", title);
#endif
                return 0;
            } catch (Exception error) {
                MessageBox.Show(error.Message, title, MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return 1;
            }
        }
    }
}
