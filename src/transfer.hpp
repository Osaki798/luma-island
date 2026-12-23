#pragma once
#include <bcrypt.h>
#include <fstream>
#include <map>
#include <charconv>
#include <cctype>
#include <stdexcept>
namespace transfer {
using std::string;
namespace fs=std::filesystem;
using Clock=std::chrono::steady_clock;
constexpr size_t limit=512ull*1024*1024;
static bool testing=false;
static std::atomic_bool running=false,cancelled=false;
static std::jthread worker;
struct Socket {
    SOCKET s=INVALID_SOCKET;
    ~Socket(){if(s!=INVALID_SOCKET) closesocket(s);}
};
struct Adapter {
    ULONG ip=0, mask=0;
    wstring name;
};
std::vector<Adapter> adapters(){
    if(testing) return {{htonl(INADDR_LOOPBACK),0xffffffff,L"Test"}};
    std::vector<Adapter> out;
    ULONG length=16384;
    std::vector<BYTE> buffer(length);
    auto list=reinterpret_cast<IP_ADAPTER_ADDRESSES*>(buffer.data());
    auto query=[&]{return GetAdaptersAddresses(AF_INET,GAA_FLAG_INCLUDE_GATEWAYS,nullptr,list,&length);};
    auto result=query();
    if(result==ERROR_BUFFER_OVERFLOW){buffer.resize(length);list=reinterpret_cast<IP_ADAPTER_ADDRESSES*>(buffer.data());result=query();}
    if(result!=NO_ERROR) return {};
    for(auto a=list;a;a=a->Next){
        if(a->OperStatus!=IfOperStatusUp || (a->IfType!=IF_TYPE_ETHERNET_CSMACD && a->IfType!=IF_TYPE_IEEE80211))continue;
        for(auto u=a->FirstUnicastAddress;u;u=u->Next){
            if(!u->Address.lpSockaddr || u->Address.lpSockaddr->sa_family!=AF_INET)continue;
            ULONG ip=reinterpret_cast<sockaddr_in*>(u->Address.lpSockaddr)->sin_addr.s_addr,v=ntohl(ip);
            if((v>>24)!=10 && (v>>20)!=0xac1 && (v>>16)!=0xc0a8) continue;
            if(u->OnLinkPrefixLength<8 || u->OnLinkPrefixLength>32) continue;
            Adapter adapter{ip,htonl(0xffffffffu<<(32-u->OnLinkPrefixLength)),a->FriendlyName};
            if(a->FirstGatewayAddress)out.insert(out.begin(),adapter);else out.push_back(adapter);
        }
    }
    return out;
}
static string randomId(){
    unsigned char bytes[16];
    if(BCryptGenRandom(nullptr,bytes,sizeof(bytes),BCRYPT_USE_SYSTEM_PREFERRED_RNG)!=0) throw std::runtime_error("rng");
    string s;
    constexpr char hex[]="0123456789abcdef";
    for(auto b:bytes){s+=hex[b>>4];s+=hex[b&15];}
    return s;
}
static fs::path directory(){
    if(testing)return L"obj\\testbox";
    PWSTR downloads=nullptr;
    check_hresult(SHGetKnownFolderPath(FOLDERID_Downloads,0,nullptr,&downloads));
    auto path=fs::path(downloads)/L"Luma";
    CoTaskMemFree(downloads);
    return path;
}
static wstring safeName(const string& raw){
    string bytes;
    for(size_t i=0;i<raw.size();i++){
        if(raw[i]=='%'){
            if(i+2>=raw.size()) return {};
            unsigned int n=0;
            auto p=raw.data()+i+1;
            auto result=std::from_chars(p,p+2,n,16);
            if(result.ec!=std::errc{} || result.ptr!=p+2) return {};
            bytes+=char(n);i+=2;
        }else bytes+=raw[i];
    }
    wstring name(winrt::to_hstring(bytes));
    if(name.empty() || name.size()>164 || name==L"." || name==L"..") return {};
    for(auto c:name)if(c<32 || wcschr(L"\\/:*?\"<>|",c) || (c>=0x202a && c<=0x202e) || (c>=0x2066 && c<=0x2069))return {};
    if(name.back()==L'.'||name.back()==L' ')return {};
    return name;
}
static void reply(SOCKET client,int status,const string& body=""){
    string header=string("HTTP/1.1 ")+std::to_string(status)+(status<300?" OK":" Error")+
        "\r\nConnection: close\r\nContent-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\n"
        "X-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\n"
        "Content-Security-Policy: default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'\r\n"
        "Content-Length: "+std::to_string(body.size())+"\r\n\r\n"+body;
    size_t off=0;
    while(off<header.size()){
        int n=send(client,header.data()+off,int(header.size()-off),0);
        if(n<=0) break;
        off+=n;
    }
}
struct Session {
    string host,token=randomId(),html;
    Clock::time_point deadline=Clock::now()+10min;
    size_t received=0,count=0;
    bool active(){return !stopping && !cancelled && Clock::now()<deadline;}
    void serve(SOCKET client){
        DWORD timeout=1500;
        setsockopt(client,SOL_SOCKET,SO_RCVTIMEO,(char*)&timeout,sizeof(timeout));
        setsockopt(client,SOL_SOCKET,SO_SNDTIMEO,(char*)&timeout,sizeof(timeout));
        char chunk[65536];
        string buffer;
        size_t end;
        auto initial=Clock::now();
        while((end=buffer.find("\r\n\r\n"))==string::npos){
            if(!active() || Clock::now()-initial>6s || buffer.size()>16384)return;
            int n=recv(client,chunk,4096,0);
            if(n<=0)return;
            buffer.append(chunk,n);
        }
        size_t next=buffer.find("\r\n");
        string request=buffer.substr(0,next);
        std::map<string,string> headers;
        for(size_t pos=next+2;pos<end;pos=next+2){
            next=buffer.find("\r\n",pos);
            auto colon=buffer.find(':',pos);
            if(colon>=next) return reply(client,400);
            auto key=buffer.substr(pos,colon-pos);
            for(char& c:key)c=char(tolower(static_cast<unsigned char>(c)));
            auto val=buffer.substr(colon+1,next-colon-1);
            val.erase(0,val.find_first_not_of(" \t"));
            if(!headers.emplace(key,val).second)return reply(client,400);
        }
        if(headers["host"]!=host || headers.contains("transfer-encoding"))return reply(client,400);
        if(request=="GET / HTTP/1.1")return reply(client,200,html);
        if(request!="POST /upload HTTP/1.1") return reply(client,404);
        if(headers["origin"]!="http://"+host || headers["x-luma-token"]!=token) return reply(client,403);
        wstring name=safeName(headers["x-luma-name"]);
        if(name.empty())return reply(client,400);
        const auto &length=headers["content-length"];
        size_t size=0;
        auto parsed=std::from_chars(length.data(),length.data()+length.size(),size);
        if(parsed.ec!=std::errc{} || parsed.ptr!=length.data()+length.size() || !size || size>limit ||
           received+size>2ull*1024*1024*1024 || count>=100) return reply(client,413);
        auto dir=directory();
        fs::create_directories(dir);
        auto id=winrt::to_hstring(randomId());
        auto part=dir/(wstring(id)+L".part");
        auto target=dir/(wstring(id).substr(0,8)+L"_"+name);
        struct Temp {
            fs::path path;
            ~Temp(){DeleteFileW(path.c_str());}
        } cleanup{part};
        std::ofstream file(part,std::ios::binary);
        if(!file) return reply(client,507);
        size_t done=buffer.size()-(end+4);
        if(done>size)return reply(client,400);
        file.write(buffer.data()+end+4,done);
        if(headers.contains("expect")&&headers.at("expect")=="100-continue") send(client,"HTTP/1.1 100 Continue\r\n\r\n",25,0);
        auto last=Clock::now();
        while(done<size && active() && file){
            int n=recv(client,chunk,int(std::min<size_t>(size-done,sizeof(chunk))),0);
            if(n<=0){
                if(n<0 && WSAGetLastError()==WSAETIMEDOUT && Clock::now()-last<20s)continue;
                return;
            }
            last=Clock::now();file.write(chunk,n);done+=n;
        }
        file.close();
        if(!file || !active() || done!=size)return reply(client,507);
        // Keep Mark of the Web on NTFS and never execute or open the received file.
        {
            std::ofstream mark(fs::path(part.wstring()+L":Zone.Identifier"),std::ios::binary);
            if(mark)mark<<"[ZoneTransfer]\r\nZoneId=3\r\n";
        }
        if(!MoveFileW(part.c_str(),target.c_str())) return reply(client,507);
        received+=done;count++;
        if(!testing)deliver(L"arrived:"+to_wstring(count)+L":"+name);
        reply(client,201);
    }
    void run(int index){
        auto list=adapters();
        if(list.empty()) throw std::runtime_error("network");
        auto adapter=list.at(size_t(index)%list.size());
        Socket listener{socket(AF_INET,SOCK_STREAM,IPPROTO_TCP)};
        sockaddr_in address{};address.sin_family=AF_INET;address.sin_addr.s_addr=adapter.ip;
        BOOL exclusive=TRUE;
        setsockopt(listener.s,SOL_SOCKET,SO_EXCLUSIVEADDRUSE,(char*)&exclusive,sizeof(exclusive));
        if(bind(listener.s,(sockaddr*)&address,sizeof(address)) || listen(listener.s,5)) throw std::runtime_error("listen");
        int length=sizeof(address);
        if(getsockname(listener.s,(sockaddr*)&address,&length)) throw std::runtime_error("address");
        char ip[INET_ADDRSTRLEN]{};
        if(!inet_ntop(AF_INET,&address.sin_addr,ip,sizeof(ip))) throw std::runtime_error("ip");
        host=string(ip)+":"+std::to_string(ntohs(address.sin_port));
        auto resource=FindResourceW(nullptr,MAKEINTRESOURCE(2),RT_HTML);
        if(!resource) throw std::runtime_error("page");
        html.assign((const char*)LockResource(LoadResource(nullptr,resource)),SizeofResource(nullptr,resource));
        string url="http://"+host+"/#"+token;
        if(testing){
            deadline=Clock::now()+25s;
            std::ofstream("obj/loopback.url")<<url;
        }else{
            Object state;
            state.SetNamedValue(L"url",Value::CreateStringValue(winrt::to_hstring(url)));
            state.SetNamedValue(L"name",Value::CreateStringValue(adapter.name));
            state.SetNamedValue(L"more",Value::CreateBooleanValue(list.size()>1));
            deliver(L"share:"+wstring(state.Stringify().c_str()));
        }
        while(active()){
            fd_set readSet;FD_ZERO(&readSet);FD_SET(listener.s,&readSet);
            timeval interval{0,180000};
            auto status=select(0,&readSet,nullptr,nullptr,&interval);
            if(status<0)break;
            if(status==0)continue;
            sockaddr_in peer{};int peerLength=sizeof(peer);
            Socket client{accept(listener.s,(sockaddr*)&peer,&peerLength)};
            if(client.s==INVALID_SOCKET || (peer.sin_addr.s_addr&adapter.mask)!=(adapter.ip&adapter.mask))continue;
            try{serve(client.s);}catch(...){reply(client.s,500);}
            shutdown(client.s,SD_SEND);
            if(testing&&count)break;
        }
    }
};
static int startSession(int index){
    WSADATA data{};
    if(WSAStartup(MAKEWORD(2,2),&data))return 1;
    int status=0;
    try{Session session;session.run(index);if(testing && !session.count)status=2;}catch(...){status=3;}
    WSACleanup();
    return status;
}
static void start(int index){
    if(running.exchange(true))return;
    cancelled=false;
    worker=std::jthread([index]{
        winrt::init_apartment();
        int result=startSession(index);
        running=false;
        deliver(result?L"share:error":L"share:off");
    });
}
static void showFolder(){
    try{
        auto dir=directory();fs::create_directories(dir);
        ShellExecuteW(window,L"open",dir.c_str(),nullptr,nullptr,SW_SHOW);
    }catch(...){post(L"info:Не удалось открыть папку загрузок");}
}
}
