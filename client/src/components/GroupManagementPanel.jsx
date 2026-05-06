import { useState } from "react";

export default function GroupManagementPanel({
  group,
  users,
  onAddMembers,
  onRemoveMember,
  onSaveGroup,
  onDeleteGroup
}) {
  const [name, setName] = useState(group?.name || "");
  const [description, setDescription] = useState(group?.description || "");
  const [selectedMemberIds, setSelectedMemberIds] = useState([]);

  if (!group) {
    return null;
  }

  const availableUsers = users.filter((user) => !group.memberIds.includes(user.id));

  return (
    <div className="admin-card">
      <div className="admin-card-header">
        <div>
          <p className="eyebrow">Admin Controls</p>
          <h3>Manage group</h3>
        </div>
        <button className="danger-button" onClick={() => onDeleteGroup(group.id)} type="button">
          Delete
        </button>
      </div>
      <div className="admin-form-grid">
        <label>
          Group name
          <input value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label>
          Description
          <textarea
            rows="3"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
        <button
          className="secondary-button"
          onClick={() => onSaveGroup(group.id, { name, description })}
          type="button"
        >
          Save details
        </button>
      </div>

      <div className="member-section">
        <h4>Members</h4>
        <div className="member-chip-list">
          {group.memberIds.map((memberId) => {
            const member = users.find((user) => user.id === memberId);
            return (
              <div className="member-chip" key={memberId}>
                <span>{member?.name || memberId}</span>
                <button onClick={() => onRemoveMember(group.id, memberId)} type="button">
                  Remove
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="member-section">
        <h4>Add members</h4>
        <div className="member-picker">
          {availableUsers.map((user) => (
            <label className="member-option" key={user.id}>
              <input
                checked={selectedMemberIds.includes(user.id)}
                onChange={() =>
                  setSelectedMemberIds((prev) =>
                    prev.includes(user.id) ? prev.filter((id) => id !== user.id) : [...prev, user.id]
                  )
                }
                type="checkbox"
              />
              <span>{user.name}</span>
              <small>{user.email}</small>
            </label>
          ))}
        </div>
        <button
          className="primary-button"
          onClick={() => {
            onAddMembers(group.id, selectedMemberIds);
            setSelectedMemberIds([]);
          }}
          type="button"
        >
          Add selected members
        </button>
      </div>
    </div>
  );
}
