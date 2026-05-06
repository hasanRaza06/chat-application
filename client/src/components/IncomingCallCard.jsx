export default function IncomingCallCard({ call, onAccept, onDecline }) {
  if (!call) {
    return null;
  }

  return (
    <div className="incoming-call-card">
      <div>
        <p className="eyebrow">Incoming Call</p>
        <h3>{call.fromUser?.name || "Caller"} is calling</h3>
        <p>{call.label || "Join the live room"} • {call.mode}</p>
      </div>
      <div className="incoming-call-actions">
        <button className="primary-button" onClick={onAccept} type="button">
          Join call
        </button>
        <button className="ghost-button" onClick={onDecline} type="button">
          Decline
        </button>
      </div>
    </div>
  );
}
