using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Web.Script.Serialization;

// Platform is supplied by either Windows.cs or the isolated test harness, never both.
sealed class Deployment
{
    public const string Product = "FocusFortress";
    public const string Run = @"Software\Microsoft\Windows\CurrentVersion\Run";
    public const string UninstallKey = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\FocusFortress";
    public const string NativeName = "com.focusfortress.bridge";
    public const string Origin = "chrome-extension://hbghanafeinaihidmnhfbpiogcihhlal/";
    public readonly string Root, Data, App, Uninstaller, Link, DesktopLink, Host;
    public const string DesktopEntry = "DesktopShortcut";
    public readonly string Startup;
    readonly Dictionary<string, Dictionary<string, string>> entries;
    readonly Dictionary<string, string> files;
    readonly byte[] hostContents;
    readonly HashSet<string> folders = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    static readonly string[] dataFiles = {
        "focus.db", "focus.db-shm", "focus.db-wal", "focus.db-journal",
        "run.json", "run.tmp", "instance.lock", "errors.log", "errors.log.1"
    };

    public Deployment(string local, string menu, string desktop)
    {
        Root = Path.GetFullPath(Path.Combine(local, "Programs", Product));
        Data = Path.GetFullPath(Path.Combine(local, Product));
        Link = Path.Combine(menu, Product + ".lnk");
        if (!String.IsNullOrEmpty(desktop)) DesktopLink = Path.Combine(desktop, Product + ".lnk");
        App = Path.Combine(Root, Product + ".exe");
        Startup = Quote(App) + " --tray";
        Uninstaller = Path.Combine(Root, "Uninstall.exe");
        Host = Path.Combine(Root, "host.json");
        var json = new JavaScriptSerializer();
        using (var reader = new StreamReader(Resource("files.json")))
            files = json.Deserialize<Dictionary<string, string>>(reader.ReadToEnd());
        hostContents = Encoding.UTF8.GetBytes(json.Serialize(new {
            name = NativeName, description = "FocusFortress", type = "stdio",
            path = Path.Combine(Root, "Bridge.exe"), allowed_origins = new[] { Origin }
        }));
        entries = new Dictionary<string, Dictionary<string, string>> {
            { UninstallKey, new Dictionary<string, string> {
                { "UninstallString", Quote(Uninstaller) }, { "DisplayName", Product },
                { "DisplayVersion", Release.Version }, { "InstallLocation", Root },
                { "DisplayIcon", Quote(App) + ",0" }
            } }
        };
        foreach (string browser in new[] { @"Google\Chrome", @"Microsoft\Edge" })
            entries.Add(@"Software\" + browser + @"\NativeMessagingHosts\" + NativeName,
                        new Dictionary<string, string> { { "", Host } });
    }

    static string Quote(string value) { return "\"" + value + "\""; }

    static Stream Resource(string name)
    {
        Stream resource = Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
        if (resource == null) throw new InvalidDataException("安装包缺少 " + name);
        return resource;
    }

    static string Hash(string path)
    {
        using (var input = File.OpenRead(path))
        using (var sha = SHA256.Create())
            return BitConverter.ToString(sha.ComputeHash(input)).Replace("-", "").ToLowerInvariant();
    }

    static void RejectLink(string path)
    {
        try {
            if ((File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
                throw new IOException("跳过链接或重定向目录，请检查：" + path);
        } catch (FileNotFoundException) { }
          catch (DirectoryNotFoundException) { }
    }

    // Paths are taken only from the embedded build manifest, never from a user file.
    string Destination(string relative)
    {
        string path = Path.GetFullPath(Path.Combine(Root, relative));
        if (relative.Contains(":") || !path.StartsWith(Root + @"\", StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException("安装包路径超出范围：" + relative);
        RejectLink(path);
        for (string dir = Path.GetDirectoryName(path); dir != Root; dir = Path.GetDirectoryName(dir)) {
            RejectLink(dir);
            folders.Add(dir);
        }
        return path;
    }

    static void WriteNew(string path, Stream source, List<string> created)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path));
        using (var output = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None)) {
            created.Add(path);
            source.CopyTo(output);
        }
    }

    void ClearEmptyFolders()
    {
        foreach (string dir in folders.OrderByDescending(p => p.Length).Concat(new[] { Root })) {
            RejectLink(dir);
            if (Directory.Exists(dir) && !Directory.EnumerateFileSystemEntries(dir).Any())
                Directory.Delete(dir, false);
        }
    }

    public void Install(bool desktop)
    {
        RejectLink(Root);
        RejectLink(Path.GetDirectoryName(Root));
        RejectLink(Link);
        if (File.Exists(Root) || (Directory.Exists(Root) && Directory.EnumerateFileSystemEntries(Root).Any()))
            throw new IOException("安装目录已有内容，请先卸载旧版或移走已有文件：\n" + Root);
        if (File.Exists(Link) || Directory.Exists(Link))
            throw new IOException("开始菜单已有同名项，未覆盖：\n" + Link);
        if (desktop) {
            if (DesktopLink == null || !Directory.Exists(Path.GetDirectoryName(DesktopLink)))
                throw new IOException("无法访问桌面。请取消勾选「创建桌面快捷方式」后重试。");
            RejectLink(DesktopLink);
            if (Directory.Exists(DesktopLink) || (File.Exists(DesktopLink) && !Platform.IsLinkTo(DesktopLink, App)))
                throw new IOException("桌面已有同名项。请取消勾选「创建桌面快捷方式」或重命名已有项。");
        }
        foreach (var key in entries.Keys)
            if (Platform.KeyExists(key)) throw new IOException("已有注册项，未覆盖：\nHKCU\\" + key);
        if (Platform.Read(Run, Product) != null)
            throw new IOException("已有同名登录启动项，未覆盖。");

        var created = new List<string>();
        var keys = new List<string>();
        bool linked = false, desktopCreated = false;
        try {
            using (var payload = new ZipArchive(Resource("payload.zip"), ZipArchiveMode.Read)) {
                // Write the standalone recovery tool first, even on an interrupted install.
                foreach (string name in new[] { "Uninstall.exe" }.Concat(files.Keys)) {
                    var item = payload.GetEntry(name);
                    if (item == null) throw new InvalidDataException("缺少文件：" + name);
                    string path = Destination(name);
                    using (var input = item.Open()) WriteNew(path, input, created);
                    if (name != "Uninstall.exe" && Hash(path) != files[name])
                        throw new InvalidDataException("文件校验失败：" + name);
                }
            }
            using (var stream = new MemoryStream(hostContents)) WriteNew(Host, stream, created);
            foreach (var item in entries) {
                Platform.CreateKey(item.Key);
                keys.Add(item.Key);
                foreach (var value in item.Value) Platform.Write(item.Key, value.Key, value.Value);
            }
            Platform.Link(Link, App);
            linked = true;
            if (!Platform.IsLinkTo(Link, App)) throw new IOException("快捷方式创建失败：" + Link);
            if (desktop && !File.Exists(DesktopLink)) {
                Platform.Link(DesktopLink, App);
                desktopCreated = true;
                if (!Platform.IsLinkTo(DesktopLink, App)) throw new IOException("快捷方式创建失败：" + DesktopLink);
                Platform.Write(UninstallKey, DesktopEntry, DesktopLink);
            }
        } catch {
            if (desktopCreated && Platform.IsLinkTo(DesktopLink, App)) File.Delete(DesktopLink);
            if (linked && Platform.IsLinkTo(Link, App)) File.Delete(Link);
            foreach (string key in keys) RemoveValues(key);
            created.Reverse();
            foreach (string path in created) File.Delete(path);
            ClearEmptyFolders();
            throw;
        }
    }

    public bool Installed()
    {
        return Root.Equals(Platform.Read(UninstallKey, "InstallLocation") as string, StringComparison.OrdinalIgnoreCase)
            && File.Exists(App) && File.Exists(Uninstaller) && File.Exists(Host);
    }

    Dictionary<string, string> previousFiles;

    Dictionary<string, string> PreviousFiles()
    {
        if (previousFiles != null) return previousFiles;
        // Read the prior installer's embedded checksums without running its code.
        RejectLink(Uninstaller);
        var previous = Assembly.ReflectionOnlyLoad(File.ReadAllBytes(Uninstaller));
        using (var stream = previous.GetManifestResourceStream("files.json")) {
            if (stream == null) throw new InvalidDataException("无法读取旧版本文件清单。");
            using (var reader = new StreamReader(stream))
                previousFiles = new JavaScriptSerializer().Deserialize<Dictionary<string, string>>(reader.ReadToEnd());
            return previousFiles;
        }
    }

    public void Upgrade()
    {
        RejectLink(Path.GetDirectoryName(Root));
        RejectLink(Root);
        RejectLink(Host);
        Version old;
        if (!Installed() || !Version.TryParse(Platform.Read(UninstallKey, "DisplayVersion") as string, out old)
            || old >= new Version(Release.Version))
            throw new IOException("未找到可升级的旧版 FocusFortress。");

        // Stage only changed payload files next to their destinations. Data, host
        // registration, extensions' local metadata and shortcuts stay in place.
        string suffix = "." + Guid.NewGuid().ToString("N");
        var staged = new List<string>();
        var changed = new List<string>();
        var pending = new List<string>();
        var obsolete = new List<string>();
        var current = new HashSet<string>(files.Keys, StringComparer.OrdinalIgnoreCase);
        foreach (var item in PreviousFiles()) {
            if (current.Contains(item.Key)) continue;
            string path = Destination(item.Key);
            if (File.Exists(path) && Hash(path) == item.Value) obsolete.Add(path);
        }
        bool committed = false;
        try {
            using (var zip = new ZipArchive(Resource("payload.zip"), ZipArchiveMode.Read)) {
                foreach (var name in files.Keys.Concat(new[] { "Uninstall.exe" })) {
                    string path = Destination(name);
                    if (name != "Uninstall.exe" && File.Exists(path) && Hash(path) == files[name]) continue;
                    string next = path + suffix + ".new";
                    using (var input = zip.GetEntry(name).Open()) WriteNew(next, input, staged);
                    if (name != "Uninstall.exe" && Hash(next) != files[name])
                        throw new InvalidDataException("文件校验失败：" + name);
                    pending.Add(path);
                }
            }
            foreach (var path in pending) {
                string next = path + suffix + ".new";
                if (File.Exists(path)) File.Replace(next, path, path + suffix + ".old");
                else File.Move(next, path);
                changed.Add(path);
            }
            foreach (string path in obsolete) {
                File.Move(path, path + suffix + ".old");
                changed.Add(path);
            }
            Platform.Write(UninstallKey, "DisplayVersion", Release.Version);
            committed = true;
        } catch {
            changed.Reverse();
            foreach (var path in changed) {
                string backup = path + suffix + ".old";
                if (File.Exists(backup) && !File.Exists(path)) File.Move(backup, path);
                else if (File.Exists(backup)) File.Replace(backup, path, null);
                else File.Delete(path);
            }
            throw;
        } finally {
            foreach (var path in staged) DeleteTemporary(path);
            if (committed) {
                foreach (var path in changed) DeleteTemporary(path + suffix + ".old");
                foreach (var dir in folders.OrderByDescending(p => p.Length)) {
                    try {
                        if (Directory.Exists(dir) && !Directory.EnumerateFileSystemEntries(dir).Any())
                            Directory.Delete(dir, false);
                    } catch (IOException) { }
                      catch (UnauthorizedAccessException) { }
                }
            }
        }
    }

    static void DeleteTemporary(string path)
    {
        try { File.Delete(path); }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }

    void RemoveValues(string key)
    {
        if (!Platform.KeyExists(key)) return;
        foreach (var value in entries[key])
            Platform.DeleteMatching(key, value.Key, value.Value);
        Platform.DropEmptyKey(key);
    }

    public void Uninstall(bool keepData)
    {
        RejectLink(Path.GetDirectoryName(Root));
        RejectLink(Root);
        RejectLink(Data);
        RejectLink(Link);
        RejectLink(Uninstaller);
        RejectLink(Path.Combine(Data, "run.json"));
        Platform.Stop(Root, Data);
        var remove = new List<string>();
        foreach (var item in files) {
            string path = Destination(item.Key);
            if (File.Exists(path) && Hash(path) == item.Value) remove.Add(path);
        }
        RejectLink(Host);
        if (File.Exists(Host) && File.ReadAllBytes(Host).SequenceEqual(hostContents)) remove.Add(Host);
        if (File.Exists(Link) && Platform.IsLinkTo(Link, App)) remove.Add(Link);
        // Only remove the desktop item we created, never a pre-existing or retargeted shortcut.
        string ownedLink = Platform.Read(UninstallKey, DesktopEntry) as string;
        if (DesktopLink != null && DesktopLink.Equals(ownedLink, StringComparison.OrdinalIgnoreCase)
            && File.Exists(DesktopLink) && (File.GetAttributes(DesktopLink) & FileAttributes.ReparsePoint) == 0
            && Platform.IsLinkTo(DesktopLink, App)) remove.Add(DesktopLink);
        if (!keepData) {
            foreach (string name in dataFiles) {
                string path = Path.Combine(Data, name);
                RejectLink(path);
                if (File.Exists(path)) remove.Add(path);
            }
        }
        // Do not start tearing down an installation while a known file is locked.
        foreach (string path in remove)
            using (File.Open(path, FileMode.Open, FileAccess.Read, FileShare.None)) { }
        foreach (string path in remove) File.Delete(path);
        if (!keepData && Directory.Exists(Data) && !Directory.EnumerateFileSystemEntries(Data).Any())
            Directory.Delete(Data, false);
        Platform.DeleteMatching(Run, Product, Startup);
        foreach (string key in entries.Keys.Where(name => name != UninstallKey))
            RemoveValues(key);
        ClearEmptyFolders();
        if (ownedLink != null) Platform.DeleteMatching(UninstallKey, DesktopEntry, ownedLink);
        RemoveValues(UninstallKey);
        Platform.Finish(Uninstaller);
    }
}
