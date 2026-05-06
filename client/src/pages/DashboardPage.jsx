import { useEffect, useRef, useMemo, useState } from "react";
import { Send, Search, MoreVertical, Paperclip, Smile, Mic, CheckCheck, User as UserIcon, LogOut, Plus, X, Image as ImageIcon, File as FileIcon, Phone, Video, Shield, ArrowLeft } from "lucide-react";
import EmojiPicker from "emoji-picker-react";
import { api } from "../lib/api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useCallEngine } from "../hooks/useCallEngine.js";
import CreateGroupModal from "../components/CreateGroupModal.jsx";
import CallPanel from "../components/CallPanel.jsx";
import IncomingCallCard from "../components/IncomingCallCard.jsx";

export default function DashboardPage() {
  const auth = useAuth();
  
  // Guard for context availability
  if (!auth) return <div className="screen-center">Auth context not found.</div>;

  const { user, users = [], groups = [], socket, logout, refreshWorkspace, onlineUserIds = [] } = auth;
  const [activeChat, setActiveChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [search, setSearch] = useState("");
  const [content, setContent] = useState("");
  const [files, setFiles] = useState([]);
  const [sending, setSending] = useState(false);
  const [unreadCounts, setUnreadCounts] = useState({});
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  // Safe Directory Lookup
  const directory = useMemo(() => {
    const list = [user, ...users].filter(Boolean);
    const uMap = {};
    list.forEach(u => { if (u?.id) uMap[u.id] = u; });
    const gMap = {};
    groups.forEach(g => { if (g?.id) gMap[g.id] = g; });
    return { usersById: uMap, groupsById: gMap };
  }, [user, users, groups]);

  const callEngine = useCallEngine(socket, user);
  const remoteUsers = useMemo(() => {
    if (!callEngine?.remoteStreams) return [];
    return Object.entries(callEngine.remoteStreams).map(([userId, stream]) => ({
      id: userId,
      name: directory.usersById[userId]?.name || "Participant",
      stream
    }));
  }, [callEngine?.remoteStreams, directory]);

  const filteredItems = useMemo(() => {
    const q = search.toLowerCase().trim();
    const dms = (users || []).filter(u => u?.name?.toLowerCase().includes(q)).map(u => ({ ...u, type: 'direct' }));
    const gs = (groups || []).filter(g => g?.name?.toLowerCase().includes(q)).map(g => ({ ...g, type: 'group' }));
    return [...gs, ...dms];
  }, [users, groups, search]);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  useEffect(() => {
    if (!socket || !user?.id) return;
    const handleMessage = (msg) => {
      const isDirect = !!msg.toUserId;
      const targetId = isDirect ? (msg.fromUserId === user.id ? msg.toUserId : msg.fromUserId) : msg.groupId;
      const type = isDirect ? 'direct' : 'group';
      if (activeChat?.type === type && activeChat?.id === targetId) {
        setMessages(p => [...p, msg]);
      } else if (msg.fromUserId !== user.id) {
        setUnreadCounts(prev => ({ 
          ...prev, [`${type}:${targetId}`]: (prev[`${type}:${targetId}`] || 0) + 1 
        }));
      }
    };
    socket.on("chat:direct-message", handleMessage);
    socket.on("chat:group-message", handleMessage);
    return () => {
      socket.off("chat:direct-message", handleMessage);
      socket.off("chat:group-message", handleMessage);
    };
  }, [socket, activeChat, user?.id]);

  useEffect(() => {
    async function load() {
      if (!activeChat) return;
      try {
        const path = activeChat.type === "direct" ? `/chats/direct/${activeChat.id}` : `/chats/group/${activeChat.id}`;
        const data = await api.get(path);
        setMessages(data || []);
        setUnreadCounts(p => { 
          const n = { ...p }; 
          delete n[`${activeChat.type}:${activeChat.id}`]; 
          return n; 
        });
      } catch (e) {
        console.error("Failed to load messages", e);
      }
    }
    load();
  }, [activeChat]);

  const onEmojiClick = (emojiData) => {
    setContent(prev => prev + emojiData.emoji);
  };

  const handleFileChange = (e) => {
    const selected = Array.from(e.target.files || []);
    setFiles(prev => [...prev, ...selected]);
  };

  const removeFile = (index) => {
    setFiles(prev => prev.filter((_, i) => i !== index));
  };

  const sendMessage = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!content.trim() && !files.length) return;
    if (sending) return;
    setSending(true);
    try {
      let attachments = [];
      if (files.length) {
        const up = await api.upload("/uploads", files);
        attachments = up.attachments || [];
      }
      const event = activeChat.type === 'direct' ? "chat:direct-send" : "chat:group-send";
      const payload = activeChat.type === 'direct' 
        ? { toUserId: activeChat.id, content, attachments } 
        : { groupId: activeChat.id, content, attachments };
      socket.emit(event, payload);
      setContent("");
      setFiles([]);
      setShowEmoji(false);
    } catch (err) {
      console.error(err);
    } finally {
      setSending(false);
    }
  };

  const startCall = (mode) => {
    if (!activeChat || !user?.id) return;
    const roomId = activeChat.type === 'direct' 
      ? `direct:${[user.id, activeChat.id].sort().join(":")}:${Date.now()}` 
      : `group:${activeChat.id}:${Date.now()}`;
    callEngine.startCall({ 
      roomId, mode, 
      label: activeChat.type === 'direct' ? directory.usersById[activeChat.id]?.name : directory.groupsById[activeChat.id]?.name, 
      targetType: activeChat.type, 
      targetUserId: activeChat.type === 'direct' ? activeChat.id : null, 
      groupId: activeChat.type === 'group' ? activeChat.id : null 
    });
  };

  return (
    <div className={`wa-shell ${activeChat ? 'chat-active' : ''}`}>
      <aside className="wa-sidebar">
        <header className="wa-header">
          <div className="wa-icon-btn">
             <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#6a7175', display: 'grid', placeItems: 'center', fontSize: '1.2rem', color: '#fff' }}>
                {user?.name?.[0]?.toUpperCase() || "?"}
             </div>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="wa-icon-btn" onClick={() => setShowGroupModal(true)} title="New Group"><Plus/></button>
            <button className="wa-icon-btn" title="More options"><MoreVertical/></button>
            <button className="wa-icon-btn" onClick={logout} title="Log Out"><LogOut/></button>
          </div>
        </header>

        <div className="wa-search-bar">
          <div className="wa-search-container">
            <Search size={18} color="var(--wa-text-muted)"/>
            <input placeholder="Search or start new chat" value={search} onChange={e => setSearch(e.target.value)}/>
          </div>
        </div>

        <div className="wa-list">
          {filteredItems.map(item => {
            const key = `${item.type}:${item.id}`;
            const active = activeChat?.id === item.id && activeChat?.type === item.type;
            const online = item.type === 'direct' && onlineUserIds.includes(item.id);
            return (
              <div key={key} className={`wa-item ${active ? 'wa-item-active' : ''}`} onClick={() => setActiveChat({ type: item.type, id: item.id })}>
                <div style={{ width: 49, height: 49, borderRadius: '50%', background: '#6a7175', flexShrink: 0, position: 'relative', display: 'grid', placeItems: 'center', fontSize: '1.2rem', color: '#fff' }}>
                  {item.name?.[0]?.toUpperCase() || "?"}
                  {online && <div style={{ position: 'absolute', bottom: 2, right: 2, width: 12, height: 12, borderRadius: '50%', background: '#00a884', border: '2px solid var(--wa-bg-panel)' }}></div>}
                </div>
                <div style={{ marginLeft: 15, flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: 'var(--wa-text-title)', fontWeight: 500 }}>{item.name}</span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--wa-text-muted)' }}>12:45 PM</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
                    <p style={{ fontSize: '0.85rem', color: 'var(--wa-text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', margin: 0 }}>
                      {item.type === 'group' ? 'Sent a message' : (online ? 'online' : 'click here for info')}
                    </p>
                    {unreadCounts[key] > 0 && <span style={{ background: '#00a884', color: '#fff', borderRadius: '50%', width: 22, height: 22, fontSize: '0.75rem', display: 'grid', placeItems: 'center', fontWeight: 'bold' }}>{unreadCounts[key]}</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </aside>

      <main className="wa-main">
        {!activeChat ? (
          <div className="wa-intro-screen" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 40 }}>
             <img src="https://static.whatsapp.net/rsrc.php/v3/y6/r/wa669ae5bc9.png" alt="intro" style={{ width: 300, marginBottom: 40 }}/>
             <h1 style={{ color: 'var(--wa-text-title)', fontWeight: 300, fontSize: '2rem' }}>WhatsApp Web</h1>
             <p style={{ color: 'var(--wa-text-muted)', marginTop: 15, fontSize: '0.9rem', maxWidth: 450 }}>Start messaging right here and right now. Connect with your friends and share your world.</p>
             <div style={{ marginTop: 'auto', color: 'var(--wa-text-muted)', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: 8 }}>
                <Shield size={14}/> End-to-end encrypted
             </div>
          </div>
        ) : (
          <>
            <header className="wa-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <button className="wa-icon-btn wa-back-btn" onClick={() => setActiveChat(null)}><ArrowLeft size={20}/></button>
                <div style={{ width: 40, height: 40, borderRadius: '50%', background: '#6a7175', display: 'grid', placeItems: 'center', color: '#fff' }}>
                  {(activeChat.type === 'direct' ? directory.usersById[activeChat.id]?.name : directory.groupsById[activeChat.id]?.name)?.[0]?.toUpperCase() || "?"}
                </div>
                <div>
                   <h3 style={{ fontSize: '1rem', color: 'var(--wa-text-title)', margin: 0 }}>{activeChat.type === 'direct' ? directory.usersById[activeChat.id]?.name : directory.groupsById[activeChat.id]?.name}</h3>
                   <span style={{ fontSize: '0.75rem', color: 'var(--wa-text-muted)' }}>{activeChat.type === 'direct' && onlineUserIds.includes(activeChat.id) ? 'online' : 'click here for info'}</span>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button className="wa-icon-btn" onClick={() => startCall('audio')} title="Voice Call"><Phone size={20}/></button>
                <button className="wa-icon-btn" onClick={() => startCall('video')} title="Video Call"><Video size={21}/></button>
                <button className="wa-icon-btn" title="Search"><Search size={20}/></button>
                <button className="wa-icon-btn" title="Menu"><MoreVertical size={20}/></button>
              </div>
            </header>

            <div className="wa-message-area">
              {messages.map(m => (
                <div key={m.id} className={`wa-bubble ${m.fromUserId === user?.id ? 'wa-bubble-self' : 'wa-bubble-other'}`}>
                  {activeChat.type === 'group' && m.fromUserId !== user?.id && <small style={{ color: '#eb5524', fontWeight: 600, display: 'block', marginBottom: 2 }}>{directory.usersById[m.fromUserId]?.name}</small>}
                  {m.attachments?.length > 0 && (
                    <div style={{ display: 'grid', gap: 4, marginBottom: 6 }}>
                       {m.attachments.map(at => (
                          <div key={at.id} style={{ background: 'rgba(0,0,0,0.1)', borderRadius: 4, padding: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
                             <FileIcon size={16}/>
                             <span style={{ fontSize: '0.8rem' }}>{at.filename}</span>
                          </div>
                       ))}
                    </div>
                  )}
                  <div style={{ position: 'relative' }}>
                    <p style={{ margin: 0, paddingRight: 60 }}>{m.content}</p>
                    <div style={{ position: 'absolute', bottom: -4, right: 0, display: 'flex', alignItems: 'center', gap: 3 }}>
                       <span style={{ fontSize: '0.65rem', color: m.fromUserId === user?.id ? 'rgba(255,255,255,0.6)' : 'var(--wa-text-muted)' }}>
                         {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                       </span>
                       {m.fromUserId === user?.id && <CheckCheck size={14} color="#53bdeb" />}
                    </div>
                  </div>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>

            {files.length > 0 && (
              <div className="wa-attachment-preview">
                 {files.map((f, i) => (
                    <div key={i} className="wa-chip">
                       {f.type.startsWith('image/') ? <ImageIcon size={14}/> : <FileIcon size={14}/>}
                       <span>{f.name}</span>
                       <X size={12} cursor="pointer" onClick={() => removeFile(i)}/>
                    </div>
                 ))}
              </div>
            )}

            <footer className="wa-footer">
               <button type="button" className="wa-icon-btn" onClick={() => setShowEmoji(!showEmoji)}><Smile size={26}/></button>
               <button type="button" className="wa-icon-btn" onClick={() => fileInputRef.current.click()}><Paperclip size={24}/></button>
               <input type="file" multiple hidden ref={fileInputRef} onChange={handleFileChange} />
               <input 
                 className="wa-composer" 
                 placeholder="Type a message" 
                 value={content}
                 onChange={e => setContent(e.target.value)}
                 onKeyDown={e => e.key === 'Enter' && sendMessage()}
               />
               {content.trim() || files.length > 0 ? (
                 <button type="button" className="wa-icon-btn" onClick={sendMessage}><Send size={26} color="var(--wa-primary)"/></button>
               ) : (
                 <button type="button" className="wa-icon-btn"><Mic size={26}/></button>
               )}
            </footer>

            {showEmoji && (
              <div className="emoji-picker-container">
                <EmojiPicker theme="dark" onEmojiClick={onEmojiClick} width={350} height={400}/>
              </div>
            )}
          </>
        )}
      </main>

      <IncomingCallCard call={callEngine.incomingCall} onAccept={callEngine.acceptIncomingCall} onDecline={callEngine.declineIncomingCall} />
      {showGroupModal && <CreateGroupModal onClose={() => setShowGroupModal(false)} onSubmit={async (p) => { await api.post("/groups", p); setShowGroupModal(false); refreshWorkspace(); }} users={users} />}
    
      {callEngine.activeCall && (
        <div style={{ position: 'absolute', top: 20, right: 20, width: 350, bottom: 20, zIndex: 1000 }}>
           <CallPanel 
              activeCall={callEngine.activeCall} 
              localStream={callEngine.localStream} 
              onLeave={() => { callEngine.leaveCall(); refreshWorkspace(); }} 
              participants={callEngine.participants} 
              remoteUsers={remoteUsers} 
            />
        </div>
      )}
    </div>
  );
}
