import { useState } from "react";
import { Code2Icon, LoaderIcon, MailIcon, PlusIcon, SearchIcon, UserPlusIcon, XIcon } from "lucide-react";
import { PROBLEMS } from "../data/problems";
import { useSearchUsers } from "../hooks/useSessions";

function CreateSessionModal({
  isOpen,
  onClose,
  roomConfig,
  setRoomConfig,
  onCreateRoom,
  isCreating,
}) {
  const problems = Object.values(PROBLEMS);
  const [searchTerm, setSearchTerm] = useState("");
  const [emailInput, setEmailInput] = useState("");

  const { data: usersData, isLoading: loadingUsers } = useSearchUsers(searchTerm, isOpen);
  const users = usersData?.users || [];

  if (!isOpen) return null;

  const selectedUsers = roomConfig.selectedUsers || [];
  const invitedEmails = roomConfig.participantEmails || [];

  const handleAddEmail = (e) => {
    e.preventDefault();
    const trimmed = emailInput.trim().toLowerCase();
    if (!trimmed) return;
    if (
      !invitedEmails.includes(trimmed) &&
      !selectedUsers.some((u) => u.email?.toLowerCase() === trimmed)
    ) {
      setRoomConfig((prev) => ({
        ...prev,
        participantEmails: [...(prev.participantEmails || []), trimmed],
      }));
    }
    setEmailInput("");
  };

  const handleToggleUser = (user) => {
    const exists = selectedUsers.some((u) => u._id === user._id);
    setRoomConfig((prev) => ({
      ...prev,
      selectedUsers: exists
        ? (prev.selectedUsers || []).filter((u) => u._id !== user._id)
        : [...(prev.selectedUsers || []), user],
      participantEmails: (prev.participantEmails || []).filter(
        (email) => email !== user.email?.toLowerCase()
      ),
    }));
  };

  const handleRemoveEmail = (email) => {
    setRoomConfig((prev) => ({
      ...prev,
      participantEmails: (prev.participantEmails || []).filter((e) => e !== email),
    }));
  };

  const totalAdded = selectedUsers.length + invitedEmails.length;

  return (
    <div className="modal modal-open">
      <div className="modal-box max-w-2xl">
        <h3 className="font-bold text-2xl mb-6">Create New Session</h3>

        <div className="space-y-6">
          {/* PROBLEM SELECTION */}
          <div className="space-y-2">
            <label className="label">
              <span className="label-text font-semibold">Select Problem</span>
              <span className="label-text-alt text-error">*</span>
            </label>

            <select
              className="select select-bordered w-full"
              value={roomConfig.problem}
              onChange={(e) => {
                const selectedProblem = problems.find((p) => p.title === e.target.value);
                setRoomConfig((prev) => ({
                  ...prev,
                  difficulty: selectedProblem.difficulty,
                  problem: e.target.value,
                }));
              }}
            >
              <option value="" disabled>
                Choose a coding problem...
              </option>

              {problems.map((problem) => (
                <option key={problem.id} value={problem.title}>
                  {problem.title} ({problem.difficulty})
                </option>
              ))}
            </select>
          </div>

          {/* ADD PARTICIPANTS (OPTIONAL) */}
          <div className="space-y-3">
            <label className="label">
              <span className="label-text font-semibold flex items-center gap-2">
                <UserPlusIcon className="size-4 text-primary" />
                Add Participants (Optional)
              </span>
              <span className="label-text-alt text-base-content/60">
                Or invite after creating
              </span>
            </label>

            {/* Selected participant chips */}
            {totalAdded > 0 && (
              <div className="flex flex-wrap gap-2">
                {selectedUsers.map((u) => (
                  <span key={u._id} className="badge badge-primary gap-1.5 py-3 px-3">
                    <span>{u.name}</span>
                    <button
                      type="button"
                      onClick={() => handleToggleUser(u)}
                      className="hover:text-error"
                    >
                      <XIcon className="size-3.5" />
                    </button>
                  </span>
                ))}
                {invitedEmails.map((email) => (
                  <span key={email} className="badge badge-secondary gap-1.5 py-3 px-3">
                    <MailIcon className="size-3" />
                    <span>{email}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveEmail(email)}
                      className="hover:text-error"
                    >
                      <XIcon className="size-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Add by email */}
            <form onSubmit={handleAddEmail} className="flex gap-2">
              <input
                type="email"
                placeholder="Add participant by email..."
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="input input-bordered input-sm flex-1"
              />
              <button
                type="submit"
                disabled={!emailInput.trim()}
                className="btn btn-outline btn-sm gap-1"
              >
                <PlusIcon className="size-4" />
                Add Email
              </button>
            </form>

            {/* Search registered users */}
            <div className="space-y-2">
              <div className="relative">
                <SearchIcon className="size-4 absolute left-3 top-2.5 text-base-content/50" />
                <input
                  type="text"
                  placeholder="Search registered users..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="input input-bordered input-sm w-full pl-9"
                />
              </div>

              <div className="max-h-32 overflow-y-auto space-y-1.5 bg-base-200/60 rounded-lg p-2">
                {loadingUsers ? (
                  <div className="flex justify-center py-2">
                    <LoaderIcon className="size-4 animate-spin text-primary" />
                  </div>
                ) : users.length > 0 ? (
                  users.map((u) => {
                    const isSelected = selectedUsers.some((s) => s._id === u._id);
                    return (
                      <button
                        type="button"
                        key={u._id}
                        onClick={() => handleToggleUser(u)}
                        className={`w-full flex items-center justify-between p-2 rounded-md text-left text-sm transition-colors ${
                          isSelected ? "bg-primary/15 border border-primary/40" : "hover:bg-base-200"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-medium truncate">{u.name}</p>
                          <p className="text-xs text-base-content/60 truncate">{u.email}</p>
                        </div>
                        <span
                          className={`badge badge-sm ${
                            isSelected ? "badge-primary" : "badge-ghost"
                          }`}
                        >
                          {isSelected ? "Added" : "Select"}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <p className="text-xs text-base-content/60 text-center py-2">
                    No matching users found
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* ROOM SUMMARY */}
          {roomConfig.problem && (
            <div className="alert alert-success">
              <Code2Icon className="size-5" />
              <div>
                <p className="font-semibold">Room Summary:</p>
                <p>
                  Problem: <span className="font-medium">{roomConfig.problem}</span>
                </p>
                <p>
                  Participants:{" "}
                  <span className="font-medium">
                    {totalAdded > 0
                      ? `Host + ${totalAdded} added participant${totalAdded > 1 ? "s" : ""}`
                      : "Open 1-on-1 session (anyone can join, or add later)"}
                  </span>
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="modal-action">
          <button className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>

          <button
            className="btn btn-primary gap-2"
            onClick={onCreateRoom}
            disabled={isCreating || !roomConfig.problem}
          >
            {isCreating ? (
              <LoaderIcon className="size-5 animate-spin" />
            ) : (
              <PlusIcon className="size-5" />
            )}

            {isCreating ? "Creating..." : "Create"}
          </button>
        </div>
      </div>
      <div className="modal-backdrop" onClick={onClose}></div>
    </div>
  );
}
export default CreateSessionModal;
