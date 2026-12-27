# FocusFortress 2.4.7

Windows 桌面程序。面板、等待窗和倒计时浮条均为独立的无标题栏窗口，使用系统 WebView2 运行时。打开面板无需启动浏览器，也无需安装 Python。浏览器扩展只用于网页拦截。

## 使用

1. 运行 FocusFortress-Setup.exe，为当前用户安装。默认勾选「创建桌面快捷方式」，取消后仍可从开始菜单打开 FocusFortress。点击窗口右上角的关闭按钮会保留托盘和门禁。单击托盘图标、选择「打开面板」或再次启动，都可以打开同一个窗口。
2. 打开「名单」，先选网站或软件，再选黑名单或白名单。点击「添加条目」，可搜索和多选网站，或从桌面快捷方式、运行中的窗口选取软件，也可手动输入域名或程序路径。网站默认包含子域名，可修改。软件快捷方式仅用于读取路径，不执行。若它指向启动器，请从「运行中」选择实际程序。
3. 在「设置」点「添加扩展」，选择 Edge 或 Chrome。复制管理页地址至浏览器地址栏并回车，开启开发人员模式，选择加载解压缩的扩展。复制引导显示的目录路径，在文件夹选择窗口粘贴并确认。首次加载后刷新普通网页，看到对应浏览器已连接即可。每个浏览器配置需要分别安装一次。
4. 在「设置」分别选好四组限制模式后点击「保存设置」。问号支持悬停、键盘聚焦或点击。若主页显示「已暂停」，先点击「恢复限制」。测试网站黑名单时，先把想限制的网站加入黑名单，再从「作息」打开手动学习，访问该网站。按 Esc 取消，不扣时间。左上角标志可返回首页。
5. 要退出时用托盘菜单或面板的「退出程序」。要卸载时，在 Windows 设置的「已安装的应用」中卸载 FocusFortress，再在各浏览器移除扩展。卸载可选择是否保留个人记录。

## 版本更新

v2.4.7 新增「不限时」选项。升级保留原来的暂停时长和正在进行的倒计时，默认不启用「不限时」。

从 v2.3.1 或更早版本升级，直接运行新版安装包并确认更新，无需先卸载。安装包仅替换程序文件，保留名单、主题、作息、记录、快捷方式和开机启动设置。

从 v2.4.0 开始，安装版打开面板时自动检查 GitHub 最新正式版，面板保持打开时每六小时检查一次。可在首页弹框选「稍后」，本次运行不再提醒同一版本。在「设置」中可随时查看更新。「下载更新」完成后，点击「安装并重启」。等待或娱乐计时期间暂不安装。升级后若浏览器仍在运行旧版扩展，请到扩展管理页重新加载并刷新网页。

升级时保留一份临时备份，文件替换失败会回退。升级成功后自动清理备份和不再使用的旧组件，程序重新启动时清理应用内下载的安装包。不会删除用户自行下载的安装包或手动修改的旧组件。

## 设置和名单

学习和休息各有独立的网站模式和软件模式。右上角半圆图标可切换主题。切换模式不会删除名单。

![选择名单](../../docs/lists.png)

| 模式 | 放行规则 |
| --- | --- |
| 不限制 | 全部直接使用，不等待，不扣费 |
| 黑名单 | 仅名单内需要申请，其他直接使用 |
| 白名单 | 仅名单内直接使用，其他需要申请 |

首次使用时四份名单均为空。学习时段默认使用黑名单，添加前不会拦截任何网站或软件。休息时段默认不限制。保留数据升级会沿用原有名单，包括旧版已写入的预设，可在「名单」中编辑或删除。

两种时段使用相同的四份名单。网站只匹配当前选中的名单和子域选项。软件按名称、路径或应用包识别。软件白名单为空时，开启前会提醒先添加应用。程序自身、必要系统窗口、任务管理器及浏览器主窗口不参与软件拦截。网页由已连接的扩展处理。

升级旧版后，原「学习网站」成为网站白名单，「娱乐网站」成为网站黑名单，「受控软件」成为软件黑名单，软件白名单初始为空。原先启用的网站限制沿用学习白名单，软件限制沿用学习黑名单，关闭的限制保持关闭。休息时默认不限制，旧版已开启全天网站白名单且开启网页限制时，休息仍使用网站白名单。升级后可在浏览器扩展管理页重新加载扩展并刷新网页。

## 暂停限制

在首页或托盘菜单点击「暂停限制」，网站和软件暂时放行，不消耗娱乐额度。点击「恢复限制」即可按当前时段的规则重新检查已打开的网页和软件。

在「设置」左侧的「暂停时长」选择一种方式，点击「保存设置」：

- 定时暂停：默认 5 分钟，可填写 1 至 1440 之间的整数分钟。首页显示倒计时，到时自动恢复。
- 不限时：打开「不限时」开关后，暂停会一直保持到手动恢复。开关本身不会启动暂停。

两种暂停都能在关闭面板或重启程序后保留。暂停期间修改设置会立即生效。关闭「不限时」时沿用上次的分钟数，从最初点击暂停时算起，已超时则立即恢复。

## 申请娱乐

直接打开受限目标，或从首页「申请娱乐」选择常用目标。当网站和软件均不限制时，首页隐藏申请入口。进入不限制的时段，等待窗自动解除，使用中的目标停止计费并保留原页面或窗口。

| 默认计时 | 学习 | 休息时主动开启限制后 |
| --- | --- | --- |
| 等待 | 5 分钟，切走重计 | 15 秒，允许切换 |
| 单次使用 | 最多 10 分钟 | 最多 20 分钟 |

固定时段为 08:30 至 12:00、14:00 至 17:30、19:00 至 22:30。手动开关不设时长。番茄 ToDo 联动默认关闭，开启后只读取本机客户端近期计时状态，不创建番茄钟。暂停限制时仍显示专注状态，不拦截、不扣时。关闭联动才会停止读取。识别不到状态时按固定作息和手动开关判断。

番茄 ToDo 最小化后可能暂停写入计时状态。若超过 35 秒没有新数据，仅在原客户端仍最小化且最近一次倒计时有明确剩余秒数时，按该时间推算到期。收到暂停或结束信号、客户端退出或到期都会停止推算。正计时不推算。

网页和软件合计每天 60 分钟，凌晨 04:00 重置。等待和取消不扣时，选定时长放行后才开始扣时。切到其他窗口时许可继续计时。主动提前结束、到期、关掉目标或离开获准的网站才结算。一次只给一个目标授权，可以提前结束再换另一个。修改名单、作息或上限后立即生效，已经用掉的时间仍保留。

网站黑名单中的网页在黑名单模式下到期只关闭获准且仍然匹配的标签。其他资料页在学习状态下重新遮住，保留原页面。已知娱乐软件和游戏平台收到正常的关闭请求，可能缩到托盘或弹出确认。开发工具和游戏只提醒保存。后台进程不主动启动或结束。

## 范围与数据

扩展处理已授权的 Chrome 和 Edge 普通网页，等待期间覆盖顶层页面，暂停该页面中的原生音视频。没有接管网络请求，网页资源仍可能加载。浏览器内部页、本机回环地址、扩展无权访问的页面及未启用扩展的配置不受管理。

通信短暂中断时扩展会尝试重连。距上次有效通信不超过 8 秒，原扩展会话的同一标签仍符合原规则时，继续使用原许可，不延长截止时间。其他标签不共享许可。已过期、已结算的许可不会恢复。桌面端退出或长时间失联后，重新启动时可切回目标标签或刷新一次。网页和桌面倒计时根据截止时间显示，放行与计费仍由桌面端决定。

桌面端按当前用户的前台主窗口判断，软件可以先启动，随后窗口被收起。等待窗若没有焦点，点击等待窗即可开始。后台服务、系统对话框、其他用户的窗口不处理。程序不是开机前的系统封锁，托盘可以暂停、退出，登录自启默认关闭。

配置和记录位于 `%LOCALAPPDATA%\FocusFortress\focus.db`。记录保存获准的域名或软件名、开始时间和已用时长，面板展示最近 250 条。程序只监听本机回环地址。浏览器侧通过 Native Messaging 使用单独的通信程序，通信程序不启动桌面端。不要分享运行中的 run.json，其中有本次本机连接凭据。程序异常时可查看同目录的 errors.log。

网页没有出现等待页时，先确认托盘正在运行且未暂停，再确认扩展装在当前浏览器配置中，已获网站访问权，当前时段的网站模式已启用。切回目标标签或刷新一次。休息时默认直接放行。软件未按预期拦截时，检查当前时段的软件模式及对应名单中的实际程序路径。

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

发布前同步修改 `version.py` 和 `extension/manifest.json` 中的版本，在 `version.py` 填写本次变更。构建会生成带有版本、更新说明、安装包大小与 SHA256 的 `update.json`。请将其与同次构建的 `FocusFortress-Setup.exe` 一起作为 GitHub 正式版附件发布，标签用 `v` 加版本号。

正式界面由 `ff-build.cjs --live` 打包，`window-preview/window.cpp` 承载窗口，`live_panel.py` 和 `desktop.py` 连接引擎。面板加载失败时会重试一次，仍失败则由托盘通知。源码调试可用独立数据目录，例如 `..\buildenv\Scripts\python.exe -B main.py --headless --data-dir ..\testdata`，不启动托盘、窗口管理或读番茄客户端。

网页测试需要 Node.js、playwright-core 和本机 Chrome 与 Edge。默认扩展测试只在没有同名本机通信注册时运行，创建临时浏览器配置和当前用户临时通信注册，测试结束后撤销。已安装程序时可指定 `--installed-host` 复用已注册的通信程序，仍使用临时浏览器配置和独立数据库。桌面测试会显示专用的 WinForms 测试窗口。建议在安装前、桌面已解锁时分别运行。

```powershell
npm install --no-save playwright-core@1.66.0
node tests/policy_ui.cjs
node tests/renderer.cjs ..\buildenv\Scripts\python.exe
node --test tests/extension.cjs tests/extension-ui.cjs tests/packaged.cjs
..\buildenv\Scripts\python.exe -B tests/desktop_real.py
..\buildenv\Scripts\python.exe -B tests/desktop_real.py --packaged
..\buildenv\Scripts\python.exe -B tests/desktop_real.py --packaged --pause-resume
..\buildenv\Scripts\python.exe -B tests/desktop_real.py --packaged --pause-unlimited
..\buildenv\Scripts\python.exe -B tests/desktop_real.py --policy
py -3.12 -B tests/browser_real.py --only msedge --installed-host
py -3.12 -B tests/browser_real.py --only msedge --installed-host --five-minutes
py -3.12 -B tests/browser_real.py --only msedge --installed-host --reconnect
py -3.12 -B tests/browser_real.py --only msedge --installed-host --pause-resume
py -3.12 -B tests/browser_real.py --live
py -3.12 -B tests/browser_real.py --only chrome --live --natural
py -3.12 -B tests/browser_real.py --only chrome --live --fullwait --capture
```

网页测试默认用本地内容，并验证前台页面断线后重新校验许可。`--live` 使用未登录的真实 B 站首页；白名单、表单和视频测试使用受控内容。普通实测压缩等待参数，`--natural` 让一分钟许可自然走完，`--fullwait` 使用实际五分钟等待并在最后一秒切走。`--five-minutes` 单独复验休息时段的黑名单网页：等待 15 秒，选择 5 分钟，停留在同一标签页直到到期，检查拦截和扣时。`--reconnect` 使用本地模拟的 X.com，检查连续显示的 15 秒等待数字及 10 分钟和 5 分钟授权在第 3 秒、第 27 秒断线后的恢复情况。`--capture` 保存浏览器实测截图到源码上一级。

`--pause-resume` 使用独立配置暂停一分钟，检查到期后原网页或软件窗口是否自动重新受限，并核对暂停期间的用量。网页测试还会验证不限时暂停后手动恢复能重新拦截并保留表单内容。桌面端用 `--packaged --pause-unlimited` 单独验证不限时暂停和手动恢复。

通信协议参考：[Chrome Native Messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging) 和 [Edge Native Messaging](https://learn.microsoft.com/en-us/microsoft-edge/extensions/developer-guide/native-messaging)。
