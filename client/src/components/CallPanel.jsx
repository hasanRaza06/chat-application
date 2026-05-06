import { useEffect, useRef } from "react";
import { MonitorUp, MonitorOff, PhoneOff, User as UserIcon } from "lucide-react";

function VideoTile({ label, stream, muted = false }) {
  const videoRef = useRef(null);
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream || null;
    }
  }, [stream]);
  return (
    <div className="video-tile">
      <video autoPlay muted={muted} playsInline ref={videoRef} />
      <span>{label}</span>
    </div>
  );
}

export default function CallPanel({
  activeCall,
  localStream,
  remoteUsers,
  participants,
  onLeave,
  onToggleScreenShare,
  screenSharing
}) {
  const localRef = useRef(null);

  useEffect(() => {
    if (localRef.current) {
      localRef.current.srcObject = localStream || null;
    }
  }, [localStream]);

  if (!activeCall) return null;

  const isVideo = activeCall.mode === "video";
  const hasRemote = remoteUsers && remoteUsers.length > 0;

  return (
    <div className="call-panel">

      {/* PiP self-view for video calls */}
      {isVideo && localStream && hasRemote && (
        <div className="video-self-pip">
          <video autoPlay muted playsInline ref={localRef} />
        </div>
      )}

      {/* Main content */}
      {isVideo && hasRemote ? (
        /* Multi-party video grid */
        <div className="video-grid" style={{ flex: 1, width: '100%', maxWidth: '700px', alignSelf: 'center' }}>
          {/* show remote users; local is PiP */}
          {remoteUsers.map(u => (
            <VideoTile key={u.id} label={u.name} stream={u.stream} />
          ))}
        </div>
      ) : (
        /* Avatar + name card (audio call or waiting for peer) */
        <div className="call-contact-section">
          <div className="call-avatar-large">
            <UserIcon size={44} color="#fff" />
          </div>
          <p className="call-contact-name">{activeCall.label}</p>
          <p className="call-contact-status">
            {hasRemote
              ? `${participants.length} participant(s) connected`
              : "Calling…"}
          </p>
          <span className="call-mode-chip">{activeCall.mode}</span>

          {/* Show local video as a small preview when no remote yet */}
          {isVideo && localStream && !hasRemote && (
            <div style={{ width: '180px', height: '240px', borderRadius: '16px', overflow: 'hidden', marginTop: '12px', background: '#0d0d1a', border: '2px solid rgba(255,255,255,0.15)' }}>
              <video autoPlay muted playsInline ref={localRef} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
          )}
        </div>
      )}

      {/* Bottom action buttons */}
      <div className="call-actions">
        {isVideo && (
          <button className="call-action-btn" onClick={onToggleScreenShare} type="button">
            <div className={`call-action-btn-circle ${screenSharing ? 'active' : 'default'}`}>
              {screenSharing ? <MonitorOff size={22} /> : <MonitorUp size={22} />}
            </div>
            <span>{screenSharing ? "Stop Share" : "Share Screen"}</span>
          </button>
        )}

        <button className="call-action-btn" onClick={onLeave} type="button">
          <div className="call-action-btn-circle end">
            <PhoneOff size={26} />
          </div>
          <span style={{ color: 'rgba(255,255,255,0.65)' }}>End</span>
        </button>
      </div>
    </div>
  );
}
