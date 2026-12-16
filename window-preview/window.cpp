#define UNICODE
#define _UNICODE
#define NOMINMAX
#include <windows.h>
#include <wrl.h>
#include <shlobj.h>
#include <shellapi.h>
#include <algorithm>
#include <memory>
#include <string>
#include <thread>
#include <vector>
#include "WebView2.h"
using Microsoft::WRL::ComPtr;
using Microsoft::WRL::Callback;

namespace {
ComPtr<ICoreWebView2Controller> controller;
ComPtr<ICoreWebView2> view;
std::wstring document;
constexpr UINT SHOW_CONTENT = WM_APP + 1;
constexpr UINT BEGIN_MOVE = WM_APP + 2;
constexpr UINT RELOAD_CONTENT = WM_APP + 3;
constexpr UINT BACKEND_DATA = WM_APP + 4;
constexpr UINT SHUTDOWN = WM_APP + 5;
constexpr UINT FOCUS_CHANGED = WM_APP + 6;
constexpr UINT_PTR RELEASE_TOPMOST = 1;
#ifdef FF_LIVE
constexpr bool live = true;
constexpr wchar_t windowName[] = L"FocusFortress";
#else
constexpr bool live = false;
constexpr wchar_t windowName[] = L"FocusFortress 主题预览";
#endif

enum class Role { panel, gate, strip };
Role role = Role::panel;
bool loaded = false;
bool ready = !live;
bool expectingDocument = false;
bool listening = false;
std::vector<std::wstring> pending;

constexpr size_t recordLimit = 4 * 1024 * 1024;

// The Python parent owns the process. Keep all WebView calls on the STA,
// including delivery of messages which arrive before the page posts init.
void receive(HWND window, const std::wstring& json) {
    if (!listening) {
        pending.push_back(json);
    } else if (FAILED(view->PostWebMessageAsJson(json.c_str()))) {
        PostMessageW(window, SHUTDOWN, 1, 0);
    }
}

bool queueLine(HWND window, std::string& line) {
    if (!line.empty() && line.back() == '\r') line.pop_back();
    if (line.empty()) return true;
    if (line == "@close") return false;
    if (line == "@show") return PostMessageW(window, SHOW_CONTENT, 0, 0) != FALSE;
    if (line.size() > recordLimit || line.find('\0') != std::string::npos) return false;
    int size = static_cast<int>(line.size());
    int length = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, line.data(), size, nullptr, 0);
    if (!length) return false;
    auto json = std::make_unique<std::wstring>(length, L'\0');
    MultiByteToWideChar(CP_UTF8, 0, line.data(), size, json->data(), length);
    if (!PostMessageW(window, BACKEND_DATA, 0, reinterpret_cast<LPARAM>(json.get()))) return false;
    json.release(); // The window procedure takes ownership.
    return true;
}

void readBackend(HWND window, HANDLE input) {
    std::string line;
    char buffer[16384];
    DWORD count;
    while (ReadFile(input, buffer, sizeof(buffer), &count, nullptr) && count) {
        for (DWORD i = 0; i < count; ++i) {
            if (buffer[i] == '\n') {
                if (!queueLine(window, line)) {
                    PostMessageW(window, SHUTDOWN, 0, 0);
                    return;
                }
                line.clear();
            } else if (line.size() <= recordLimit) {
                line.push_back(buffer[i]);
            } else {
                PostMessageW(window, SHUTDOWN, 1, 0);
                return;
            }
        }
    }
    PostMessageW(window, SHUTDOWN, 0, 0);
}

bool writeBackend(const wchar_t* json) {
    int size = static_cast<int>(wcslen(json));
    int bytes = WideCharToMultiByte(CP_UTF8, WC_ERR_INVALID_CHARS, json, size, nullptr, 0, nullptr, nullptr);
    if (bytes <= 0 || bytes > recordLimit) return false;
    std::string line(bytes, '\0');
    WideCharToMultiByte(CP_UTF8, 0, json, size, line.data(), bytes, nullptr, nullptr);
    line.push_back('\n');
    DWORD sent = 0;
    return WriteFile(GetStdHandle(STD_OUTPUT_HANDLE), line.data(), static_cast<DWORD>(line.size()), &sent, nullptr)
        && sent == line.size();
}

void error(HWND window, HRESULT code) {
    if (live) {
        char message[72];
        int length = sprintf_s(message, "FocusFortress: WebView2 error 0x%08lX\n", static_cast<unsigned long>(code));
        DWORD sent;
        WriteFile(GetStdHandle(STD_ERROR_HANDLE), message, static_cast<DWORD>(length), &sent, nullptr);
        PostMessageW(window, SHUTDOWN, 1, 0);
        return;
    }
    wchar_t message[200];
    swprintf_s(message, L"无法显示预览 (0x%08X)，请使用同目录的 FocusFortress-Themes.html。", code);
    MessageBoxW(window, message, windowName, MB_ICONERROR);
    PostMessageW(window, WM_CLOSE, 0, 0);
}

RECT workArea(HWND window) {
    MONITORINFO info{sizeof(info)};
    GetMonitorInfoW(MonitorFromWindow(window, MONITOR_DEFAULTTOPRIMARY), &info);
    return info.rcWork;
}

void fit(HWND window) {
    RECT client{};
    GetClientRect(window, &client);
    if(controller)controller->put_Bounds(client);
}

void shapePopup(HWND window) {
    if (role == Role::panel) return;
    RECT client{};
    GetClientRect(window, &client);
    const int diameter = MulDiv(role == Role::strip ? 26 : 34, GetDpiForWindow(window), 96);
    HRGN mask = CreateRoundRectRgn(0, 0, client.right + 1, client.bottom + 1, diameter, diameter);
    // On success the window owns the region, including transparent hit-testing.
    if (mask && !SetWindowRgn(window, mask, TRUE)) DeleteObject(mask);
}

void showContent(HWND window) {
    if (!loaded || !ready) return;
    const bool firstShow = !IsWindowVisible(window);
    controller->put_IsVisible(TRUE);
    fit(window);
    if (role == Role::strip) {
        ShowWindow(window, SW_SHOWNOACTIVATE);
        return;
    }
    if (firstShow) ShowWindow(window, SW_SHOW);
    else if (IsIconic(window)) ShowWindow(window, SW_RESTORE);
    if (live && role == Role::panel && firstShow) writeBackend(L"{\"op\":\"visible\"}");
    SetForegroundWindow(window);
    if (firstShow && role == Role::gate) SetTimer(window, RELEASE_TOPMOST, 1500, nullptr);
}

void dispatch(HWND window, const std::wstring& action) {
    if(live && action==L"ready" && !ready) {
        ready=true;
        if (loaded) PostMessageW(window, SHOW_CONTENT, 0, 0);
    }
    else if (live && action == L"forward-focus") {
        ULONG owner = 0;
        if (GetNamedPipeServerProcessId(GetStdHandle(STD_OUTPUT_HANDLE), &owner) && owner)
            AllowSetForegroundWindow(owner);
    }
    else if(action==L"close") PostMessageW(window, WM_CLOSE, 0, 0);
    else if(!live && action==L"reset") PostMessageW(window, RELOAD_CONTENT, 0, 0);
    else if(role==Role::panel && action==L"minimize") ShowWindow(window, SW_MINIMIZE);
    else if(role==Role::panel && action==L"maximize") ShowWindow(window, IsZoomed(window) ? SW_RESTORE : SW_MAXIMIZE);
    else if(action==L"drag") PostMessageW(window, BEGIN_MOVE, HTCAPTION, 0);
    else if(role==Role::panel && action.find(L"resize:")==0 && !IsZoomed(window)) {
        constexpr const wchar_t* sides[]={L"w",L"e",L"n",L"nw",L"ne",L"s",L"sw",L"se"};
        for(int i=0;i<8;i++){
            if(action.substr(7)==sides[i]) PostMessageW(window, BEGIN_MOVE, HTLEFT+i, 0);
        }
    }
}

LRESULT CALLBACK windowProc(HWND window, UINT message, WPARAM wParam, LPARAM lParam) {
    switch(message){
    case WM_NCCALCSIZE: return 0;
    case WM_NCACTIVATE: return TRUE;
    case WM_NCPAINT: return 0;
    case WM_GETMINMAXINFO: {
        auto info = reinterpret_cast<MINMAXINFO*>(lParam);
        auto monitor = MonitorFromWindow(window, MONITOR_DEFAULTTOPRIMARY);
        MONITORINFO data{sizeof(data)};
        GetMonitorInfoW(monitor, &data);
        const auto area = data.rcWork;
        const LONG width=area.right-area.left, height=area.bottom-area.top;
        const int dpi = GetDpiForWindow(window);
        info->ptMaxPosition={area.left-data.rcMonitor.left,area.top-data.rcMonitor.top};
        info->ptMaxSize={width,height};
        if (role == Role::panel)
            info->ptMinTrackSize={std::min<LONG>(width,MulDiv(740,dpi,96)),std::min<LONG>(height,MulDiv(520,dpi,96))};
        return 0;
    }
    case WM_DPICHANGED: {
        auto r=reinterpret_cast<RECT*>(lParam);
        SetWindowPos(window, nullptr,r->left,r->top,r->right-r->left,r->bottom-r->top,SWP_NOZORDER|SWP_NOACTIVATE);
        shapePopup(window);
        return 0;
    }
    case WM_SIZE:
        if(controller){
            controller->put_IsVisible(wParam!=SIZE_MINIMIZED);
            if(wParam!=SIZE_MINIMIZED)fit(window);
        }
        return 0;
    case WM_MOVE:
        if(controller)controller->NotifyParentWindowPositionChanged();
        return 0;
    case WM_TIMER:
        if (wParam == RELEASE_TOPMOST && role == Role::gate) {
            KillTimer(window, RELEASE_TOPMOST);
            SetWindowPos(window, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
            return 0;
        }
        break;
    case WM_MOUSEACTIVATE:
        if (role == Role::strip) return MA_NOACTIVATE;
        break;
    case WM_ACTIVATE:
        if (role == Role::gate && ready && loaded)
            PostMessageW(window, FOCUS_CHANGED, LOWORD(wParam) != WA_INACTIVE, 0);
        break;
    case FOCUS_CHANGED:
        receive(window, wParam ? L"{\"event\":\"focus\",\"value\":true}" : L"{\"event\":\"focus\",\"value\":false}");
        return 0;
    case WM_SETFOCUS:
        if (controller && role != Role::strip) controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
        return 0;
    case BEGIN_MOVE: {
        POINT point;
        GetCursorPos(&point);
        if(GetAsyncKeyState(VK_LBUTTON)&0x8000){
            ReleaseCapture();
            SendMessageW(window, WM_NCLBUTTONDOWN, wParam, MAKELPARAM(point.x,point.y));
        }
        return 0;
    }
    case SHOW_CONTENT:
        showContent(window);
        return 0;
    case BACKEND_DATA: {
        std::unique_ptr<std::wstring> line(reinterpret_cast<std::wstring*>(lParam));
        receive(window, *line);
        return 0;
    }
    case RELOAD_CONTENT:
        if (!live && view) {
            expectingDocument = true;
            view->NavigateToString(document.c_str());
        }
        return 0;
    case WM_CLOSE:
        if (live && role == Role::panel && ready && controller) {
            // A second launch can arrive before WebView2 releases the profile.
            // Keep the hidden controller warm until the tray's idle timeout.
            controller->put_IsVisible(FALSE);
            ShowWindow(window, SW_HIDE);
            writeBackend(L"{\"op\":\"hidden\"}");
            return 0;
        }
        if (role == Role::gate) {
            receive(window, L"{\"event\":\"cancel\"}");
            return 0;
        }
        break;
    case SHUTDOWN:
        DestroyWindow(window);
        if (wParam) PostQuitMessage(1);
        return 0;
    case WM_DESTROY:
        if(controller)controller->Close();
        view.Reset();
        controller.Reset();
        PostQuitMessage(0);
        return 0;
    }
    return DefWindowProcW(window,message,wParam,lParam);
}

HRESULT handleMessage(HWND window, ICoreWebView2WebMessageReceivedEventArgs* args) {
    LPWSTR source = nullptr;
    args->get_Source(&source);
    const bool trusted = source && wcscmp(source, L"about:blank") == 0;
    CoTaskMemFree(source);
    if (!trusted) return S_OK;
    LPWSTR text = nullptr;
    if (SUCCEEDED(args->TryGetWebMessageAsString(&text)) && text) {
        dispatch(window, text);
        CoTaskMemFree(text);
    } else if (live) {
        LPWSTR json = nullptr;
        if (SUCCEEDED(args->get_WebMessageAsJson(&json)) && json && *json == L'{') {
            if (!listening) {
                listening = true;
                for (const auto& line : pending) receive(window, line);
                pending.clear();
            }
            if (!writeBackend(json)) PostMessageW(window, SHUTDOWN, 1, 0);
        }
        CoTaskMemFree(json);
    }
    return S_OK;
}

HRESULT attach(HWND window, HRESULT result, ICoreWebView2Controller* host){
    if(FAILED(result)||!host){error(window,result);return S_OK;}
    controller=host;
    ComPtr<ICoreWebView2Controller2> colors;
    if(SUCCEEDED(controller.As(&colors)))colors->put_DefaultBackgroundColor({255,14,15,20});
    result=host->get_CoreWebView2(&view);
    if(FAILED(result)){error(window,result);return S_OK;}
    fit(window);
    ComPtr<ICoreWebView2Settings> settings;
    if(SUCCEEDED(view->get_Settings(&settings))){
        settings->put_AreDefaultContextMenusEnabled(FALSE);
        settings->put_IsStatusBarEnabled(FALSE);
        settings->put_IsZoomControlEnabled(FALSE);
        settings->put_AreDevToolsEnabled(FALSE);
    }
    ComPtr<ICoreWebView2Settings3> settings3;
    if(SUCCEEDED(settings.As(&settings3)))settings3->put_AreBrowserAcceleratorKeysEnabled(FALSE);
    EventRegistrationToken token{};
    view->add_NewWindowRequested(Callback<ICoreWebView2NewWindowRequestedEventHandler>(
        [](ICoreWebView2*, ICoreWebView2NewWindowRequestedEventArgs* args)->HRESULT{
            return args->put_Handled(TRUE);
        }).Get(),&token);
    view->add_NavigationStarting(Callback<ICoreWebView2NavigationStartingEventHandler>(
        [](ICoreWebView2*, ICoreWebView2NavigationStartingEventArgs* args)->HRESULT{
            LPWSTR uri=nullptr;
            args->get_Uri(&uri);
            // NavigateToString can announce a data: URI before committing about:blank.
            BOOL initiated=FALSE;
            args->get_IsUserInitiated(&initiated);
            if(!expectingDocument || initiated || !uri || (wcscmp(uri,L"about:blank") && wcsncmp(uri,L"data:text/html",14)))
                args->put_Cancel(TRUE);
            else expectingDocument = false;
            CoTaskMemFree(uri);
            return S_OK;
        }).Get(),&token);
    view->add_WebMessageReceived(Callback<ICoreWebView2WebMessageReceivedEventHandler>(
        [window](ICoreWebView2*, ICoreWebView2WebMessageReceivedEventArgs* args)->HRESULT{
            return handleMessage(window, args);
        }).Get(),&token);
    view->add_NavigationCompleted(Callback<ICoreWebView2NavigationCompletedEventHandler>(
        [window](ICoreWebView2*, ICoreWebView2NavigationCompletedEventArgs* args)->HRESULT{
            BOOL ok=FALSE;
            args->get_IsSuccess(&ok);
            if(ok) {
                loaded = true;
                if (ready) PostMessageW(window, SHOW_CONTENT, 0, 0);
            } else {
                COREWEBVIEW2_WEB_ERROR_STATUS status{};
                args->get_WebErrorStatus(&status);
                error(window,MAKE_HRESULT(SEVERITY_ERROR,FACILITY_ITF,status));
            }
            return S_OK;
        }).Get(),&token);
    if (live) {
        view->add_ProcessFailed(Callback<ICoreWebView2ProcessFailedEventHandler>(
            [window](ICoreWebView2*, ICoreWebView2ProcessFailedEventArgs* args)->HRESULT{
                COREWEBVIEW2_PROCESS_FAILED_KIND kind{};
                args->get_ProcessFailedKind(&kind);
                if (kind == COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED ||
                    kind == COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED)
                    PostMessageW(window, SHUTDOWN, 1, 0);
                return S_OK;
            }).Get(),&token);
    }
    expectingDocument = true;
    return view->NavigateToString(document.c_str());
}
}

int WINAPI wWinMain(HINSTANCE instance,HINSTANCE,PWSTR arguments,int){
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    if(FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED)))return 1;
    auto html=FindResourceW(instance,MAKEINTRESOURCE(102),RT_RCDATA);
    auto bytes=static_cast<LPCSTR>(LockResource(LoadResource(instance,html)));
    int byteCount=SizeofResource(instance,html);
    int length=MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,bytes,byteCount,nullptr,0);
    if(!length)return 2;
    document.resize(length);
    MultiByteToWideChar(CP_UTF8,0,bytes,byteCount,document.data(),length);
    if (live) {
        if (!wcscmp(arguments, L"--gate")) role = Role::gate;
        else if (!wcscmp(arguments, L"--strip")) role = Role::strip;
        else if (*arguments) return 2;
        SetCurrentProcessExplicitAppUserModelID(L"FocusFortress.Desktop");
    }
    WNDCLASSW cls{};
    cls.hInstance=instance;
    cls.lpfnWndProc=windowProc;
    cls.lpszClassName = live ? L"FocusFortressPanel" : L"FocusFortressWindowPreview";
    if (role == Role::gate) cls.lpszClassName = L"FocusFortressGate";
    if (role == Role::strip) cls.lpszClassName = L"FocusFortressStrip";
    cls.hIcon=LoadIconW(instance,MAKEINTRESOURCE(101));
    cls.hCursor=LoadCursor(nullptr,IDC_ARROW);
    cls.hbrBackground=static_cast<HBRUSH>(GetStockObject(BLACK_BRUSH));
    RegisterClassW(&cls);
    const auto area=workArea(nullptr);
    const int dpi=GetDpiForSystem();
    DWORD style = WS_POPUP | WS_THICKFRAME | WS_SYSMENU | WS_MINIMIZEBOX | WS_MAXIMIZEBOX;
    DWORD extended = WS_EX_APPWINDOW;
    SIZE size{990, 660};
    if (role == Role::gate) {
        style = WS_POPUP | WS_SYSMENU;
        extended |= WS_EX_TOPMOST;
        size = {470, 540};
    } else if (role == Role::strip) {
        style = WS_POPUP;
        extended = WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE;
        size = {358, 62};
    }
    const LONG width=std::min<LONG>(area.right-area.left,MulDiv(size.cx,dpi,96));
    const LONG height=std::min<LONG>(area.bottom-area.top,MulDiv(size.cy,dpi,96));
    const int margin = MulDiv(16, dpi, 96);
    int x = (area.left + area.right - width) / 2;
    int y = (area.top + area.bottom - height) / 2;
    if (role == Role::strip) {
        x = std::max<LONG>(area.left, area.right - width - margin);
        y = std::min<LONG>(area.bottom - height, area.top + margin);
    }
    HWND window=CreateWindowExW(extended,cls.lpszClassName,windowName,style,x,y,width,height,
        nullptr,nullptr,instance,nullptr);
    if(!window)return 3;
    shapePopup(window);
    if (live) std::thread(readBackend, window, GetStdHandle(STD_INPUT_HANDLE)).detach();
    PWSTR appData=nullptr;
    if(FAILED(SHGetKnownFolderPath(FOLDERID_LocalAppData,0,nullptr,&appData)))return 4;
    const auto profile = std::wstring(appData) + (live ? L"\\FocusFortress\\WebView" : L"\\FocusFortressPreview\\WebView");
    CoTaskMemFree(appData);
    HRESULT result=CreateCoreWebView2EnvironmentWithOptions(nullptr,profile.c_str(),nullptr,
        Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>(
        [window](HRESULT result,ICoreWebView2Environment* env)->HRESULT{
            if(FAILED(result)||!env){error(window,result);return S_OK;}
            HRESULT hr=env->CreateCoreWebView2Controller(window,
                Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(
                [window](HRESULT hr, ICoreWebView2Controller* host)->HRESULT{
                    HRESULT status=attach(window,hr,host);
                    if(FAILED(status))error(window,status);
                    return S_OK;
                }).Get());
            if(FAILED(hr))error(window,hr);
            return S_OK;
        }).Get());
    if(FAILED(result))error(window,result);
    MSG msg{};
    while(GetMessageW(&msg,nullptr,0,0)>0){
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }
    CoUninitialize();
    return static_cast<int>(msg.wParam);
}
