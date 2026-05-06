import { useState, useMemo } from "react";
import { X, Search, Users, Check, Camera } from "lucide-react";

export default function CreateGroupModal({ users, onClose, onSubmit }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [search, setSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const filteredUsers = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        (u.email && u.email.toLowerCase().includes(q))
    );
  }, [users, search]);

  const toggleMember = (userId) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit({ name: name.trim(), description: description.trim(), memberIds: selectedUserIds });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
           <div>
             <h2 style={{ margin: 0, fontSize: '1.2rem' }}>Create New Group</h2>
             <span style={{ fontSize: '0.8rem', color: 'var(--text-soft)' }}>Collaborate with your team</span>
           </div>
           <button onClick={onClose} className="ghost-button" style={{ padding: '0.5rem' }}><X size={20}/></button>
        </header>

        <form onSubmit={handleSubmit} className="group-form">
          <label>
            <span>Group Name</span>
            <input 
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Project Pulse"
              required
            />
          </label>

          <label>
            <span>Description (Optional)</span>
            <textarea 
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this group about?"
              rows={2}
            />
          </label>

          <div className="nav-section" style={{ marginTop: '1rem' }}>
             <div className="section-head">
                <p className="eyebrow" style={{ margin: 0 }}>Add Members</p>
                <div style={{ position: 'relative', width: '200px' }}>
                   <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-soft)' }} />
                   <input 
                     value={search}
                     onChange={(e) => setSearch(e.target.value)}
                     placeholder="Search..."
                     style={{ padding: '0.4rem 0.4rem 0.4rem 2rem', fontSize: '0.8rem', borderRadius: '10px' }}
                   />
                </div>
             </div>

             <div className="member-picker" style={{ maxHeight: '200px', overflowY: 'auto', paddingRight: '0.5rem' }}>
                {filteredUsers.map(u => (
                  <div 
                    key={u.id} 
                    className={`member-option ${selectedUserIds.includes(u.id) ? 'list-item-active' : ''}`}
                    onClick={() => toggleMember(u.id)}
                    style={{ cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <span>{u.name}</span>
                    <div className={`status-dot ${selectedUserIds.includes(u.id) ? 'online' : ''}`}></div>
                  </div>
                ))}
             </div>
          </div>

          <div style={{ display: 'flex', gap: '1rem', marginTop: '1.5rem', justifyContent: 'flex-end' }}>
             <button type="button" className="secondary-button" onClick={onClose}>Cancel</button>
             <button type="submit" className="primary-button" disabled={!name.trim() || submitting}>
               {submitting ? "Creating..." : "Create Group"}
             </button>
          </div>
        </form>
      </div>
    </div>
  );
}
