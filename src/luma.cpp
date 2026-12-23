#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <winsock2.h>
#include <ws2tcpip.h>
#include <iphlpapi.h>
#include <windows.h>
#include <shellapi.h>
#include <shlobj.h>
#include <shlwapi.h>
#include <wrl.h>
#include <WebView2.h>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Foundation.Collections.h>
#include <winrt/Windows.Media.Control.h>
#include <winrt/Windows.Storage.Streams.h>
#include <winrt/Windows.Security.Cryptography.h>
#include <winrt/Windows.Devices.Radios.h>
#include <winrt/Windows.Data.Json.h>
#include <mmdeviceapi.h>
#include <endpointvolume.h>
#include <audiopolicy.h>
#include <functiondiscoverykeys_devpkey.h>
#include <wbemidl.h>
#include <physicalmonitorenumerationapi.h>
#include <highlevelmonitorconfigurationapi.h>
#include <chrono>
#include <condition_variable>
#include <deque>
#include <thread>
#include <mutex>
#include <filesystem>
#include <memory>
#include <vector>
#include <algorithm>
#include <atomic>
#include <string>

using Microsoft::WRL::ComPtr;
using Microsoft::WRL::Callback;
using std::wstring;
using std::to_wstring;
using winrt::check_hresult;
using namespace std::chrono_literals;
namespace json = winrt::Windows::Data::Json;
namespace media = winrt::Windows::Media::Control;
namespace radios = winrt::Windows::Devices::Radios;
namespace streams = winrt::Windows::Storage::Streams;

constexpr wchar_t title[] = L"Luma Island", className[] = L"LumaIsland.Native.02";
constexpr wchar_t page[] = L"https://luma.example/index.html";
constexpr UINT trayEvent=WM_APP+1, revealEvent=WM_APP+2, responseEvent=WM_APP+3, failEvent=WM_APP+4;
HWND window;
ComPtr<ICoreWebView2Controller> controller;
ComPtr<ICoreWebView2> browser;
ComPtr<ICoreWebView2Environment> environment;
NOTIFYICONDATAW tray{};
UINT taskbarCreated;
bool ready=false, smoke=false, inMenu=false, hotkey=false;
std::atomic_bool expanded{true}, stopping{false}, mixing{false};

void post(const wstring &message){
    if(browser) browser->PostWebMessageAsString(message.c_str());
}
// Only the window thread touches WebView2.
void deliver(const wstring &message){
    auto copy = std::make_unique<wstring>(message);
    if(!stopping && PostMessage(window,responseEvent,0,reinterpret_cast<LPARAM>(copy.get()))) copy.release();
}
int number(std::wstring_view value, int limit=100){
    if(value.empty() || value.size()>9) return -1;
    int n=0;
    for(auto c:value){
        if(c<L'0'||c>L'9') return -1;
        n=n*10+c-L'0';
    }
    return n<=limit?n:-1;
}
struct Worker {
    std::mutex guard;
    std::condition_variable changed;
    std::deque<wstring> messages;
    std::jthread thread;
    void push(const wstring &s){
        std::lock_guard lock(guard);
        if(!messages.empty() && s.starts_with(L"volume:") && messages.back().starts_with(L"volume:"))
            messages.back()=s;
        else messages.push_back(s);
        changed.notify_one();
    }
    template<typename Task> void start(std::chrono::milliseconds interval, bool always, const wchar_t* fallback){
        thread=std::jthread([=,this]{
            winrt::init_apartment();
            Task task;
            bool first=true;
            while(!stopping){
                std::unique_lock lock(guard);
                if(!first) changed.wait_for(lock,interval,[&]{return stopping || !messages.empty();});
                if(stopping) break;
                if(messages.empty() && !always && !expanded && !smoke) {first=false;continue;}
                wstring msg;
                if(!messages.empty()){msg=std::move(messages.front());messages.pop_front();}
                lock.unlock();
                try {task(msg);} catch(...){deliver(fallback);}
                first=false;
            }
        });
    }
} music, sound, light, wireless;

#include "media.hpp"
#include "devices.hpp"
#include "transfer.hpp"
#include "assistant.hpp"

int offset=12, dpi=96, width=0, height=0;
HRGN mask=nullptr;
int px(int n){return (n*dpi+95)/96;}
void place(){
    RECT area{};
    if(!SystemParametersInfo(SPI_GETWORKAREA,0,&area,0)) return;
    width=std::min<int>(area.right-area.left,px(570));
    height=std::min<int>(area.bottom-area.top,px(376));
    SetWindowPos(window,HWND_TOPMOST,(area.left+area.right-width)/2,
                 std::min<int>(area.top+px(offset),area.bottom-height),width,height,SWP_NOACTIVATE);
    if(controller){
        controller->put_Bounds({0,0,width,height});
        controller->NotifyParentWindowPositionChanged();
        post(L"size");
    }
}
void reshape(const wstring &spec){
    int x,y,w,h,r;
    if(swscanf_s(spec.c_str(),L"%d,%d,%d,%d,%d",&x,&y,&w,&h,&r)!=5 ||
       x<0 || y<0 || w<40 || h<20 || r<0 || r>h || x>width || y>height ||
       w>width+3-x || h>height+3-y) return;
    HRGN region=CreateRoundRectRgn(x,y,x+w+1,y+h+1,r*2,r*2);
    if(!region) return;
    if(SetWindowRgn(window,region,TRUE)){
        if(!mask) mask=CreateRectRgn(0,0,0,0);
        GetWindowRgn(window,mask);
    }else DeleteObject(region);
}
void clipboard(bool write,const wstring &data){
    if(!OpenClipboard(window)){post(L"info:Буфер обмена занят");return;}
    wstring result=L"info:Не удалось скопировать текст";
    if(write){
        size_t bytes=(data.size()+1)*sizeof(wchar_t);
        auto h=GlobalAlloc(GMEM_MOVEABLE,bytes);
        if(h){
            if(auto p=GlobalLock(h)){
                memcpy(p,data.c_str(),bytes);GlobalUnlock(h);
                if(EmptyClipboard() && SetClipboardData(CF_UNICODETEXT,h)){h=nullptr;result=L"info:Скопировано";}
            }
            if(h) GlobalFree(h);
        }
    }else{
        result=L"info:Вставьте текст длиной до 100 000 символов";
        auto h=GetClipboardData(CF_UNICODETEXT);
        if(h) if(auto p=(const wchar_t*)GlobalLock(h)){
            auto len=wcsnlen_s(p,std::min<size_t>(100001,GlobalSize(h)/sizeof(wchar_t)));
            if(len && len<=100000) result=L"clipboard:"+wstring(p,len);
            GlobalUnlock(h);
        }
    }
    CloseClipboard();
    post(result);
}
void handle(const wstring &msg){
    if(msg.starts_with(L"rect:")){reshape(msg.substr(5));return;}
    if(msg.starts_with(L"offset:")){
        int n=number(msg.substr(7),64);
        if(n>=0 && n!=offset){offset=n;place();}
        return;
    }
    if(msg==L"closed"){expanded=false;mixing=false;return;}
    if(msg==L"ready" && !ready){
        ready=true;
        startup(L"startup:read");
        if(!smoke) KillTimer(window,1);
        ShowWindow(window,SW_SHOWNOACTIVATE);
        SetTimer(window,2,70,nullptr);
        assistant::questions.start<assistant::Question>(24h,true,L"info:Сервис недоступен");
        assistant::speaker.start<assistant::Voice>(24h,true,L"info:Проверьте установленные голоса Windows");
        music.start<MediaTask>(1100ms,true,L"media:{\"error\":true}");
        sound.start<SoundTask>(1200ms,false,L"sound:-1:0");
        light.start<LightTask>(6500ms,false,L"light:-1");
        wireless.start<RadioTask>(3500ms,false,L"radios:-1:-1");
        return;
    }
    if(!ready) return;
    if(msg==L"opened"){
        expanded=true;sound.push(L"check");wireless.push(L"check");light.push(L"check");
        if(!hotkey) post(L"info:Ctrl + Alt + I уже используется. Откройте Luma из трея");
    }
    else if(assistant::handle(msg))return;
    else if(msg==L"share:stop") transfer::cancelled=true;
    else if(msg==L"share:folder") transfer::showFolder();
    else if(msg.starts_with(L"share:start:") && number(msg.substr(12),999)>=0) transfer::start(number(msg.substr(12),999));
    else if(msg==L"startup:on" || msg==L"startup:off") startup(msg);
    else if(msg==L"quit") PostMessage(window,WM_CLOSE,0,0);
    else if(msg==L"timerDone"){
        tray.uFlags=NIF_INFO;tray.dwInfoFlags=NIIF_INFO;
        wcscpy_s(tray.szInfoTitle,title);
        wcscpy_s(tray.szInfo,L"Время вышло. Сделайте перерыв!");
        Shell_NotifyIcon(NIM_MODIFY,&tray);
        tray.uFlags=NIF_MESSAGE|NIF_TIP|NIF_ICON;
    }
    else if(msg==L"readClip") clipboard(false,{});
    else if(msg.starts_with(L"writeClip:") && msg.size()<=100010) clipboard(true,msg.substr(10));
    else if(msg==L"attribution") ShellExecute(window,L"open",L"https://open-meteo.com/",nullptr,nullptr,SW_SHOW);
    else if(msg==L"mixer:1"){mixing=true;sound.push(L"check");}
    else if(msg==L"mixer:0") mixing=false;
    else if(msg==L"mute" || msg.starts_with(L"volume:") || msg.starts_with(L"app:")) sound.push(msg);
    else if(msg.starts_with(L"light:") && number(msg.substr(6))>=0) light.push(msg.substr(6));
    else if(msg==L"wifi:0" || msg==L"wifi:1" || msg==L"bt:0" || msg==L"bt:1") wireless.push(msg);
    else if(msg.starts_with(L"media:")) music.push(msg.substr(6));
}
void reveal(const wstring &message){
    if(!ready) return;
    if(!expanded || message!=L"toggle"){
        SetForegroundWindow(window);controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
    }
    post(message);
}
void trayMenu(){
    POINT p;
    if(!GetCursorPos(&p)) return;
    HMENU menu=CreatePopupMenu();
    AppendMenu(menu,MF_STRING,1,L"Развернуть");
    AppendMenu(menu,MF_STRING,2,L"Настройки");
    AppendMenu(menu,MF_SEPARATOR,0,nullptr);
    AppendMenu(menu,MF_STRING,3,L"Выйти из Luma");
    inMenu=true;SetForegroundWindow(window);
    int choice=TrackPopupMenu(menu,TPM_RETURNCMD|TPM_RIGHTBUTTON,p.x,p.y,0,window,nullptr);
    DestroyMenu(menu);inMenu=false;
    if(choice==1) reveal(L"open");
    if(choice==2) reveal(L"settings");
    if(choice==3) PostMessage(window,WM_CLOSE,0,0);
}
HRESULT fail(int code){ PostMessage(window,failEvent,code,0);return S_OK; }
HRESULT setup(HRESULT result,ICoreWebView2Controller* host){
    if(FAILED(result) || !host) return fail(3);
    controller=host;
    if(FAILED(host->get_CoreWebView2(&browser))) return fail(4);
    ComPtr<ICoreWebView2Settings> settings;
    if(SUCCEEDED(browser->get_Settings(&settings))){
        settings->put_AreDevToolsEnabled(FALSE);
        settings->put_AreDefaultContextMenusEnabled(FALSE);
        settings->put_IsZoomControlEnabled(FALSE);
        settings->put_IsStatusBarEnabled(FALSE);
    }
    EventRegistrationToken token{};
    browser->add_NavigationStarting(Callback<ICoreWebView2NavigationStartingEventHandler>(
        [](ICoreWebView2*,ICoreWebView2NavigationStartingEventArgs* args)->HRESULT{
            LPWSTR url=nullptr;
            args->get_Uri(&url);
            args->put_Cancel(!url || wcscmp(url,page)!=0);
            CoTaskMemFree(url);return S_OK;
        }).Get(),&token);
    browser->add_NewWindowRequested(Callback<ICoreWebView2NewWindowRequestedEventHandler>(
        [](ICoreWebView2*,ICoreWebView2NewWindowRequestedEventArgs* args){return args->put_Handled(TRUE);}
        ).Get(),&token);
    browser->add_WebMessageReceived(Callback<ICoreWebView2WebMessageReceivedEventHandler>(
        [](ICoreWebView2*,ICoreWebView2WebMessageReceivedEventArgs* args)->HRESULT{
            LPWSTR url=nullptr,msg=nullptr;
            args->get_Source(&url);
            if(url && wcscmp(url,page)==0 && SUCCEEDED(args->TryGetWebMessageAsString(&msg)) && msg) handle(msg);
            CoTaskMemFree(msg);CoTaskMemFree(url);return S_OK;
        }).Get(),&token);
    // Serve only the embedded document at the same origin as previous profiles.
    if(FAILED(browser->AddWebResourceRequestedFilter(page,COREWEBVIEW2_WEB_RESOURCE_CONTEXT_DOCUMENT))) return fail(5);
    auto hr=browser->add_WebResourceRequested(Callback<ICoreWebView2WebResourceRequestedEventHandler>(
        [](ICoreWebView2*,ICoreWebView2WebResourceRequestedEventArgs* args)->HRESULT{
            auto resource=FindResource(nullptr,MAKEINTRESOURCE(1),RT_HTML);
            if(!resource) return fail(6);
            auto data=LockResource(LoadResource(nullptr,resource));
            ComPtr<IStream> stream;
            stream.Attach(SHCreateMemStream((const BYTE*)data,SizeofResource(nullptr,resource)));
            ComPtr<ICoreWebView2WebResourceResponse> response;
            if(!stream || FAILED(environment->CreateWebResourceResponse(stream.Get(),200,L"OK",
                L"Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store",&response))) return fail(7);
            return args->put_Response(response.Get());
        }).Get(),&token);
    if(FAILED(hr)) return fail(8);
    place();
    host->put_IsVisible(TRUE);
    if(FAILED(browser->Navigate(page))) return fail(9);
    return S_OK;
}
HRESULT initialized(HRESULT result,ICoreWebView2Environment* env){
    if(FAILED(result) || !env) return fail(2);
    environment=env;
    if(FAILED(env->CreateCoreWebView2Controller(window,Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(&setup).Get()))) return fail(3);
    return S_OK;
}
int exitCode=0;
LRESULT CALLBACK procedure(HWND hwnd,UINT message,WPARAM wp,LPARAM lp){
    if(taskbarCreated && message==taskbarCreated){Shell_NotifyIcon(NIM_ADD,&tray);return 0;}
    switch(message){
        case responseEvent:{
            std::unique_ptr<wstring> value(reinterpret_cast<wstring*>(lp));
            post(*value);
            if(smoke){
                static int received=0;
                if(value->starts_with(L"media:")) received|=1;
                if(value->starts_with(L"sound:")) received|=2;
                if(value->starts_with(L"light:")) received|=4;
                if(value->starts_with(L"radios:")) received|=8;
                if(ready && mask && received==15) PostMessage(hwnd,WM_CLOSE,0,0);
            }
            return 0;
        }
        case trayEvent:
            if(lp==WM_LBUTTONUP) reveal(L"toggle");
            if(lp==WM_RBUTTONUP) trayMenu();
            return 0;
        case WM_HOTKEY:reveal(L"toggle");return 0;
        case revealEvent:reveal(L"open");return 0;
        case failEvent:
            exitCode=int(wp);
            if(!smoke) MessageBox(hwnd,L"Не удалось открыть интерфейс. Проверьте Microsoft Edge WebView2 Runtime и доступ к профилю Luma.",title,MB_ICONERROR);
            PostMessage(hwnd,WM_CLOSE,0,0);return 0;
        case WM_ACTIVATE:if(ready && !inMenu) post(LOWORD(wp)?L"active":L"hide");break;
        case WM_TIMER:{
            if(wp==1){KillTimer(hwnd,1);fail(ready?11:10);return 0;}
            static bool inside=false;
            POINT p;
            if(mask && !inMenu && GetCursorPos(&p) && ScreenToClient(hwnd,&p)){
                bool hit=PtInRegion(mask,p.x,p.y)!=0;
                if(hit!=inside){inside=hit;post(hit?L"inside":L"outside");}
            }
            return 0;
        }
        case WM_DISPLAYCHANGE:case WM_SETTINGCHANGE:if(window) place();break;
        case WM_CLOSE:
            if(stopping.exchange(true)) return 0;
            for(auto w:{&music,&sound,&light,&wireless,&assistant::speaker,&assistant::questions}) w->changed.notify_all();
            if(hotkey) UnregisterHotKey(hwnd,763);
            Shell_NotifyIcon(NIM_DELETE,&tray);
            if(controller) controller->Close();
            browser.Reset();controller.Reset();environment.Reset();
            if(mask) DeleteObject(mask);
            break;
        case WM_DESTROY:PostQuitMessage(exitCode);return 0;
    }
    return DefWindowProc(hwnd,message,wp,lp);
}
int WINAPI wWinMain(HINSTANCE module,HINSTANCE,LPWSTR cmd,int){
    if(wcscmp(cmd,L"--model-test")==0)return assistant::modelTest();
    if(wcscmp(cmd,L"--transfer-test")==0){transfer::testing=true;return transfer::startSession(0);}
    smoke=wcscmp(cmd,L"--smoke")==0;
    auto mutex=CreateMutex(nullptr,FALSE,smoke?L"Local\\LumaIsland_Test":L"Local\\LumaIsland_7576C47B");
    if(mutex && GetLastError()==ERROR_ALREADY_EXISTS){
        if(auto prior=FindWindow(className,title)) PostMessage(prior,revealEvent,0,0);
        return smoke?12:0;
    }
    winrt::init_apartment(winrt::apartment_type::single_threaded);
    dpi=GetDpiForSystem();
    WNDCLASS cls{};
    cls.hInstance=module;cls.lpszClassName=className;cls.lpfnWndProc=procedure;
    cls.hIcon=LoadIcon(module,MAKEINTRESOURCE(1));cls.hCursor=LoadCursor(nullptr,IDC_ARROW);
    if(!RegisterClass(&cls)) return 13;
    window=CreateWindowEx(WS_EX_TOPMOST|WS_EX_TOOLWINDOW,className,title,WS_POPUP|WS_CLIPCHILDREN,0,0,1,1,nullptr,nullptr,module,nullptr);
    if(!window) return 14;
    place();
    tray.cbSize=sizeof(tray);tray.hWnd=window;tray.uID=1;tray.uCallbackMessage=trayEvent;
    tray.uFlags=NIF_MESSAGE|NIF_TIP|NIF_ICON;tray.hIcon=cls.hIcon;
    wcscpy_s(tray.szTip,L"Luma Island  ·  Ctrl + Alt + I");
    taskbarCreated=RegisterWindowMessage(L"TaskbarCreated");
    Shell_NotifyIcon(NIM_ADD,&tray);
    hotkey=RegisterHotKey(window,763,MOD_CONTROL|MOD_ALT|MOD_NOREPEAT,'I');
    SetTimer(window,1,35000,nullptr);
    PWSTR local=nullptr;
    if(FAILED(SHGetKnownFolderPath(FOLDERID_LocalAppData,0,nullptr,&local))) return 15;
    auto profile=std::filesystem::path(local)/(smoke?L"LumaIslandTest":L"LumaIsland")/L"Profile";
    CoTaskMemFree(local);
    std::error_code error;
    std::filesystem::create_directories(profile,error);
    if(error || FAILED(CreateCoreWebView2EnvironmentWithOptions(nullptr,profile.c_str(),nullptr,
        Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>(&initialized).Get()))) fail(1);
    MSG msg;
    while(GetMessage(&msg,nullptr,0,0)>0){TranslateMessage(&msg);DispatchMessage(&msg);}
    if(mutex) CloseHandle(mutex);
    winrt::uninit_apartment();
    return exitCode;
}
