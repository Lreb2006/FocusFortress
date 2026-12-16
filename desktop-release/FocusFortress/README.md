# FocusFortress 2.2.1

Windows 桌面程序。面板、等待窗和倒计时浮条均为独立的无标题栏窗口，使用系统 WebView2 运行时。打开面板无需启动浏览器，也无需安装 Python。浏览器扩展只用于网页拦截。

## 使用

1. 运行 FocusFortress-Setup.exe，为当前用户安装。安装结束后从开始菜单打开 FocusFortress。点击窗口右上角的关闭按钮会保留托盘和门禁。单击托盘图标、选择「打开面板」或再次从开始菜单启动，都可以打开同一个窗口。
2. 点右上角菜单，打开「名单」。先选「学习网站」「娱乐网站」或「受控软件」，再点「添加条目」。网站可按名称、别名或域名搜索，多选后点「添加所选」。网站默认包含子域名，可在编辑里改成仅该域名。已有规则会标出来，想换组先从原名单移除。软件默认扫描个人和公共桌面，可切到「运行中」，也可手填程序路径。Codex、Cursor、哔哩哔哩等在初始名单里。要保留某个工具随开随用，就将它移出名单。
3. 在「设置」点「添加扩展」，选择 Edge 或 Chrome。复制管理页地址至浏览器地址栏并回车，开启开发人员模式，选择加载解压缩的扩展。复制引导显示的目录路径，在文件夹选择窗口粘贴并确认。首次加载后刷新普通网页，看到对应浏览器已连接即可。每个浏览器配置需要分别安装一次。
4. 在「设置」里修改开关后点击「保存设置」。若主页显示「已暂停」，先点击「恢复限制」。选择「作息」打开手动学习模式，访问 B 站，确认出现等待页。按 Esc 取消，再查看「记录」，取消不会新增用时。验证结束可关闭手动开关，固定时段仍照常生效。需要放行常用网站时，在「名单」添加域名，可选择是否包含子域名。
5. 要退出时用托盘菜单或面板的「退出程序」。要卸载时，在 Windows 设置的「已安装的应用」中卸载 FocusFortress，再在各浏览器移除扩展。卸载可选择是否保留个人记录。再次安装前需要先卸载旧版本。

## 面板

右上角半圆图标切换主题。主题与名单一起保存在本机。升级后，在浏览器扩展管理页重新加载已安装的扩展并刷新已有标签，即可使用新版等待界面。在「设置」的「网页限制」旁查看连接状态。首次连接时先用启用扩展的浏览器打开普通网页。

「申请娱乐」可打开已列入名单的网站或切换到已经运行的受控软件。桌面快捷方式只读取本地程序路径，不会被执行。若快捷方式指向启动器而非软件主窗口，改用「运行中」选择实际程序。取消申请不扣时，确认使用后可在浮条、面板或浏览器内提前结束。

## 实际规则

| 项目 | 学习 | 休息 |
|:--|:--|:--|
| 网站 | 学习名单直接打开，其他普通网站要申请 | 只拦娱乐名单，可开启全天白名单 |
| 软件 | 切到受控主窗口时收起并询问 | 使用相同的软件名单 |
| 等待 | 5 分钟，切走重计 | 15 秒，允许切换 |
| 单次使用 | 最多 10 分钟 | 最多 20 分钟 |

固定时段为 08:30 至 12:00、14:00 至 17:30、19:00 至 22:30。手动开关不设时长。番茄 ToDo 联动默认关闭，开启后只读取本机客户端近期计时状态，不创建番茄钟。识别不到状态时按固定作息和手动开关判断。

网页和软件合计每天 60 分钟，凌晨 04:00 重置。等待和取消不扣时，选定时长放行后才开始扣时。切到其他窗口时许可继续计时。主动提前结束、到期、关掉目标或离开获准的网站才结算。一次只给一个目标授权，可以提前结束再换另一个。修改名单、作息或上限后立即生效，已经用掉的时间仍保留。

娱乐网页到期只关闭获准且仍然匹配的标签。其他资料页在学习状态下重新遮住，保留原页面。已知娱乐软件和游戏平台收到正常的关闭请求，可能缩到托盘或弹出确认。开发工具和游戏只提醒保存。后台进程不主动启动或结束。

## 范围与数据

扩展处理已授权的 Chrome 和 Edge 普通网页，等待期间覆盖顶层页面，暂停该页面中的原生音视频。没有接管网络请求，网页资源仍可能加载。浏览器内部页、本机回环地址、扩展无权访问的页面及未启用扩展的配置不受管理。桌面端退出或连接中断时解除网页拦截。

桌面端按当前用户的前台主窗口判断，软件可以先启动，随后窗口被收起。等待窗若没有焦点，点击等待窗即可开始。后台服务、系统对话框、其他用户的窗口不处理。程序不是开机前的系统封锁，托盘可以暂停、退出，登录自启默认关闭。

配置和记录位于 `%LOCALAPPDATA%\FocusFortress\focus.db`。记录保存获准的域名或软件名、开始时间和已用时长，面板展示最近 250 条。程序只监听本机回环地址。浏览器侧通过 Native Messaging 使用单独的通信程序，通信程序不启动桌面端。不要分享运行中的 run.json，其中有本次本机连接凭据。程序异常时可查看同目录的 errors.log。

网页没有出现等待页时，先确认托盘正在运行且未暂停，再确认扩展装在当前浏览器配置中，已获网站访问权，网页限制已开启。切回目标标签或刷新一次。休息时没进娱乐名单的网站默认直接打开。若窗口没被拦截，先确认「软件限制」开启，再从窗口添加该客户端实际路径。

## 开发与复验

使用 Windows 11 x64、Python 3.12、Node.js、VS 2022 Community 的桌面 C++ 工具和 Windows SDK，以及系统 .NET Framework 编译器。解压源码后在 desktop-release\FocusFortress 目录运行。请保留上两级目录的界面源文件、字体和 WebView2 SDK 文件。编译会更新上一级的 dist\FocusFortress 并生成安装包。

```powershell
py -3.12 -m venv ..\buildenv
..\buildenv\Scripts\python.exe -m pip install -r requirements.txt
..\buildenv\Scripts\python.exe -B build.py
..\buildenv\Scripts\python.exe -B -m unittest discover -s tests
..\buildenv\Scripts\python.exe -B tests\window_real.py
py -3.12 -B setup\build.py --test-bundle
```

正式界面由 `ff-build.cjs --live` 打包，`window-preview/window.cpp` 承载窗口，`live_panel.py` 和 `desktop.py` 连接引擎。面板加载失败时会重试一次，仍失败则由托盘通知。源码调试可用独立数据目录，例如 `..\buildenv\Scripts\python.exe -B main.py --headless --data-dir ..\testdata`，不启动托盘、窗口管理或读番茄客户端。

网页测试需要 Node.js、playwright-core 和本机 Chrome 与 Edge。实际扩展测试只在没有同名本机通信注册时运行，创建临时浏览器配置和当前用户临时通信注册，测试结束后撤销。桌面测试会显示专用的 WinForms 测试窗口，名单仅包含临时目录里的两个程序。建议在安装前、桌面已解锁时分别运行。

```powershell
npm install --no-save playwright-core@1.66.0
node tests/renderer.cjs ..\buildenv\Scripts\python.exe
node --test tests/extension.cjs tests/extension-ui.cjs tests/packaged.cjs
..\buildenv\Scripts\python.exe -B tests/desktop_real.py
..\buildenv\Scripts\python.exe -B tests/desktop_real.py --packaged
py -3.12 -B tests/browser_real.py --live
py -3.12 -B tests/browser_real.py --only chrome --live --natural
py -3.12 -B tests/browser_real.py --only chrome --live --fullwait --capture
```

网页测试默认用本地内容，`--live` 使用未登录的真实 B 站首页；白名单、表单和视频测试使用受控内容。普通实测压缩等待参数，`--natural` 让一分钟许可自然走完，`--fullwait` 使用实际五分钟等待并在最后一秒切走。`--capture` 保存浏览器实测截图到源码上一级。

通信协议参考：[Chrome Native Messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) 和 [Edge Native Messaging](https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/native-messaging)。
