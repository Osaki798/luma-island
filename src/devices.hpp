#pragma once
#include "preferences.hpp"
struct RadioTask {
    void operator()(const wstring &msg){
        bool wifiRequest=msg.starts_with(L"wifi:");
        bool btRequest=msg.starts_with(L"bt:");
        bool direct=wifiRequest && wifiSwitch(msg==L"wifi:1");
        bool canChange=(btRequest || (wifiRequest && !direct)) && alreadyAllowed();
        if(direct) std::this_thread::sleep_for(300ms);
        auto list=radios::Radio::GetRadiosAsync().get();
        using State=radios::RadioState;
        using Kind=radios::RadioKind;
        int wifi=-1,bt=-1;
        bool failed=false;
        for(auto const& radio:list){
            auto kind=radio.Kind();
            if(kind!=Kind::WiFi && kind!=Kind::Bluetooth) continue;
            bool network=kind==Kind::WiFi;
            if(canChange && msg.starts_with(network?L"wifi:":L"bt:")){
                auto target=msg.ends_with(L":1")?State::On:State::Off;
                if(radio.State()!=target){
                    auto result=radio.SetStateAsync(target).get();
                    if(result!=radios::RadioAccessStatus::Allowed) failed=true;
                    else for(int i=0;i<8 && radio.State()!=target;++i) std::this_thread::sleep_for(100ms);
                    if(radio.State()!=target) failed=true;
                }
            }
            auto state=radio.State();
            int &v=network?wifi:bt;
            v=std::max(v,state==State::On?1:state==State::Off?0:-1);
        }
        if(failed || ((wifiRequest || btRequest) && (wifiRequest?wifi:bt)!=int(msg.ends_with(L":1"))))
            deliver(L"info:Windows не переключила модуль. Используйте Win + A");
        deliver(L"radios:"+to_wstring(wifi)+L":"+to_wstring(bt));
    }
};

struct SoundTask {
    static wstring appName(DWORD pid){
        if(!pid) return L"Системные звуки";
        wchar_t path[1024];
        DWORD size=std::size(path);
        HANDLE process=OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION,FALSE,pid);
        bool read=process && QueryFullProcessImageName(process,0,path,&size);
        if(process) CloseHandle(process);
        return read?std::filesystem::path(path).stem().wstring():L"Приложение "+to_wstring(pid);
    }
    void operator()(const wstring &msg){
        ComPtr<IMMDeviceEnumerator> devices;
        ComPtr<IMMDevice> device;
        ComPtr<IAudioEndpointVolume> master;
        check_hresult(CoCreateInstance(__uuidof(MMDeviceEnumerator),nullptr,CLSCTX_ALL,IID_PPV_ARGS(&devices)));
        check_hresult(devices->GetDefaultAudioEndpoint(eRender,eMultimedia,&device));
        check_hresult(device->Activate(__uuidof(IAudioEndpointVolume),CLSCTX_ALL,nullptr,(void**)master.GetAddressOf()));
        BOOL muted=FALSE;
        float volume=0;
        check_hresult(master->GetMute(&muted));
        if(msg==L"mute") check_hresult(master->SetMute(!muted,nullptr));
        if(msg.starts_with(L"volume:")){
            int level=number(msg.substr(7));
            if(level>=0){
                check_hresult(master->SetMasterVolumeLevelScalar(level/100.f,nullptr));
                if(muted) check_hresult(master->SetMute(FALSE,nullptr));
            }
        }
        check_hresult(master->GetMute(&muted));
        check_hresult(master->GetMasterVolumeLevelScalar(&volume));
        deliver(L"sound:"+to_wstring(int(volume*100+.5))+L":"+(muted?L"1":L"0"));
        if(!mixing && !msg.starts_with(L"app:")) return;
        Object state;
        ComPtr<IPropertyStore> store;
        if(SUCCEEDED(device->OpenPropertyStore(STGM_READ,&store))){
            PROPVARIANT value{};
            if(SUCCEEDED(store->GetValue(PKEY_Device_FriendlyName,&value)) && value.vt==VT_LPWSTR)
                state.SetNamedValue(L"device",Value::CreateStringValue(value.pwszVal));
            PropVariantClear(&value);
        }
        ComPtr<IAudioSessionManager2> manager;
        ComPtr<IAudioSessionEnumerator> items;
        check_hresult(device->Activate(__uuidof(IAudioSessionManager2),CLSCTX_ALL,nullptr,(void**)manager.GetAddressOf()));
        check_hresult(manager->GetSessionEnumerator(&items));
        int count=0;
        items->GetCount(&count);
        json::JsonArray apps;
        std::vector<DWORD> seen;
        for(int i=0;i<count;++i){
            ComPtr<IAudioSessionControl> base;
            ComPtr<IAudioSessionControl2> session;
            ComPtr<ISimpleAudioVolume> app;
            AudioSessionState status;
            DWORD pid=0;
            if(FAILED(items->GetSession(i,&base)) || FAILED(base.As(&session)) || FAILED(base.As(&app))
                || FAILED(session->GetState(&status)) || status==AudioSessionStateExpired || FAILED(session->GetProcessId(&pid))) continue;
            auto prefix=L"app:"+to_wstring(pid)+L":";
            if(msg.starts_with(prefix)){
                int level=number(msg.substr(prefix.size()));
                if(level>=0){
                    check_hresult(app->SetMasterVolume(level/100.f,nullptr));
                    check_hresult(app->SetMute(FALSE,nullptr));
                }
            }
            if(std::find(seen.begin(),seen.end(),pid)!=seen.end()) continue;
            seen.push_back(pid);
            if(FAILED(app->GetMasterVolume(&volume)) || FAILED(app->GetMute(&muted))) continue;
            Object row;
            row.SetNamedValue(L"id",Value::CreateNumberValue(pid));
            row.SetNamedValue(L"name",Value::CreateStringValue(appName(pid)));
            row.SetNamedValue(L"level",Value::CreateNumberValue(muted?0:int(volume*100+.5)));
            apps.Append(row);
        }
        state.SetNamedValue(L"apps",apps);
        deliver(L"mixer:"+wstring(state.Stringify().c_str()));
    }
};

// WMI for integrated panels. Use the primary monitor's DDC/CI interface if WMI
// does not expose a panel. Never emulate brightness by drawing a dark overlay.
struct Bstr {
    BSTR data;
    explicit Bstr(const wchar_t* name):data(SysAllocString(name)){}
    ~Bstr(){SysFreeString(data);}
    operator BSTR() const{return data;}
};
struct Variant:VARIANT {
    Variant(){VariantInit(this);}
    ~Variant(){VariantClear(this);}
};
struct LightTask {
    static ComPtr<IWbemClassObject> query(IWbemServices* service,const wchar_t* wql){
        ComPtr<IEnumWbemClassObject> cursor;
        ComPtr<IWbemClassObject> item;
        ULONG count=0;
        check_hresult(service->ExecQuery(Bstr(L"WQL"),Bstr(wql),WBEM_FLAG_FORWARD_ONLY|WBEM_FLAG_RETURN_IMMEDIATELY,nullptr,&cursor));
        check_hresult(cursor->Next(2000,1,&item,&count));
        if(!count || !item) throw std::runtime_error("No active panel");
        return item;
    }
    static int panel(int level){
        ComPtr<IWbemLocator> locator;
        ComPtr<IWbemServices> service;
        check_hresult(CoCreateInstance(CLSID_WbemLocator,nullptr,CLSCTX_INPROC_SERVER,IID_PPV_ARGS(&locator)));
        check_hresult(locator->ConnectServer(Bstr(L"ROOT\\WMI"),nullptr,nullptr,nullptr,WBEM_FLAG_CONNECT_USE_MAX_WAIT,nullptr,nullptr,&service));
        check_hresult(CoSetProxyBlanket(service.Get(),RPC_C_AUTHN_WINNT,RPC_C_AUTHZ_NONE,nullptr,
                                        RPC_C_AUTHN_LEVEL_CALL,RPC_C_IMP_LEVEL_IMPERSONATE,nullptr,EOAC_NONE));
        auto item=query(service.Get(),L"SELECT * FROM WmiMonitorBrightness WHERE Active=TRUE");
        if(level>=0){
            auto methods=query(service.Get(),L"SELECT * FROM WmiMonitorBrightnessMethods WHERE Active=TRUE");
            Variant path;
            check_hresult(methods->Get(L"__PATH",0,&path,nullptr,nullptr));
            if(path.vt!=VT_BSTR) return -1;
            ComPtr<IWbemClassObject> type,signature,args,result;
            check_hresult(service->GetObject(Bstr(L"WmiMonitorBrightnessMethods"),0,nullptr,&type,nullptr));
            check_hresult(type->GetMethod(L"WmiSetBrightness",0,&signature,nullptr));
            check_hresult(signature->SpawnInstance(0,&args));
            Variant brightness,timeout;
            timeout.vt=VT_I4; timeout.lVal=0;
            brightness.vt=VT_UI1; brightness.bVal=BYTE(level);
            check_hresult(args->Put(L"Timeout",0,&timeout,0));
            check_hresult(args->Put(L"Brightness",0,&brightness,0));
            check_hresult(service->ExecMethod(path.bstrVal,Bstr(L"WmiSetBrightness"),0,nullptr,args.Get(),&result,nullptr));
            Variant outcome;
            if(result && SUCCEEDED(result->Get(L"ReturnValue",0,&outcome,nullptr,nullptr)) && outcome.lVal) return -1;
            std::this_thread::sleep_for(100ms);
            item=query(service.Get(),L"SELECT * FROM WmiMonitorBrightness WHERE Active=TRUE");
        }
        Variant value;
        check_hresult(item->Get(L"CurrentBrightness",0,&value,nullptr,nullptr));
        return value.vt==VT_UI1?value.bVal:-1;
    }
    static int monitor(int level){
        auto primary=MonitorFromPoint({0,0},MONITOR_DEFAULTTOPRIMARY);
        DWORD n=0;
        if(!GetNumberOfPhysicalMonitorsFromHMONITOR(primary,&n) || !n) return -1;
        std::vector<PHYSICAL_MONITOR> list(n);
        if(!GetPhysicalMonitorsFromHMONITOR(primary,n,list.data())) return -1;
        int result=-1;
        for(auto &m:list){
            DWORD lo,now,hi;
            HANDLE h=m.hPhysicalMonitor;
            if(!GetMonitorBrightness(h,&lo,&now,&hi) || hi<=lo) continue;
            if(level>=0){
                if(!SetMonitorBrightness(h,lo+MulDiv(hi-lo,level,100))) break;
                if(!GetMonitorBrightness(h,&lo,&now,&hi)) break;
            }
            result=MulDiv(now-lo,100,hi-lo);
            break;
        }
        DestroyPhysicalMonitors(n,list.data());
        return result;
    }
    void operator()(const wstring &msg){
        int value=-1, level=number(msg);
        try{value=panel(level);}catch(...){}
        if(value<0) value=monitor(level);
        if(value<0 && level>=0) deliver(L"info:Не удалось изменить яркость экрана");
        deliver(L"light:"+to_wstring(value));
    }
};
