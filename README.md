# FocusFortress

Windows 上的学习与娱乐时间管理工具。学习时可以只拦截容易分心的网站和软件，也可以只放行白名单里的内容。休息时默认不限制。

**[下载 Windows x64 安装包](https://github.com/Lreb2006/FocusFortress/releases/latest/download/FocusFortress-Setup.exe)**　[发行说明](https://github.com/Lreb2006/FocusFortress/releases/latest)　[使用与构建指南](desktop-release/FocusFortress/README.md)

![日光钟主题的桌面面板](docs/dashboard.png)

## 开始使用

1. 在 Windows 11 x64 上运行 `FocusFortress-Setup.exe`。程序使用系统 WebView2 运行时，无需另装 Python 或 Node.js。已有旧版可直接运行新版安装包升级，保留个人数据。
2. 首次使用时，网站和软件的黑名单、白名单均为空。打开「名单」，选择要编辑的名单，点击「添加条目」。网站可从常用网站中点选，软件可从桌面快捷方式或运行中的窗口选择。
3. 需要限制网页时，在「设置」点击「添加扩展」。按引导打开 `edge://extensions/` 或 `chrome://extensions/`，开启开发人员模式，加载程序提供的扩展目录。每个浏览器配置需要分别添加一次。
4. 在「作息」修改学习时段，或手动开启学习。关闭主窗口后程序仍在托盘运行，可从托盘暂停或退出。暂停后默认 5 分钟自动恢复。在「设置」的「暂停时长」旁打开「不限时」并保存，暂停后就需要手动恢复。

## 更新

从 v2.4.0 起，打开面板时会检查 GitHub 最新正式版。发现新版本后在首页提示，也可在「设置」点击「检查更新」。选择「下载更新」，校验通过后点击「安装并重启」。等待和娱乐计时期间暂停安装。

## 选择限制模式

在「设置」里分别设置学习时段、休息时段的网站与软件规则。鼠标停在问号上可查看说明。点击左上角的标志返回首页。

![四组独立的限制设置](docs/modes.png)

| 模式 | 直接使用 | 需要申请娱乐 |
| --- | --- | --- |
| 不限制 | 所有目标 | 无 |
| 黑名单 | 未列入黑名单的内容 | 黑名单中的内容 |
| 白名单 | 白名单中的内容 | 白名单外的内容 |

新安装时，学习时段的网站和软件都使用黑名单，休息时段都不限制。升级会保留旧版的学习规则和已开启的全天网站白名单。[查看名单和升级说明](desktop-release/FocusFortress/README.md)

每天默认有 60 分钟娱乐额度，凌晨 04:00 重置。等待和取消不扣时间。确认后开始倒计时，切换窗口仍会计时。进入不受限制的时段时，自动停止计费，保留窗口和网页。

## 等待窗口与主题

主面板、等待窗口和倒计时浮条跟随同一主题。下图分别为日光钟与街头球场。[查看全部 13 套主题的用量条](docs/themes.png)

<p>
  <img src="docs/sundial.png" width="43%" alt="日光钟等待窗口">
  <img src="docs/court.png" width="43%" alt="街头球场等待窗口">
</p>

## 数据与使用范围

配置和使用记录保存在本机 `%LOCALAPPDATA%\FocusFortress\focus.db`。扩展通过 Native Messaging 与本机程序通信。反馈问题时请勿上传包含临时连接凭据的 `run.json`。

网页限制在已启用扩展的普通网页上生效，等待时遮住页面并暂停原生音视频，网页资源仍可能加载。桌面端管理当前用户的前台窗口，不阻止进程启动。退出桌面程序后解除限制。

## 从源码构建

在 Windows 11 x64 上准备 Python 3.12、Node.js、Visual Studio 2022 Community 的桌面 C++ 工具、Windows SDK 和 .NET Framework 编译器。在仓库根目录打开 PowerShell：

```powershell
cd desktop-release\FocusFortress
py -3.12 -m venv ..\buildenv
..\buildenv\Scripts\python.exe -m pip install -r requirements.txt
..\buildenv\Scripts\python.exe -B build.py
..\buildenv\Scripts\python.exe -B -m unittest discover -s tests
```

安装包生成在 `desktop-release\FocusFortress-Setup.exe`。更多验证步骤见[开发与复验](desktop-release/FocusFortress/README.md#开发与复验)。

仓库内附 [WebView2 SDK 许可](window-preview/LICENSE.txt)、[DM Sans 许可](vendor/fonts/dm-sans/LICENSE)和 [Bodoni Moda 许可](vendor/fonts/bodoni-moda/LICENSE)。
