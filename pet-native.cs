using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal static class NativeMethods
{
    public const int GWL_EXSTYLE = -20;
    public const int WS_EX_TRANSPARENT = 0x20;
    public const int WS_EX_TOOLWINDOW = 0x80;
    public const int WS_EX_NOACTIVATE = 0x8000000;
    public const int WS_EX_APPWINDOW = 0x40000;
    public const int VkLButton = 0x01;
    public const int VkRButton = 0x02;

    [StructLayout(LayoutKind.Sequential)]
    public struct Point32 { public int X; public int Y; }

    [StructLayout(LayoutKind.Sequential)]
    public struct Rect32 { public int Left; public int Top; public int Right; public int Bottom; }

    [StructLayout(LayoutKind.Sequential)]
    public struct NotifyIconIdentifier
    {
        public uint Size;
        public IntPtr Window;
        public uint Id;
        public Guid Guid;
    }

    public delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr hWnd, int nIndex);
    [DllImport("user32.dll")] public static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);
    [DllImport("user32.dll")] public static extern bool GetCursorPos(out Point32 point);
    [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out Rect32 rect32);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr value);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
    [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint attach, uint attachTo, bool value);
    [DllImport("user32.dll")] public static extern IntPtr SetFocus(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool ReleaseCapture();
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder name, int max);
    [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr hWnd, uint message, IntPtr wParam, IntPtr lParam);
    [DllImport("shell32.dll")] public static extern int Shell_NotifyIconGetRect(ref NotifyIconIdentifier identifier, out Rect32 rect);

    public static void HideTaskbar(IntPtr handle)
    {
        if (handle == IntPtr.Zero) return;
        var style = GetWindowLong(handle, GWL_EXSTYLE);
        style = (style | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE) & ~WS_EX_APPWINDOW;
        SetWindowLong(handle, GWL_EXSTYLE, style);
        SetWindowPos(handle, IntPtr.Zero, 0, 0, 0, 0, 0x0002 | 0x0001 | 0x0004 | 0x0010 | 0x0020);
    }

    public static void SetTransparent(IntPtr handle, bool transparent)
    {
        if (handle == IntPtr.Zero) return;
        var style = GetWindowLong(handle, GWL_EXSTYLE);
        style = transparent ? style | WS_EX_TRANSPARENT : style & ~WS_EX_TRANSPARENT;
        SetWindowLong(handle, GWL_EXSTYLE, style);
    }
}

internal sealed class ClickCatcher : Form
{
    internal Action<string, int, int, int, int> Forward;
    internal Action<Point> RequestMenu;
    internal Action RightDown;
    private Point rightDownAt;

    public ClickCatcher()
    {
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        TopMost = true;
        StartPosition = FormStartPosition.Manual;
        BackColor = Color.Black;
        Opacity = 1.0 / 255.0;
    }

    protected override bool ShowWithoutActivation { get { return true; } }

    protected override CreateParams CreateParams
    {
        get
        {
            var style = base.CreateParams;
            style.ExStyle |= NativeMethods.WS_EX_NOACTIVATE;
            return style;
        }
    }

    internal void Shape(List<Rectangle> rects)
    {
        if (rects == null || rects.Count == 0)
        {
            // Before the first hitbox arrives the window must not cover the
            // whole 560x520 surface. An empty region makes it fully
            // click-through until the pet's real shape is known.
            try
            {
                var empty = new Region();
                var previous = Region;
                Region = empty;
                if (previous != null) previous.Dispose();
            }
            catch { }
            return;
        }
        try
        {
            using (var path = new GraphicsPath())
            {
                for (var i = 0; i < rects.Count; i++)
                {
                    var r = rects[i];
                    if (r.Width <= 0 || r.Height <= 0) continue;
                    path.AddRectangle(r);
                }
                var next = new Region(path);
                var old = Region;
                Region = next;
                if (old != null) old.Dispose();
            }
        }
        catch { }
    }

    private static int Buttons(MouseEventArgs e) { return (e.Button & MouseButtons.Left) != 0 ? 1 : 0; }

    protected override void OnMouseDown(MouseEventArgs e)
    {
        base.OnMouseDown(e);
        if (e.Button == MouseButtons.Right)
        {
            rightDownAt = Cursor.Position;
            if (RightDown != null)
            {
                try { RightDown(); } catch { }
            }
            return;
        }
        Capture = true;
        Forward("down", e.X, e.Y, Buttons(e), 0);
    }

    protected override void OnMouseMove(MouseEventArgs e)
    {
        base.OnMouseMove(e);
        Forward("move", e.X, e.Y, (e.Button & MouseButtons.Left) != 0 ? 1 : 0, 0);
    }

    protected override void OnMouseUp(MouseEventArgs e)
    {
        base.OnMouseUp(e);
        if (e.Button == MouseButtons.Right)
        {
            if (RequestMenu != null)
            {
                try { RequestMenu(rightDownAt); } catch { }
            }
            else
            {
                Forward("right", e.X, e.Y, 0, 0);
            }
            return;
        }
        Capture = false;
        Forward("up", e.X, e.Y, 0, 0);
    }

    protected override void OnMouseDoubleClick(MouseEventArgs e)
    {
        base.OnMouseDoubleClick(e);
        Forward("dbl", e.X, e.Y, 0, 0);
    }
}

internal sealed class PetForm : Form
{
    private const int WindowWidth = 560;
    private const int WindowHeight = 520;

    private readonly string statePath;
    private readonly string positionPath;
    private readonly string logPath;
    private readonly string assetsDir;
    private readonly int hostPid;
    private readonly int appPid;

    private WebView2 web;
    private ClickCatcher catcher;
    private readonly System.Windows.Forms.Timer stateTimer = new System.Windows.Forms.Timer { Interval = 350 };
    private readonly System.Windows.Forms.Timer visibilityTimer = new System.Windows.Forms.Timer { Interval = 300 };
    private readonly System.Windows.Forms.Timer parentTimer = new System.Windows.Forms.Timer { Interval = 1200 };
    private readonly System.Windows.Forms.Timer saveTimer = new System.Windows.Forms.Timer { Interval = 400 };
    private readonly System.Windows.Forms.Timer inputTimer = new System.Windows.Forms.Timer { Interval = 30 };

    private bool ready;
    private bool pageReady;
    private bool directInput;
    private double webScale = 1.0;
    private bool inputLogged;
    private bool hitboxLogged;
    private bool pollDragging;
    private bool pollRightDown;
    private Point pollDownAt;
    private DateTime pollDownWhen;
    private DateTime pollLastUpWhen;
    private Point pollLastUpAt;
    private bool pollMoved;
    private string lastState = "";
    private IntPtr dshHandle = IntPtr.Zero;
    private List<Rectangle> hitRects = new List<Rectangle>();
    private Rectangle rootCss = new Rectangle(16, 150, 280, 280);
    private Rectangle stageCss = new Rectangle(40, 64, 176, 134);
    private bool defaultPlacementDone;
    private readonly string settingsPath;
    private TcpListener settingsListener;
    private Thread settingsThread;
    private volatile bool settingsStopped;
    private volatile bool petEnabled = true;
    private volatile bool bubbleVisible = false;
    private string preferredBubbleSide = "left";
    private string effectiveBubbleSide = "left";
    private volatile string clientStateJson;
    private Point pollDownAtScreen;
    private ContextMenuStrip petMenu;
    private double nativeScale = 0.335;
    private double petOpacity = 1.0;

    public PetForm()
    {
        Text = "DSH Pet";
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        TopMost = true;
        StartPosition = FormStartPosition.Manual;
        AutoScaleMode = AutoScaleMode.None;
        BackColor = Color.Magenta;
        TransparencyKey = Color.Magenta;
        AllowTransparency = true;
        DoubleBuffered = true;
        Size = new Size(WindowWidth, WindowHeight);

        statePath = Environment.GetEnvironmentVariable("DSH_UI_ENHANCEMENT_PET_STATE") ?? "";
        logPath = Environment.GetEnvironmentVariable("DSH_UI_ENHANCEMENT_PET_LOG") ?? DefaultLogPath();
        assetsDir = Environment.GetEnvironmentVariable("DSH_UI_ENHANCEMENT_PET_ASSETS") ?? AppDomain.CurrentDomain.BaseDirectory;
        positionPath = Path.Combine(Path.GetDirectoryName(logPath) ?? AppDomain.CurrentDomain.BaseDirectory, "position.json");
        settingsPath = Path.Combine(Path.GetDirectoryName(logPath) ?? AppDomain.CurrentDomain.BaseDirectory, "settings.json");
        int.TryParse(Environment.GetEnvironmentVariable("DSH_UI_ENHANCEMENT_PET_HOST_PID") ?? "0", out hostPid);
        int.TryParse(Environment.GetEnvironmentVariable("DSH_UI_ENHANCEMENT_PET_APP_PID") ?? "0", out appPid);
        ApplySavedPosition();
    }

    private static string DefaultLogPath()
    {
        return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "dsh-ui-enhancement-pet", "pet.log");
    }

    private void Log(string message)
    {
        try
        {
            var folder = Path.GetDirectoryName(logPath);
            if (!string.IsNullOrEmpty(folder)) Directory.CreateDirectory(folder);
            File.AppendAllText(logPath, "[" + DateTime.Now.ToString("HH:mm:ss.fff") + "] " + message + Environment.NewLine);
        }
        catch { }
    }

    private double UiScale { get { return webScale > 0 ? webScale : DeviceDpi / 96.0; } }

    private static Rectangle ToDevice(Rectangle r, double scale)
    {
        return new Rectangle(
            (int)Math.Round(r.X * scale),
            (int)Math.Round(r.Y * scale),
            (int)Math.Round(r.Width * scale),
            (int)Math.Round(r.Height * scale));
    }

    protected override bool ShowWithoutActivation { get { return true; } }

    protected override async void OnLoad(EventArgs e)
    {
        base.OnLoad(e);
        Log("launch host=" + hostPid + " app=" + appPid + " assets=" + assetsDir);
        try
        {
            if (dshHandle == IntPtr.Zero) dshHandle = FindDshWindow();
            LoadPetEnabled();
            LoadBubbleSettings();
            if (!petEnabled) { Visible = false; }
            var scale = DeviceDpi / 96.0;
            Size = new Size((int)Math.Round(WindowWidth * scale), (int)Math.Round(WindowHeight * scale));
            ApplySavedPosition();
            Log("dpi=" + DeviceDpi + " scale=" + scale + " size=" + Width + "x" + Height);
            StartSettingsServer();
            await CreateWebViewAsync();
            ready = true;
            catcher = new ClickCatcher();
            catcher.Forward = ForwardAt;
            catcher.RightDown = delegate
            {
                directInput = true;
                if (inputTimer.Enabled) inputTimer.Stop();
            };
            catcher.RequestMenu = delegate(Point point)
            {
                directInput = true;
                if (inputTimer.Enabled) inputTimer.Stop();
                ShowPetMenu(point);
            };
            catcher.Show();
            SyncCatcher();
            stateTimer.Tick += (sender, args) => PushState();
            visibilityTimer.Tick += (sender, args) => UpdateVisibility();
            parentTimer.Tick += (sender, args) => CheckParent();
            saveTimer.Tick += (sender, args) => { saveTimer.Stop(); SavePosition(); };
            inputTimer.Tick += (sender, args) => PollInput();
            Move += (sender, args) => { saveTimer.Stop(); saveTimer.Start(); SyncCatcher(); };
            stateTimer.Start();
            visibilityTimer.Start();
            parentTimer.Start();
            inputTimer.Start();
            UpdateVisibility();
        }
        catch (Exception error)
        {
            Log("webview failed: " + error);
            Close();
        }
    }

    private async Task CreateWebViewAsync()
    {
        web = new WebView2();
        web.Dock = DockStyle.Fill;
        web.ZoomFactor = 1.0;
        web.DefaultBackgroundColor = Color.Transparent;
        Controls.Add(web);
        var userData = Path.Combine(Path.GetDirectoryName(logPath) ?? AppDomain.CurrentDomain.BaseDirectory, "webview");
        Directory.CreateDirectory(userData);
        var environment = await CoreWebView2Environment.CreateAsync(null, userData);
        await web.EnsureCoreWebView2Async(environment);
        webScale = Math.Max(1.0, NativeMethods.GetDpiForWindow(web.Handle) / 96.0);
        Size = new Size((int)Math.Round(WindowWidth * webScale), (int)Math.Round(WindowHeight * webScale));
        ApplySavedPosition();
        Log("webscale=" + webScale + " window=" + Width + "x" + Height);
        NativeMethods.SetTransparent(web.Handle, true);
        web.CoreWebView2.Settings.AreDevToolsEnabled = false;
        web.CoreWebView2.Settings.IsStatusBarEnabled = false;
        web.CoreWebView2.Settings.AreDefaultContextMenusEnabled = false;
        web.CoreWebView2.WebMessageReceived += OnWebMessage;
        await web.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(BridgeScript);
        web.CoreWebView2.NavigationCompleted += (sender, args) =>
        {
            pageReady = args.IsSuccess;
            Log("page loaded ok=" + args.IsSuccess);
            if (!pageReady) return;
            lastState = "";
            PushState();
            PostHitbox();
            PushSettings();
        };
        var page = Path.Combine(assetsDir, "pet-native.html");
        Log("page uri " + page);
        web.Source = new Uri(page);
    }

    private void OnWebMessage(object sender, CoreWebView2WebMessageReceivedEventArgs args)
    {
        try
        {
            var json = new JavaScriptSerializer();
            var root = json.Deserialize<Dictionary<string, object>>(args.WebMessageAsJson);
            if (root == null || !root.ContainsKey("type")) return;
            var type = Convert.ToString(root["type"]);
            if (type == "drag")
            {
                var dx = root.ContainsKey("dx") ? Convert.ToDouble(root["dx"]) : 0;
                var dy = root.ContainsKey("dy") ? Convert.ToDouble(root["dy"]) : 0;
                var next = new Point(Location.X + (int)Math.Round(dx * UiScale), Location.Y + (int)Math.Round(dy * UiScale));
                Location = ClampToScreen(next);
                return;
            }
            if (type == "park")
            {
                Park();
                return;
            }
            if (type == "focus")
            {
                FocusHarness();
                return;
            }
            if (type == "hitbox")
            {
                var raw = args.WebMessageAsJson ?? "";
                Log("hitbox raw " + raw.Substring(0, Math.Min(320, raw.Length)));
                ReadHitbox(root);
                return;
            }
            if (type == "debug")
            {
                Log("page: " + (root.ContainsKey("message") ? Convert.ToString(root["message"]) : ""));
            }
        }
        catch (Exception error)
        {
            Log("message failed: " + error.Message);
        }
    }

    private void ReadHitbox(Dictionary<string, object> root)
    {
        var next = new List<Rectangle>();
        if (root.ContainsKey("stage"))
        {
            var stageRect = root["stage"] as Dictionary<string, object>;
            if (stageRect != null)
            {
                var sx = stageRect.ContainsKey("x") ? Convert.ToInt32(stageRect["x"]) : 0;
                var sy = stageRect.ContainsKey("y") ? Convert.ToInt32(stageRect["y"]) : 0;
                var sw = stageRect.ContainsKey("w") ? Convert.ToInt32(stageRect["w"]) : 0;
                var sh = stageRect.ContainsKey("h") ? Convert.ToInt32(stageRect["h"]) : 0;
                if (sw > 0 && sh > 0) stageCss = new Rectangle(sx, sy, sw, sh);
            }
        }
        if (root.ContainsKey("root"))
        {
            var rootRect = root["root"] as Dictionary<string, object>;
            if (rootRect != null)
            {
                var rx = rootRect.ContainsKey("x") ? Convert.ToInt32(rootRect["x"]) : 0;
                var ry = rootRect.ContainsKey("y") ? Convert.ToInt32(rootRect["y"]) : 0;
                var rw = rootRect.ContainsKey("w") ? Convert.ToInt32(rootRect["w"]) : 0;
                var rh = rootRect.ContainsKey("h") ? Convert.ToInt32(rootRect["h"]) : 0;
                if (rw > 0 && rh > 0) rootCss = new Rectangle(rx, ry, rw, rh);
            }
        }
        if (rootCss.Width > 0 && stageCss.Width > 0)
        {
            // The native menu can show/hide the bubble without sending a
            // settings update. Trust the measured DOM instead of the last
            // settings value so edge flipping also works for that path.
            bubbleVisible = rootCss.Width > stageCss.Width + 20
                || rootCss.Height > stageCss.Height + 20;
        }
        if (!root.ContainsKey("rects")) return;
        var rows = root["rects"] as IEnumerable;
        if (rows == null) return;
        foreach (var row in rows)
        {
            var dict = row as Dictionary<string, object>;
            if (dict == null) continue;
            var x = dict.ContainsKey("x") ? Convert.ToInt32(dict["x"]) : 0;
            var y = dict.ContainsKey("y") ? Convert.ToInt32(dict["y"]) : 0;
            var w = dict.ContainsKey("w") ? Convert.ToInt32(dict["w"]) : 0;
            var h = dict.ContainsKey("h") ? Convert.ToInt32(dict["h"]) : 0;
            if (w > 0 && h > 0) next.Add(new Rectangle(x, y, w, h));
        }
        if (next.Count == 0) return;
        hitRects = next;
        if (!defaultPlacementDone)
        {
            defaultPlacementDone = true;
            if (!File.Exists(positionPath)) PlaceStageBottomRight();
        }
        MaybeFlipBubbleSide();
        Location = ClampToScreen(Location);
        SyncCatcher();
        if (!hitboxLogged) { hitboxLogged = true; Log("hitbox rects=" + next.Count); }
    }

    private void PostHitbox()
    {
        if (!pageReady) return;
        // The page posts the real hitbox after load; only seed a fallback when
        // nothing has arrived yet.
        if (hitRects.Count > 0) return;
        hitRects = new List<Rectangle> { new Rectangle(10, 6, 220, 40), new Rectangle(40, 64, 160, 116) };
        SyncCatcher();
    }

    private bool IsHit(double x, double y)
    {
        for (var i = 0; i < hitRects.Count; i++)
        {
            var r = hitRects[i];
            if (x >= r.X && y >= r.Y && x <= r.X + r.Width && y <= r.Y + r.Height) return true;
        }
        return false;
    }

    private void SyncCatcher()
    {
        if (catcher == null || !IsHandleCreated) return;
        if (catcher.Bounds != Bounds) catcher.Bounds = Bounds;
        var device = new List<Rectangle>();
        for (var i = 0; i < hitRects.Count; i++) device.Add(ToDevice(hitRects[i], UiScale));
        catcher.Shape(device);
    }

    private void ForwardAt(string kind, int px, int py, int buttons, int delta)
    {
        if (!ready || !pageReady || web == null || web.CoreWebView2 == null) return;
        directInput = true;
        if (inputTimer.Enabled) inputTimer.Stop();
        if (!inputLogged) { inputLogged = true; Log("input forwarding " + kind); }
        NativeMethods.Point32 cursor;
        NativeMethods.GetCursorPos(out cursor);
        var scale = UiScale;
        var script = "window.__petInput && window.__petInput('" + kind + "'," +
            Num(px / scale) + "," + Num(py / scale) + "," +
            Num(cursor.X / scale) + "," + Num(cursor.Y / scale) + "," +
            buttons + "," + delta + ")";
        web.CoreWebView2.ExecuteScriptAsync(script);
    }

    private void PollInput()
    {
        if (!Visible || directInput || !pageReady || web == null || web.CoreWebView2 == null) return;
        NativeMethods.Point32 cursor;
        NativeMethods.GetCursorPos(out cursor);
        var point = new Point(cursor.X, cursor.Y);
        var scale = UiScale;
        var localX = point.X - Bounds.Left;
        var localY = point.Y - Bounds.Top;
        var down = (NativeMethods.GetAsyncKeyState(NativeMethods.VkLButton) & 0x8000) != 0;
        var right = (NativeMethods.GetAsyncKeyState(NativeMethods.VkRButton) & 0x8000) != 0;

        if (!pollDragging)
        {
            if (right && !pollRightDown && IsHit(localX / scale, localY / scale))
            {
                pollRightDown = true;
                ShowPetMenu(point);
                return;
            }
            if (!right) pollRightDown = false;
            if (!down) return;
            if (!IsHit(localX / scale, localY / scale)) return;
            pollDragging = true;
            pollMoved = false;
            pollDownAt = point;
            pollDownAtScreen = point;
            pollDownWhen = DateTime.UtcNow;
            SendMouse("down", localX / scale, localY / scale, 1);
            return;
        }

        if (down)
        {
            if (Math.Abs(point.X - pollDownAt.X) + Math.Abs(point.Y - pollDownAt.Y) > 3) pollMoved = true;
            SendMouse("move", localX / scale, localY / scale, 1);
            return;
        }

        pollDragging = false;
        SendMouse("up", localX / scale, localY / scale, 0);
        var now = DateTime.UtcNow;
        var quick = (now - pollDownWhen).TotalMilliseconds < 400 && !pollMoved;
        var repeat = (now - pollLastUpWhen).TotalMilliseconds < 400 && Math.Abs(point.X - pollLastUpAt.X) + Math.Abs(point.Y - pollLastUpAt.Y) < 8;
        if (quick && repeat) SendMouse("dbl", localX / scale, localY / scale, 0);
        pollLastUpWhen = now;
        pollLastUpAt = point;
    }

    private void SendMouse(string kind, double x, double y, int buttons)
    {
        NativeMethods.Point32 cursor;
        NativeMethods.GetCursorPos(out cursor);
        var scale = UiScale;
        var script = "window.__petInput && window.__petInput('" + kind + "'," +
            Num(x) + "," + Num(y) + "," + Num(cursor.X / scale) + "," + Num(cursor.Y / scale) + "," + buttons + ",0)";
        web.CoreWebView2.ExecuteScriptAsync(script);
    }

    private static string Num(double value)
    {
        return value.ToString("0.##", System.Globalization.CultureInfo.InvariantCulture);
    }

    private void PushState()
    {
        if (!ready || !pageReady || web == null || web.CoreWebView2 == null) return;
        try
        {
            if (!File.Exists(statePath)) return;
            var hostJson = File.ReadAllText(statePath, Encoding.UTF8);
            if (hostJson.Length == 0) return;
            var payload = hostJson;
            var clientJson = clientStateJson;
            if (!string.IsNullOrEmpty(clientJson))
            {
                try
                {
                    var serializer = new JavaScriptSerializer();
                    var hostState = serializer.Deserialize<Dictionary<string, object>>(hostJson);
                    var clientState = serializer.Deserialize<Dictionary<string, object>>(clientJson);
                    var hostMode = hostState != null && hostState.ContainsKey("mode") ? Convert.ToString(hostState["mode"]) : "";
                    var clientMode = clientState != null && clientState.ContainsKey("mode") ? Convert.ToString(clientState["mode"]) : "";
                    if (hostMode == clientMode) payload = clientJson;
                }
                catch { }
            }
            if (payload == lastState) return;
            lastState = payload;
            web.CoreWebView2.ExecuteScriptAsync("window.__petState && window.__petState(" + payload + ")");
        }
        catch (IOException) { }
        catch (Exception error) { Log("state inject failed: " + error.Message); }
    }

    private void UpdateVisibility()
    {
        if (!ready) return;
        if (dshHandle == IntPtr.Zero) dshHandle = FindDshWindow();
        var foreground = NativeMethods.GetForegroundWindow();
        var minimized = dshHandle != IntPtr.Zero && NativeMethods.IsIconic(dshHandle);
        var shouldShow = petEnabled;
        if (Visible != shouldShow)
        {
            Visible = shouldShow;
            if (catcher != null) catcher.Visible = shouldShow;
        }
        if (shouldShow)
        {
            NativeMethods.HideTaskbar(Handle);
            NativeMethods.SetWindowPos(Handle, new IntPtr(-1), 0, 0, 0, 0, 0x0002 | 0x0001 | 0x0010 | 0x0040);
            if (catcher != null) catcher.TopMost = true;
        }
    }

    private IntPtr FindDshWindow()
    {
        try
        {
            var process = Process.GetProcessById(appPid);
            if (process.MainWindowHandle != IntPtr.Zero) return process.MainWindowHandle;
        }
        catch { }
        var names = new[] { "DeepSeek Harness", "DSH Desktop", "dsh-desktop" };
        for (var i = 0; i < names.Length; i++)
        {
            try
            {
                var processes = Process.GetProcessesByName(names[i]);
                for (var j = 0; j < processes.Length; j++)
                {
                    if (processes[j].MainWindowHandle != IntPtr.Zero) return processes[j].MainWindowHandle;
                }
            }
            catch { }
        }
        return IntPtr.Zero;
    }

    private void FocusHarness()
    {
        // The tray's "click" handler is DesktopTray.open -> focusPrimaryWindow,
        // which calls window.restore(), window.show() and window.focus(). A
        // native ShowWindow does not update Electron's BrowserWindow state, so
        // the renderer can keep showing a stale frame. Sending the same tray
        // callback into Electron is the exact path the user's tray click uses.
        TryFocusViaTray();
        var fresh = FindDshWindow();
        if (fresh != IntPtr.Zero) dshHandle = fresh;
        if (dshHandle == IntPtr.Zero) return;
        // Release a possibly stuck pet drag capture before handing input back.
        try { NativeMethods.ReleaseCapture(); } catch { }
        // Restore + show + foreground. SW_RESTORE unmaximizes as well as
        // restoring a minimized window, which is what makes the caption
        // controls reappear in the same way the tray double-click does.
        NativeMethods.ShowWindow(dshHandle, 9);
        NativeMethods.ShowWindow(dshHandle, 1);
        NativeMethods.SetWindowPos(dshHandle, IntPtr.Zero, 0, 0, 0, 0, 0x0002 | 0x0001 | 0x0040);
        var foreground = NativeMethods.GetForegroundWindow();
        uint foregroundThread = 0;
        uint targetThread = 0;
        if (foreground != IntPtr.Zero) NativeMethods.GetWindowThreadProcessId(foreground, out foregroundThread);
        NativeMethods.GetWindowThreadProcessId(dshHandle, out targetThread);
        var attached = foregroundThread != 0 && targetThread != 0 && foregroundThread != targetThread
            && NativeMethods.AttachThreadInput(foregroundThread, targetThread, true);
        try
        {
            NativeMethods.BringWindowToTop(dshHandle);
            NativeMethods.SetForegroundWindow(dshHandle);
            NativeMethods.SetFocus(dshHandle);
        }
        finally
        {
            if (attached) NativeMethods.AttachThreadInput(foregroundThread, targetThread, false);
        }
        Log("focus native hwnd=" + dshHandle.ToInt64());
    }

    private void TryFocusViaTray()
    {
        try
        {
            var host = FindNotifyIconHost(appPid);
            if (host == IntPtr.Zero) return;
            var id = FindTrayIconId(host);
            if (id == 0) return;
            // Electron's NotifyIconHostWindow uses WM_APP + 1; its lParam is
            // the raw mouse message, and DesktopTray listens to "click", which
            // is produced by WM_LBUTTONDOWN.
            NativeMethods.SendMessage(host, 0x8001, new IntPtr((int)id), new IntPtr(0x0201));
            Log("focus via tray uid=" + id);
        }
        catch (Exception error)
        {
            Log("tray focus failed: " + error.Message);
        }
    }

    private static IntPtr FindNotifyIconHost(int pid)
    {
        var found = IntPtr.Zero;
        try
        {
            NativeMethods.EnumWindows(delegate(IntPtr hWnd, IntPtr lParam)
            {
                uint owner;
                NativeMethods.GetWindowThreadProcessId(hWnd, out owner);
                if (owner != (uint)pid) return true;
                var name = new StringBuilder(256);
                NativeMethods.GetClassName(hWnd, name, name.Capacity);
                if (name.ToString() != "Electron_NotifyIconHostWindow") return true;
                found = hWnd;
                return false;
            }, IntPtr.Zero);
        }
        catch { }
        return found;
    }

    private static uint FindTrayIconId(IntPtr host)
    {
        for (uint id = 2; id <= 64; id++)
        {
            try
            {
                var identifier = new NativeMethods.NotifyIconIdentifier
                {
                    Size = (uint)Marshal.SizeOf(typeof(NativeMethods.NotifyIconIdentifier)),
                    Window = host,
                    Id = id,
                };
                NativeMethods.Rect32 rect;
                if (NativeMethods.Shell_NotifyIconGetRect(ref identifier, out rect) == 0)
                {
                    return id;
                }
            }
            catch { }
        }
        return 0;
    }

    private bool TryFocusViaDesktopInstance()
    {
        try
        {
            string executable = null;
            try
            {
                using (var app = Process.GetProcessById(appPid))
                {
                    var module = app.MainModule;
                    var path = module == null ? null : module.FileName;
                    if (!string.IsNullOrEmpty(path)
                        && string.Equals(Path.GetFileName(path), "DeepSeek Harness.exe", StringComparison.OrdinalIgnoreCase))
                    {
                        executable = path;
                    }
                }
            }
            catch { }
            if (string.IsNullOrEmpty(executable))
            {
                foreach (var name in new[] { "DeepSeek Harness", "DSH Desktop", "dsh-desktop" })
                {
                    try
                    {
                        foreach (var process in Process.GetProcessesByName(name))
                        {
                            using (process)
                            {
                                var module = process.MainModule;
                                var path = module == null ? null : module.FileName;
                                if (string.IsNullOrEmpty(path)) continue;
                                if (string.Equals(Path.GetFileName(path), "DeepSeek Harness.exe", StringComparison.OrdinalIgnoreCase))
                                {
                                    executable = path;
                                    break;
                                }
                            }
                        }
                    }
                    catch { }
                    if (!string.IsNullOrEmpty(executable)) break;
                }
            }
            if (string.IsNullOrEmpty(executable)) return false;

            var start = new ProcessStartInfo
            {
                FileName = executable,
                WorkingDirectory = Path.GetDirectoryName(executable) ?? string.Empty,
                UseShellExecute = true,
            };
            Process.Start(start);
            Log("focus via desktop second instance: " + executable);
            return true;
        }
        catch (Exception error)
        {
            Log("desktop second-instance focus failed: " + error.Message);
            return false;
        }
    }

    private void Park()
    {
        PlaceStageBottomRight();
    }

    private bool BubbleCurrentlyVisible()
    {
        return bubbleVisible
            || (rootCss.Width > stageCss.Width + 20)
            || (rootCss.Height > stageCss.Height + 20);
    }

    private void ShowPetMenu(Point screenPoint)
    {
        if (!petEnabled) return;
        if (petMenu == null)
        {
            petMenu = new ContextMenuStrip();
            petMenu.ShowImageMargin = false;
            petMenu.Font = new Font("Segoe UI", 9f, FontStyle.Regular, GraphicsUnit.Point);
        }
        petMenu.Items.Clear();

        var bubbleItem = new ToolStripMenuItem(BubbleCurrentlyVisible() ? "隐藏气泡" : "显示气泡");
        bubbleItem.Click += delegate { ToggleNativeBubble(); };
        petMenu.Items.Add(bubbleItem);

        var smallerItem = new ToolStripMenuItem("缩小");
        smallerItem.Click += delegate { AdjustNativeScale(-0.1); };
        petMenu.Items.Add(smallerItem);

        var largerItem = new ToolStripMenuItem("放大");
        largerItem.Click += delegate { AdjustNativeScale(0.1); };
        petMenu.Items.Add(largerItem);

        var focusItem = new ToolStripMenuItem("打开DSH桌面端");
        focusItem.Click += delegate { FocusHarness(); };
        petMenu.Items.Add(focusItem);

        var resetItem = new ToolStripMenuItem("重置位置");
        resetItem.Click += delegate { Park(); };
        petMenu.Items.Add(resetItem);

        // ContextMenuStrip normally clamps itself, but calculate the clamp
        // ourselves as well so the menu never starts off-screen on mixed-DPI
        // or multi-monitor desktops.
        var area = Screen.FromPoint(screenPoint).WorkingArea;
        var preferred = petMenu.GetPreferredSize(Size.Empty);
        var width = Math.Max(190, preferred.Width);
        var height = Math.Max(220, preferred.Height);
        var x = Math.Min(Math.Max(screenPoint.X, area.Left + 4), Math.Max(area.Left + 4, area.Right - width - 4));
        var y = Math.Min(Math.Max(screenPoint.Y, area.Top + 4), Math.Max(area.Top + 4, area.Bottom - height - 4));
        petMenu.Show(new Point(x, y));
        Log("native menu at " + x + "," + y + " bubble=" + BubbleCurrentlyVisible());
    }

    private void ToggleNativeBubble()
    {
        var next = !BubbleCurrentlyVisible();
        bubbleVisible = next;
        ExecutePetScript("window.__petSettings && window.__petSettings({bubble:" + (next ? "true" : "false") + "})");
        Log("native bubble=" + next);
    }

    private void AdjustNativeScale(double delta)
    {
        nativeScale = Math.Round(Math.Max(0.125, Math.Min(1.1, nativeScale + delta)) * 200) / 200;
        ExecutePetScript("window.__petSettings && window.__petSettings({scale:" + Num(nativeScale) + "})");
        PersistNativeSetting("scale", nativeScale);
        Log("native scale=" + nativeScale);
    }

    private void ExecutePetScript(string script)
    {
        try
        {
            if (pageReady && web != null && web.CoreWebView2 != null)
                web.CoreWebView2.ExecuteScriptAsync(script);
        }
        catch (Exception error)
        {
            Log("pet script failed: " + error.Message);
        }
    }

    private void PersistNativeSetting(string key, object value)
    {
        try
        {
            var serializer = new JavaScriptSerializer();
            Dictionary<string, object> data;
            if (File.Exists(settingsPath))
                data = serializer.Deserialize<Dictionary<string, object>>(File.ReadAllText(settingsPath));
            else
                data = new Dictionary<string, object>();
            if (data == null) data = new Dictionary<string, object>();
            data[key] = value;
            File.WriteAllText(settingsPath, serializer.Serialize(data));
        }
        catch (Exception error)
        {
            Log("persist setting failed: " + error.Message);
        }
    }

    private void CheckParent()
    {
        try
        {
            Process.GetProcessById(hostPid);
        }
        catch
        {
            Log("host gone, closing");
            Close();
        }
    }

    private Point ClampToScreen(Point point)
    {
        // Keep the whale's horizontal position free to reach either edge; the
        // bubble flips horizontally instead of pushing the whale inward. On
        // the vertical axis use the whole root so a bubble above/below the
        // whale cannot be clipped by the top or bottom edge. Bounds (not
        // WorkingArea) includes the taskbar and full top.
        var area = Screen.FromPoint(Cursor.Position).Bounds;
        var scale = UiScale;
        var margin = (int)Math.Round(2 * scale);
        var stageLeft = stageCss.X * scale;
        var stageWidth = stageCss.Width * scale;
        var rootTop = rootCss.Y * scale;
        var rootHeight = rootCss.Height * scale;
        var minX = (int)Math.Round(area.Left + margin - stageLeft);
        var maxX = (int)Math.Round(area.Right - margin - stageLeft - stageWidth);
        var minY = (int)Math.Round(area.Top + margin - rootTop);
        var maxY = (int)Math.Round(area.Bottom - margin - rootTop - rootHeight);
        if (maxX < minX) { minX = maxX = (int)Math.Round((area.Left + area.Right - stageWidth) / 2.0 - stageLeft); }
        if (maxY < minY) { minY = maxY = (int)Math.Round((area.Top + area.Bottom - rootHeight) / 2.0 - rootTop); }
        var left = Math.Min(Math.Max(point.X, minX), maxX);
        var top = Math.Min(Math.Max(point.Y, minY), maxY);
        return new Point(left, top);
    }

    private void MaybeFlipBubbleSide()
    {
        if (!bubbleVisible) return;
        if (preferredBubbleSide != "left" && preferredBubbleSide != "right") return;

        var area = Screen.FromHandle(IsHandleCreated ? Handle : IntPtr.Zero).Bounds;
        var scale = UiScale;
        var stageLeft = Location.X + (int)Math.Round(stageCss.X * scale);
        var stageRight = stageLeft + (int)Math.Round(stageCss.Width * scale);
        var bubbleWidth = Math.Max(0, (rootCss.Width - stageCss.Width) * scale);
        if (bubbleWidth <= 0) return;

        var margin = (int)Math.Round(8 * scale);
        var leftFits = stageLeft - area.Left >= bubbleWidth + margin;
        var rightFits = area.Right - stageRight >= bubbleWidth + margin;
        var wanted = preferredBubbleSide;
        if (preferredBubbleSide == "left")
        {
            if (!leftFits && rightFits) wanted = "right";
        }
        else if (!rightFits && leftFits)
        {
            wanted = "left";
        }
        if (wanted == effectiveBubbleSide) return;

        effectiveBubbleSide = wanted;
        if (pageReady && web != null && web.CoreWebView2 != null)
        {
            web.CoreWebView2.ExecuteScriptAsync(
                "window.__petSettings && window.__petSettings({bubbleSide:'" + wanted + "'})");
        }
    }

    private Rectangle TargetWorkArea()
    {
        if (dshHandle == IntPtr.Zero) dshHandle = FindDshWindow();
        if (dshHandle != IntPtr.Zero)
        {
            try { return Screen.FromHandle(dshHandle).WorkingArea; } catch { }
        }
        return Screen.PrimaryScreen.WorkingArea;
    }

    private void PlaceStageBottomRight()
    {
        var area = TargetWorkArea();
        var scale = UiScale;
        var margin = (int)Math.Round(24 * scale);
        var left = area.Right - margin - (int)Math.Round((stageCss.X + stageCss.Width) * scale);
        var top = area.Bottom - margin - (int)Math.Round((stageCss.Y + stageCss.Height) * scale);
        Location = ClampToScreen(new Point(left, top));
        SavePosition();
    }

    private void ApplySavedPosition()
    {
        var area = TargetWorkArea();
        Left = area.Right - Width - 24;
        Top = Math.Max(area.Top, area.Bottom - Height - 24);
        try
        {
            if (!File.Exists(positionPath)) return;
            var data = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(File.ReadAllText(positionPath));
            var left = Convert.ToInt32(data["left"]);
            var top = Convert.ToInt32(data["top"]);
            var clamped = ClampToScreen(new Point(left, top));
            Left = clamped.X;
            Top = clamped.Y;
        }
        catch { }
    }

    private void SavePosition()
    {
        try
        {
            var data = new Dictionary<string, object> { { "left", Left }, { "top", Top } };
            File.WriteAllText(positionPath, new JavaScriptSerializer().Serialize(data));
        }
        catch (Exception error) { Log("position save failed: " + error.Message); }
    }

    private void StartSettingsServer()
    {
        try
        {
            settingsListener = new TcpListener(IPAddress.Loopback, 47834);
            settingsListener.Start();
            settingsThread = new Thread(SettingsLoop);
            settingsThread.IsBackground = true;
            settingsThread.Start();
            Log("settings server on 127.0.0.1:47834");
        }
        catch (Exception error)
        {
            Log("settings server failed: " + error.Message);
        }
    }

    private void SettingsLoop()
    {
        while (!settingsStopped)
        {
            try
            {
                var client = settingsListener.AcceptTcpClient();
                ThreadPool.QueueUserWorkItem(HandleSettingsClient, client);
            }
            catch
            {
                break;
            }
        }
    }

    private void HandleSettingsClient(object state)
    {
        var client = state as TcpClient;
        if (client == null) return;
        try
        {
            using (client)
            using (var stream = client.GetStream())
            {
                var header = new StringBuilder();
                var bytes = new List<byte>();
                var buffer = new byte[1024];
                while (bytes.Count < 16384)
                {
                    var read = stream.Read(buffer, 0, buffer.Length);
                    if (read <= 0) break;
                    for (var i = 0; i < read; i++) bytes.Add(buffer[i]);
                    header.Append(Encoding.UTF8.GetString(buffer, 0, read));
                    if (header.ToString().Contains("\r\n\r\n")) break;
                }
                var headerText = Encoding.UTF8.GetString(bytes.ToArray());
                var headerEnd = headerText.IndexOf("\r\n\r\n", StringComparison.Ordinal);
                if (headerEnd < 0) { Respond(stream, 400, "{}"); return; }
                var head = headerText.Substring(0, headerEnd);
                var bodyStart = headerEnd + 4;
                var lines = head.Split(new[] { "\r\n" }, StringSplitOptions.None);
                var requestLine = lines.Length > 0 ? lines[0].Split(' ') : new string[0];
                var method = requestLine.Length > 0 ? requestLine[0] : "";
                var path = requestLine.Length > 1 ? requestLine[1] : "";
                var contentLength = 0;
                for (var i = 1; i < lines.Length; i++)
                {
                    if (lines[i].StartsWith("Content-Length:", StringComparison.OrdinalIgnoreCase))
                    {
                        int.TryParse(lines[i].Substring(15).Trim(), out contentLength);
                    }
                }
                var bodyBytes = new List<byte>();
                for (var i = bodyStart; i < bytes.Count; i++) bodyBytes.Add(bytes[i]);
                while (bodyBytes.Count < contentLength)
                {
                    var read = stream.Read(buffer, 0, Math.Min(buffer.Length, contentLength - bodyBytes.Count));
                    if (read <= 0) break;
                    for (var i = 0; i < read; i++) bodyBytes.Add(buffer[i]);
                }
                var body = Encoding.UTF8.GetString(bodyBytes.ToArray());
                if (string.Equals(method, "OPTIONS", StringComparison.OrdinalIgnoreCase))
                {
                    Respond(stream, 204, "");
                    return;
                }
                if (path.StartsWith("/state", StringComparison.OrdinalIgnoreCase) && string.Equals(method, "POST", StringComparison.OrdinalIgnoreCase))
                {
                    var serializer = new JavaScriptSerializer();
                    var incoming = serializer.Deserialize<Dictionary<string, object>>(body);
                    var safe = new Dictionary<string, object>();
                    if (incoming != null)
                    {
                        if (incoming.ContainsKey("mode")) safe["mode"] = Convert.ToString(incoming["mode"]);
                        if (incoming.ContainsKey("title")) safe["title"] = Convert.ToString(incoming["title"]);
                        if (incoming.ContainsKey("body")) safe["body"] = Convert.ToString(incoming["body"]);
                    }
                    var stateJson = serializer.Serialize(safe);
                    clientStateJson = stateJson;
                    Log("client state " + stateJson.Substring(0, Math.Min(240, stateJson.Length)));
                    if (IsHandleCreated) BeginInvoke(new Action(() =>
                    {
                        if (web != null && web.CoreWebView2 != null && pageReady)
                        {
                            lastState = stateJson;
                            web.CoreWebView2.ExecuteScriptAsync("window.__petState && window.__petState(" + stateJson + ")");
                        }
                    }));
                    Respond(stream, 200, "{}");
                    return;
                }
                if (path.StartsWith("/settings", StringComparison.OrdinalIgnoreCase) && string.Equals(method, "POST", StringComparison.OrdinalIgnoreCase))
                {
                    var serializer = new JavaScriptSerializer();
                    var incoming = serializer.Deserialize<Dictionary<string, object>>(body);
                    var safe = new Dictionary<string, object>();
                    if (incoming != null)
                    {
                        if (incoming.ContainsKey("bubbleSide"))
                        {
                            var side = Convert.ToString(incoming["bubbleSide"]);
                            if (side == "left" || side == "right" || side == "up" || side == "down") safe["bubbleSide"] = side;
                        }
                        if (incoming.ContainsKey("scale"))
                        {
                            var scale = Convert.ToDouble(incoming["scale"]);
                            safe["scale"] = Math.Min(1.1, Math.Max(0.125, scale));
                        }
                        if (incoming.ContainsKey("opacity"))
                        {
                            var opacity = Convert.ToDouble(incoming["opacity"]);
                            safe["opacity"] = Math.Min(1.0, Math.Max(0.15, opacity));
                        }
                        if (incoming.ContainsKey("bubble")) safe["bubble"] = Convert.ToBoolean(incoming["bubble"]);
                        if (incoming.ContainsKey("bubbleDefault")) safe["bubbleDefault"] = Convert.ToBoolean(incoming["bubbleDefault"]);
                        if (incoming.ContainsKey("enabled")) safe["enabled"] = Convert.ToBoolean(incoming["enabled"]);
                    }
                    File.WriteAllText(settingsPath, serializer.Serialize(safe));
                    var enabled = !safe.ContainsKey("enabled") || Convert.ToBoolean(safe["enabled"]);
                    if (safe.ContainsKey("bubbleSide"))
                    {
                        preferredBubbleSide = Convert.ToString(safe["bubbleSide"]);
                        effectiveBubbleSide = preferredBubbleSide;
                    }
                    if (safe.ContainsKey("bubble")) bubbleVisible = Convert.ToBoolean(safe["bubble"]);
                    if (IsHandleCreated) BeginInvoke(new Action(() => { petEnabled = enabled; ApplyEnabled(); PushSettings(); }));
                    Respond(stream, 200, "{}");
                    return;
                }
                if (path.StartsWith("/settings", StringComparison.OrdinalIgnoreCase) && string.Equals(method, "GET", StringComparison.OrdinalIgnoreCase))
                {
                    var json = File.Exists(settingsPath) ? File.ReadAllText(settingsPath) : "{\"bubbleSide\":\"left\",\"scale\":0.335,\"opacity\":1,\"bubble\":false,\"bubbleDefault\":false,\"enabled\":true}";
                    Respond(stream, 200, json);
                    return;
                }
                Respond(stream, 404, "{}");
            }
        }
        catch (Exception error)
        {
            Log("settings request failed: " + error.Message);
        }
    }

    private static void Respond(NetworkStream stream, int status, string body)
    {
        try
        {
            var reason = status == 200 ? "OK" : status == 204 ? "No Content" : status == 400 ? "Bad Request" : "Not Found";
            var payload = Encoding.UTF8.GetBytes(body ?? "");
            var header = "HTTP/1.1 " + status + " " + reason + "\r\n" +
                "Access-Control-Allow-Origin: *\r\n" +
                "Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n" +
                "Access-Control-Allow-Headers: Content-Type\r\n" +
                "Access-Control-Allow-Private-Network: true\r\n" +
                "Content-Type: application/json\r\n" +
                "Content-Length: " + payload.Length + "\r\n" +
                "Connection: close\r\n\r\n";
            var headerBytes = Encoding.UTF8.GetBytes(header);
            stream.Write(headerBytes, 0, headerBytes.Length);
            if (payload.Length > 0) stream.Write(payload, 0, payload.Length);
            stream.Flush();
        }
        catch { }
    }

    private void LoadPetEnabled()
    {
        try
        {
            if (!File.Exists(settingsPath)) return;
            var data = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(File.ReadAllText(settingsPath));
            if (data != null && data.ContainsKey("enabled")) petEnabled = Convert.ToBoolean(data["enabled"]);
        }
        catch { }
    }

    private void LoadBubbleSettings()
    {
        try
        {
            var serializer = new JavaScriptSerializer();
            Dictionary<string, object> data;
            if (File.Exists(settingsPath))
            {
                data = serializer.Deserialize<Dictionary<string, object>>(File.ReadAllText(settingsPath));
            }
            else
            {
                data = new Dictionary<string, object>();
            }
            if (data == null) data = new Dictionary<string, object>();

            // The bubble is a transient runtime toggle. A helper launch must
            // start from the configured default, and an old settings file that
            // predates bubbleDefault must not restore its previous bubble.
            var hasDefault = data.ContainsKey("bubbleDefault");
            if (!hasDefault)
            {
                data["bubbleDefault"] = false;
                data["bubble"] = false;
            }
            else
            {
                data["bubble"] = Convert.ToBoolean(data["bubbleDefault"]);
            }
            if (!data.ContainsKey("bubbleSide")) data["bubbleSide"] = "left";
            if (!data.ContainsKey("scale")) data["scale"] = 0.335;
            if (!data.ContainsKey("opacity")) data["opacity"] = 1.0;
            if (!data.ContainsKey("enabled")) data["enabled"] = true;
            File.WriteAllText(settingsPath, serializer.Serialize(data));

            if (data.ContainsKey("bubbleSide"))
            {
                var side = Convert.ToString(data["bubbleSide"]);
                if (side == "left" || side == "right" || side == "up" || side == "down") preferredBubbleSide = side;
            }
            if (data.ContainsKey("bubble")) bubbleVisible = Convert.ToBoolean(data["bubble"]);
            if (data.ContainsKey("scale")) nativeScale = Math.Min(1.1, Math.Max(0.125, Convert.ToDouble(data["scale"])));
            if (data.ContainsKey("opacity")) petOpacity = Math.Min(1.0, Math.Max(0.15, Convert.ToDouble(data["opacity"])));
            effectiveBubbleSide = preferredBubbleSide;
        }
        catch (Exception error)
        {
            Log("bubble settings load failed: " + error.Message);
        }
    }

    private void ApplyEnabled()
    {
        if (catcher != null) catcher.Visible = petEnabled;
        Visible = petEnabled;
        if (petEnabled)
        {
            NativeMethods.HideTaskbar(Handle);
            NativeMethods.SetWindowPos(Handle, new IntPtr(-1), 0, 0, 0, 0, 0x0002 | 0x0001 | 0x0010 | 0x0040);
            if (catcher != null) catcher.TopMost = true;
        }
    }

    private void PushSettings()
    {
        if (!ready || !pageReady || web == null || web.CoreWebView2 == null) return;
        try
        {
            var json = File.Exists(settingsPath)
                ? File.ReadAllText(settingsPath)
                : "{\"bubbleSide\":\"left\",\"scale\":0.335,\"opacity\":1,\"bubble\":false,\"bubbleDefault\":false,\"enabled\":true}";
            try
            {
                var data = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(json);
                if (data != null)
                {
                    if (data.ContainsKey("enabled")) petEnabled = Convert.ToBoolean(data["enabled"]);
                    if (data.ContainsKey("bubbleSide"))
                    {
                        var side = Convert.ToString(data["bubbleSide"]);
                        if (side == "left" || side == "right" || side == "up" || side == "down") preferredBubbleSide = side;
                    }
                    if (data.ContainsKey("bubble")) bubbleVisible = Convert.ToBoolean(data["bubble"]);
                    if (data.ContainsKey("scale")) nativeScale = Math.Min(1.1, Math.Max(0.125, Convert.ToDouble(data["scale"])));
                    if (data.ContainsKey("opacity")) petOpacity = Math.Min(1.0, Math.Max(0.15, Convert.ToDouble(data["opacity"])));
                }
            }
            catch { }
            web.CoreWebView2.ExecuteScriptAsync("window.__petSettings && window.__petSettings(" + json + ")");
            ApplyEnabled();
        }
        catch (Exception error)
        {
            Log("settings inject failed: " + error.Message);
        }
    }

    protected override void OnShown(EventArgs e)
    {
        base.OnShown(e);
        // The pet form itself is a transparent 560x520 surface. Without
        // WS_EX_TRANSPARENT it still swallows clicks over that whole rectangle
        // in some Windows/WebView2 combinations, making the DSH window behind
        // it look unclickable. The separate shaped ClickCatcher is the only
        // part that must receive input.
        NativeMethods.SetTransparent(Handle, true);
        NativeMethods.HideTaskbar(Handle);
        if (catcher != null)
        {
            catcher.BringToFront();
            catcher.TopMost = true;
        }
        Log("shown handle=" + Handle.ToInt64() + " visible=" + NativeMethods.IsWindowVisible(Handle));
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing)
        {
            settingsStopped = true;
            if (settingsListener != null) { try { settingsListener.Stop(); } catch { } settingsListener = null; }
            stateTimer.Dispose(); visibilityTimer.Dispose(); parentTimer.Dispose(); saveTimer.Dispose(); inputTimer.Dispose();
            if (catcher != null) catcher.Dispose();
        }
        base.Dispose(disposing);
    }

    private const string BridgeScript = @"
(function () {
  const post = function (message) {
    try { window.chrome.webview.postMessage(message); } catch (error) { }
  };
  window.pet = {
    drag: function (delta) { post({ type: 'drag', dx: delta && delta.dx || 0, dy: delta && delta.dy || 0 }); },
    park: function () { post({ type: 'park' }); },
    focusHarness: function () { post({ type: 'focus' }); },
    hitbox: function (payload) { post({ type: 'hitbox', rects: payload && payload.rects || [], root: payload && payload.root || null, stage: payload && payload.stage || null }); },
    onState: function (callback) { window.__petState = callback; }
  };
})();
";
}

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        // The embedded manifest alone was not enough under this Windows setup;
        // without this the form is DPI-virtualized to half size and blurry.
        try { NativeMethods.SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { }
        try { NativeMethods.SetProcessDPIAware(); } catch { }
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new PetForm());
    }
}
