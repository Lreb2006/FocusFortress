using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;

static class Platform
{
    public static readonly Dictionary<string, Dictionary<string, string>> Keys =
        new Dictionary<string, Dictionary<string, string>>();
    public static string FailLink;
    public static bool KeyExists(string key) { return Keys.ContainsKey(key); }
    public static void CreateKey(string key) { Keys.Add(key, new Dictionary<string, string>()); }
    public static object Read(string key, string name)
    {
        return KeyExists(key) && Keys[key].ContainsKey(name) ? Keys[key][name] : null;
    }
    public static void Write(string key, string name, string value) { Keys[key][name] = value; }
    public static void DeleteMatching(string key, string name, string value)
    {
        if (value.Equals(Read(key, name))) Keys[key].Remove(name);
    }
    public static void DropEmptyKey(string key) { if (Keys[key].Count == 0) Keys.Remove(key); }
    public static void Link(string path, string target)
    {
        if (path == FailLink) throw new IOException("Synthetic failure");
        File.WriteAllText(path, target);
    }
    public static bool IsLinkTo(string path, string target) { return File.ReadAllText(path) == target; }
    public static void Stop(string root, string data) { }
    public static void Finish(string path) { File.Delete(path); }
}

static class Simulation
{
    static void Assert(bool condition, string name)
    {
        if (!condition) throw new Exception(name);
        Console.WriteLine("OK: " + name);
    }
    static void MustReject(Action action)
    {
        try { action(); }
        catch (IOException) { return; }
        throw new Exception("Expected IO failure");
    }
    public static void Main(string[] args)
    {
        try { Run(args); }
        catch (Exception e) {
            Console.Error.WriteLine(e.GetType().Name + ": " + e.Message);
            Environment.ExitCode = 1;
        }
    }
    static void Run(string[] args)
    {
        if (Directory.Exists(args[0])) throw new IOException("Test path already exists");
        var menu = Directory.CreateDirectory(Path.Combine(args[0], "Menu"));
        var desktop = Directory.CreateDirectory(Path.Combine(args[0], "Redirected Desktop"));
        var job = new Deployment(args[0], menu.FullName, desktop.FullName);
        Platform.FailLink = job.DesktopLink;
        MustReject(() => job.Install(true));
        Assert(!Directory.Exists(job.Root) && Platform.Keys.Count == 0, "rollback after link error");
        Assert(!File.Exists(job.Link), "failed desktop link rolls back start menu link");
        Platform.FailLink = null;
        job.Install(true);
        Assert(Platform.IsLinkTo(job.DesktopLink, job.App), "desktop shortcut targets the app");
        MustReject(() => job.Install(true));
        Assert(File.Exists(job.App) && File.Exists(job.Uninstaller) && File.Exists(job.Link),
               "installed files and no overwrite");
        Assert(File.ReadAllText(job.Host).Contains(Deployment.Origin) &&
               Platform.Keys.Keys.Count(k => k.EndsWith(Deployment.NativeName)) == 2, "browser registration");
        string db = Path.Combine(Directory.CreateDirectory(job.Data).FullName, "focus.db");
        File.WriteAllText(db, "example");
        Platform.CreateKey(Deployment.Run);
        Platform.Write(Deployment.Run, Deployment.Product, job.Startup);
        MustReject(job.Upgrade);
        var original = File.ReadAllBytes(job.App);
        string obsolete = Directory.CreateDirectory(Path.Combine(job.Root, "obsolete")).FullName;
        File.WriteAllText(Path.Combine(obsolete, "old.dll"), "old");
        string modified = Path.Combine(job.Root, "modified.dll");
        File.WriteAllText(modified, "changed");
        File.WriteAllText(job.App, "previous version");
        Platform.Write(Deployment.UninstallKey, "DisplayVersion", "2.3.1");
        using (File.Open(job.Uninstaller, FileMode.Open, FileAccess.Read, FileShare.Read))
            MustReject(job.Upgrade);
        Assert(File.ReadAllText(job.App) == "previous version" &&
               "2.3.1".Equals(Platform.Read(Deployment.UninstallKey, "DisplayVersion")), "rollback interrupted upgrade");
        job.Upgrade();
        Assert(!Directory.Exists(obsolete) && File.ReadAllText(modified) == "changed" &&
               !Directory.EnumerateFiles(job.Root, "*.old", SearchOption.AllDirectories).Any(),
               "clean obsolete components and backups while preserving modified files");
        File.Delete(modified);
        Assert(File.ReadAllBytes(job.App).SequenceEqual(original) && File.ReadAllText(db) == "example"
            && Platform.IsLinkTo(job.DesktopLink, job.App) && Platform.IsLinkTo(job.Link, job.App)
            && Release.Version.Equals(Platform.Read(Deployment.UninstallKey, "DisplayVersion"))
            && job.Startup.Equals(Platform.Read(Deployment.Run, Deployment.Product)), "upgrade in place and preserve preferences");
        using (File.Open(job.App, FileMode.Open, FileAccess.Read, FileShare.None))
            MustReject(() => job.Uninstall(false));
        Assert(File.Exists(job.Uninstaller) && File.Exists(db), "locked file leaves recovery tool intact");
        File.Delete(job.App);
        new Deployment(args[0], menu.FullName, desktop.FullName).Uninstall(true);
        Assert(!File.Exists(job.DesktopLink), "remove owned desktop shortcut");
        Assert(File.Exists(db) && !File.Exists(job.Link) && Platform.Keys.Count == 1 &&
               Platform.Read(Deployment.Run, Deployment.Product) == null, "uninstall damaged app and retain data");
        job.Install(false);
        Assert(!File.Exists(job.DesktopLink) && File.Exists(job.Link), "desktop shortcut opt out");
        job.Uninstall(true);
        File.WriteAllText(job.DesktopLink, "another program");
        MustReject(() => job.Install(true));
        Assert(File.ReadAllText(job.DesktopLink) == "another program", "no shortcut overwrite");
        File.WriteAllText(job.DesktopLink, job.App);
        job.Install(true);
        job.Uninstall(true);
        Assert(File.Exists(job.DesktopLink), "leave pre-existing link alone");
        File.Delete(job.DesktopLink);
        job.Install(true);
        File.WriteAllText(job.DesktopLink, "another program");
        string userFile = Path.Combine(job.Root, "personal.txt");
        File.WriteAllText(userFile, "not managed");
        File.WriteAllText(job.App, "modified");
        Platform.Write(Deployment.Run, Deployment.Product, "another installation");
        job.Uninstall(false);
        Assert(File.ReadAllText(job.DesktopLink) == "another program", "preserve retargeted desktop shortcut");
        Assert(!File.Exists(db) && File.Exists(userFile) && File.Exists(job.App) &&
               "another installation".Equals(Platform.Read(Deployment.Run, Deployment.Product)),
               "delete app data but preserve changed and unmanaged files");
    }
}
