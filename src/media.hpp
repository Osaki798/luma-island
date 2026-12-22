#pragma once
using Session = media::GlobalSystemMediaTransportControlsSession;
using Manager = media::GlobalSystemMediaTransportControlsSessionManager;
using Properties = media::GlobalSystemMediaTransportControlsSessionMediaProperties;
using Value = json::JsonValue;
using Object = json::JsonObject;

static wstring artwork(const Properties& properties){
    try{
        auto ref=properties.Thumbnail();
        if(!ref) return {};
        auto stream=ref.OpenReadAsync().get();
        if(!stream || stream.Size()==0 || stream.Size()>2*1024*1024) return {};
        auto count=static_cast<uint32_t>(stream.Size());
        streams::DataReader input(stream.GetInputStreamAt(0));
        if(input.LoadAsync(count).get()!=count) return {};
        auto buffer=input.ReadBuffer(count);
        auto b64=winrt::Windows::Security::Cryptography::CryptographicBuffer::EncodeToBase64String(buffer);
        std::wstring_view bytes(b64);
        const wchar_t* type=bytes.starts_with(L"/9j/")?L"jpeg":bytes.starts_with(L"iVBOR")?L"png":
                            bytes.starts_with(L"UklGR")?L"webp":nullptr;
        if(type) return wstring(L"data:image/")+type+L";base64,"+b64.c_str();
    }catch(...){}
    return {};
}
static wstring sourceName(const Session& session){
    wstring name(session.SourceAppUserModelId().c_str());
    auto pos=name.find_last_of(L"\\/");
    if(pos!=wstring::npos) name.erase(0,pos+1);
    if(name.ends_with(L".exe")) name.resize(name.size()-4);
    if(name.find(L'!')!=wstring::npos){
        name=name.substr(0,name.find(L'_'));
        name=name.substr(name.rfind(L'.')+1);
    }
    if(!name.empty()) name[0]=towupper(name[0]);
    return name.empty()?L"Медиаплеер":name.substr(0,55);
}
struct MediaTask {
    Manager manager{nullptr};
    Session selected{nullptr}, current{nullptr};
    std::vector<Session> sessions;
    wstring previousKey;
    int missing=0;

    static bool command(const Session& player,const wstring &msg){
        if(!player) return false;
        auto info=player.GetPlaybackInfo();
        if(!info || !info.Controls()) return false;
        auto c=info.Controls();
        if(msg==L"play"){
            if(c.IsPlayPauseToggleEnabled()) return player.TryTogglePlayPauseAsync().get();
            if(info.PlaybackStatus()==media::GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing)
                return c.IsPauseEnabled() && player.TryPauseAsync().get();
            return c.IsPlayEnabled() && player.TryPlayAsync().get();
        }
        if(msg==L"prev" && c.IsPreviousEnabled()) return player.TrySkipPreviousAsync().get();
        if(msg==L"next" && c.IsNextEnabled()) return player.TrySkipNextAsync().get();
        if(msg.starts_with(L"seek:") && c.IsPlaybackPositionEnabled()){
            auto t=player.GetTimelineProperties();
            if(!t) return false;
            int s=number(msg.substr(5),8640000);
            if(s<0) return false;
            auto minPos=t.MinSeekTime().count(),maxPos=t.MaxSeekTime().count();
            if(maxPos<=minPos){minPos=t.StartTime().count();maxPos=t.EndTime().count();}
            if(maxPos<=minPos) return false;
            int64_t pos=t.StartTime().count()+int64_t(s)*10000000;
            return player.TryChangePlaybackPositionAsync(std::clamp<int64_t>(pos,minPos,maxPos)).get();
        }
        return false;
    }
    void operator()(const wstring &msg){
        try{
            if(!manager) manager=Manager::RequestAsync().get();
            if(!manager) throw std::runtime_error("manager");
            if(msg.starts_with(L"pick:")){
                int i=number(msg.substr(5),1000);
                selected=i>0 && i<=int(sessions.size())?sessions[i-1]:nullptr;
            }else if(!msg.empty() && !command(current,msg)){
                deliver(L"info:Плеер не выполнил команду");
            }
            sessions.clear();
            json::JsonArray names;
            int pick=0;
            for(auto const& s:manager.GetSessions()){
                sessions.push_back(s);
                names.Append(Value::CreateStringValue(sourceName(s)));
                if(selected && s==selected) pick=int(sessions.size());
            }
            if(!pick) selected=nullptr;
            current=selected?selected:manager.GetCurrentSession();
            if(!current && !sessions.empty()) current=sessions.front();
            if(!current){previousKey.clear();deliver(L"media:{}");return;}
            auto props=current.TryGetMediaPropertiesAsync().get();
            auto info=current.GetPlaybackInfo();
            if(!info || !info.Controls()) throw std::runtime_error("No playback info");
            auto c=info.Controls();
            bool playing=info.PlaybackStatus()==media::GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing;
            Object state;
            state.SetNamedValue(L"sources",names);
            auto text=[&](auto key,const winrt::hstring& value){state.SetNamedValue(key,Value::CreateStringValue(value));};
            auto flag=[&](auto key,bool value){state.SetNamedValue(key,Value::CreateBooleanValue(value));};
            auto num=[&](auto key,double value){state.SetNamedValue(key,Value::CreateNumberValue(value));};
            wstring source=sourceName(current);
            text(L"source",winrt::hstring(source));
            num(L"pick",pick);
            flag(L"playing",playing);
            flag(L"prev",c.IsPreviousEnabled());
            flag(L"next",c.IsNextEnabled());
            flag(L"play",c.IsPlayPauseToggleEnabled() || (playing?c.IsPauseEnabled():c.IsPlayEnabled()));
            if(props){
                text(L"title",props.Title());
                text(L"artist",props.Artist().empty()?props.AlbumArtist():props.Artist());
                text(L"album",props.AlbumTitle());
                auto key=source+L"\n"+props.Title().c_str()+L"\n"+props.Artist().c_str()+L"\n"+props.AlbumTitle().c_str();
                if(key!=previousKey){previousKey=key;missing=0;}
                if(missing<3){
                    auto image=artwork(props);
                    if(!image.empty() || !missing) text(L"cover",winrt::hstring(image));
                    missing=image.empty()?missing+1:3;
                }
            }else previousKey.clear();
            try{
                auto t=current.GetTimelineProperties();
                if(!t) throw std::runtime_error("No timeline");
                double duration=(t.EndTime()-t.StartTime()).count()/1e7;
                double pos=(t.Position()-t.StartTime()).count()/1e7;
                if(playing){
                    double elapsed=(winrt::clock::now()-t.LastUpdatedTime()).count()/1e7;
                    auto speed=info.PlaybackRate();
                    if(elapsed>0 && elapsed<86400) pos+=elapsed*(speed?speed.Value():1);
                }
                if(duration>0 && duration<=8640000){
                    num(L"duration",duration);
                    num(L"position",std::clamp(pos,0.,duration));
                    flag(L"seek",c.IsPlaybackPositionEnabled());
                }
            }catch(...){}
            deliver(L"media:"+wstring(state.Stringify().c_str()));
        }catch(...){
            manager=nullptr;selected=nullptr;current=nullptr;previousKey.clear();
            deliver(L"media:{\"error\":true}");
        }
    }
};
