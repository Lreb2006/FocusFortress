using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;

static class Platform
{
    public static readonly Dictionary<string, Dictionary<string, string>> Keys =
        new Dictionary<string, Dictionary<string, string>>();
    public static bool FailLink;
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
        if (FailLink) throw new IOException("Synthetic failure");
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
        if (Directory.Exists(args[0])) throw new IOException("Test path already exists");
        var menu = Directory.CreateDirectory(Path.Combine(args[0], "Menu"));
        var job = new Deployment(args[0], menu.FullName);
        Platform.FailLink = true;
        MustReject(job.Install);
        Assert(!Directory.Exists(job.Root) && Platform.Keys.Count == 0, "rollback after link error");
        Platform.FailLink = false;
        job.Install();
        MustReject(job.Install);
        Assert(File.Exists(job.App) && File.Exists(job.Uninstaller) && File.Exists(job.Link),
               "installed files and no overwrite");
        Assert(File.ReadAllText(job.Host).Contains(Deployment.Origin) &&
               Platform.Keys.Keys.Count(k => k.EndsWith(Deployment.NativeName)) == 2, "browser registration");
        string db = Path.Combine(Directory.CreateDirectory(job.Data).FullName, "focus.db");
        File.WriteAllText(db, "example");
        Platform.CreateKey(Deployment.Run);
        Platform.Write(Deployment.Run, Deployment.Product, job.Startup);
        using (File.Open(job.App, FileMode.Open, FileAccess.Read, FileShare.None))
            MustReject(() => job.Uninstall(false));
        Assert(File.Exists(job.Uninstaller) && File.Exists(db), "locked file leaves recovery tool intact");
        File.Delete(job.App);
        new Deployment(args[0], menu.FullName).Uninstall(true);
        Assert(File.Exists(db) && !File.Exists(job.Link) && Platform.Keys.Count == 1 &&
               Platform.Read(Deployment.Run, Deployment.Product) == null, "uninstall damaged app and retain data");
        job.Install();
        string userFile = Path.Combine(job.Root, "personal.txt");
        File.WriteAllText(userFile, "not managed");
        File.WriteAllText(job.App, "modified");
        Platform.Write(Deployment.Run, Deployment.Product, "another installation");
        job.Uninstall(false);
        Assert(!File.Exists(db) && File.Exists(userFile) && File.Exists(job.App) &&
               "another installation".Equals(Platform.Read(Deployment.Run, Deployment.Product)),
               "delete app data but preserve changed and unmanaged files");
    }
}
