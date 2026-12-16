using System;
using System.Drawing;
using System.IO;
using System.Windows.Forms;
using System.Windows.Automation;

// Disposable ordinary top-level window. A successful close is distinguishable
// from a crashed process, and every window closes on its own after 45 seconds.
static class Sample {
    [System.Runtime.InteropServices.DllImport("user32.dll")]
    static extern bool SetForegroundWindow(IntPtr target);
    [System.Runtime.InteropServices.DllImport("user32.dll")]
    static extern uint GetWindowThreadProcessId(IntPtr window, out uint proc);
    [System.Runtime.InteropServices.DllImport("user32.dll")]
    static extern IntPtr GetForegroundWindow();
    [STAThread]
    static void Main(string[] args) {
        if (args.Length == 4 && args[0] == "invoke") {
            // Only inspect a verified test-host HWND, never send global input.
            var target = new IntPtr(long.Parse(args[1]));
            uint owner;
            GetWindowThreadProcessId(target, out owner);
            if (owner != uint.Parse(args[2])) Environment.Exit(6);
            var root = AutomationElement.FromHandle(target);
            var button = new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Button);
            var names = new System.Collections.Generic.HashSet<string>();
            var deadline = DateTime.UtcNow.AddSeconds(7);
            while (DateTime.UtcNow < deadline) {
                try {
                    foreach (AutomationElement element in root.FindAll(TreeScope.Descendants, button)) {
                        var label = element.Current.Name;
                        names.Add(label);
                        if (!element.Current.IsEnabled || label.Replace(" ", "") != args[3]) continue;
                        object pattern;
                        if (element.TryGetCurrentPattern(InvokePattern.Pattern, out pattern))
                            ((InvokePattern)pattern).Invoke();
                        else if (element.TryGetCurrentPattern(ExpandCollapsePattern.Pattern, out pattern))
                            ((ExpandCollapsePattern)pattern).Expand();
                        else if (element.TryGetCurrentPattern(TogglePattern.Pattern, out pattern))
                            ((TogglePattern)pattern).Toggle();
                        else continue;
                        return;
                    }
                } catch (ElementNotAvailableException) {
                    // The gate replaces its controls when the wait ends.
                } catch (InvalidOperationException exception) {
                    names.Add(exception.Message);
                }
                System.Threading.Thread.Sleep(100);
            }
            File.WriteAllLines(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"buttons.txt"), names);
            Environment.Exit(7);
        }
        if (args.Length == 2 && args[0] == "focus") {
            var element = AutomationElement.FromHandle(new IntPtr(long.Parse(args[1])));
            if (!element.Current.Name.StartsWith("FocusFortress")) { Environment.Exit(2); return; }
            if (!element.Current.IsEnabled) { Environment.Exit(3); return; }
            element.SetFocus();
            return;
        }
        Application.EnableVisualStyles();
        var window = new Form {
            Text = "FocusFortress 窗口测试",
            StartPosition = FormStartPosition.Manual,
            Location = new Point(35, 65), Size = new Size(290, 120)
        };
        window.Controls.Add(new Label {
            Text = "测试窗口，稍后自动关闭", Dock = DockStyle.Fill,
            TextAlign = ContentAlignment.MiddleCenter
        });
        var timer = new Timer { Interval = 45000 };
        timer.Tick += delegate { window.Close(); };
        if(args.Length == 3 && args[0] == "select") {
            // Selecting a controlled test window from a normal WinForms window
            // mirrors a click in a launcher without sending global mouse events.
            var target = new IntPtr(long.Parse(args[1]));
            var activate = new Timer { Interval = 60 };
            activate.Tick += delegate {
                if (GetForegroundWindow()!=window.Handle ||
                    !File.Exists(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"select-now"))) return;
                activate.Stop();
                uint owner;
                GetWindowThreadProcessId(target,out owner);
                if (owner != uint.Parse(args[2])) Environment.Exit(6);
                if (!SetForegroundWindow(target)) Environment.Exit(5);
                // The target belongs to another UI thread: closing the selector
                // immediately could activate an unrelated application first.
                var settled = new Timer { Interval = 30 };
                settled.Tick += (source, args2) => {
                    if(GetForegroundWindow()==target) {
                        settled.Stop();
                        window.Close();
                    }
                };
                settled.Start();
            };
            window.Shown += delegate {
                File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"selector.hwnd"),window.Handle.ToInt64().ToString());
                activate.Start();
                timer.Start();
            };
            Application.Run(window);
            return;
        }
        window.Shown += delegate {
            window.Activate();
            File.WriteAllText(args[0],window.Handle.ToInt64().ToString());
            timer.Start();
        };
        window.FormClosing += delegate { File.WriteAllText(args[0]+".closed","closed"); };
        Application.Run(window);
    }
}
