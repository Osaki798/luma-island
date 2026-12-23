#pragma once
#include <wlanapi.h>
#include <winrt/Windows.Security.Authorization.AppCapabilityAccess.h>

// Read and change only our current-user Run value, never machine policy.
static void startup(const wstring &action){
    constexpr auto path=L"Software\\Microsoft\\Windows\\CurrentVersion\\Run";
    wchar_t exe[32768]{};
    auto len=GetModuleFileName(nullptr,exe,std::size(exe));
    wstring command=L"\""+wstring(exe)+L"\"";
    LSTATUS result=ERROR_SUCCESS;
    if(action==L"startup:on" && !smoke){
        if(!len || command.size()>=260) result=ERROR_FILENAME_EXCED_RANGE;
        else result=RegSetKeyValue(HKEY_CURRENT_USER,path,L"LumaIsland",REG_SZ,command.c_str(),DWORD((command.size()+1)*sizeof(wchar_t)));
    }else if(action==L"startup:off" && !smoke){
        result=RegDeleteKeyValue(HKEY_CURRENT_USER,path,L"LumaIsland");
        if(result==ERROR_FILE_NOT_FOUND) result=ERROR_SUCCESS;
    }
    wchar_t entry[1024]{};
    DWORD bytes=sizeof(entry);
    bool active=RegGetValue(HKEY_CURRENT_USER,path,L"LumaIsland",RRF_RT_REG_SZ,nullptr,entry,&bytes)==ERROR_SUCCESS
        && _wcsicmp(entry,command.c_str())==0;
    post(active?L"startup:1":L"startup:0");
    if(result!=ERROR_SUCCESS) post(L"info:Windows не сохранила настройку автозапуска");
}
// The WLAN software switch respects driver, user and system policy.
static bool wifiSwitch(bool on){
    HANDLE client=nullptr;
    DWORD version=0;
    if(WlanOpenHandle(2,nullptr,&version,&client)!=ERROR_SUCCESS) return false;
    PWLAN_INTERFACE_INFO_LIST list=nullptr;
    bool ok=true,found=false;
    if(WlanEnumInterfaces(client,nullptr,&list)==ERROR_SUCCESS){
        for(DWORD i=0;i<list->dwNumberOfItems;++i){
            auto &id=list->InterfaceInfo[i].InterfaceGuid;
            DWORD size=0;void* data=nullptr;
            if(WlanQueryInterface(client,&id,wlan_intf_opcode_radio_state,nullptr,&size,&data,nullptr)!=ERROR_SUCCESS){ok=false;continue;}
            auto state=static_cast<WLAN_RADIO_STATE*>(data);
            for(DWORD j=0;j<state->dwNumberOfPhys && j<WLAN_MAX_PHY_INDEX;++j){
                WLAN_PHY_RADIO_STATE phy=state->PhyRadioState[j];
                found=true;
                phy.dot11SoftwareRadioState=on?dot11_radio_state_on:dot11_radio_state_off;
                if(WlanSetInterface(client,&id,wlan_intf_opcode_radio_state,sizeof(phy),&phy,nullptr)!=ERROR_SUCCESS) ok=false;
            }
            WlanFreeMemory(data);
        }
        WlanFreeMemory(list);
    }
    WlanCloseHandle(client,nullptr);
    return ok&&found;
}
static bool alreadyAllowed(){
    namespace access=winrt::Windows::Security::Authorization::AppCapabilityAccess;
    try{return access::AppCapability::Create(L"radios").CheckAccess()==access::AppCapabilityAccessStatus::Allowed;}
    catch(...){return false;}
}

