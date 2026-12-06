import { useState } from "react";
import {
  CheckIcon,
  CopyIcon,
  Loader2Icon,
  MailIcon,
  SearchIcon,
  Trash2Icon,
  UserPlusIcon,
  UsersIcon,
  XIcon,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  useAddParticipant,
  useRemoveInvite,
  useRemoveParticipant,
  useSearchUsers,
} from "../hooks/useSessions";

function AddParticipantModal({ isOpen, onClose, session }) {
  const [searchTerm, setSearchTerm] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [copiedLink, setCopiedLink] = useState(false);

  const { data: usersData, isLoading: loadingUsers } = useSearchUsers(searchTerm, isOpen);
  const addParticipantMutation = useAddParticipant();
  const removeParticipantMutation = useRemoveParticipant();
  const removeInviteMutation = useRemoveInvite();

  if (!isOpen || !session) return null;

  const sessionParticipants =
    session.participants && session.participants.length > 0
      ? session.participants
      : session.participant
      ? [session.participant]
      : [];

  const invitedEmails = session.invitedEmails || [];
  const users = usersData?.users || [];
  const inviteLink = `${window.location.origin}/session/${session._id}`;

  const isAlreadyAdded = (userId) =>
    sessionParticipants.some((p) => p._id === userId) || session.host?._id === userId;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopiedLink(true);
      toast.success("Meeting link copied!");
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      toast.error("Failed to copy link");
    }
  };

  const handleAddByEmail = (e) => {
    e.preventDefault();
    const trimmed = emailInput.trim();
    if (!trimmed) return;

    addParticipantMutation.mutate(
      { id: session._id, email: trimmed },
      {
        onSuccess: () => setEmailInput(""),
      }
    );
  };

  const handleAddUser = (userId) => {
    addParticipantMutation.mutate({ id: session._id, userId });
  };

  const handleRemoveParticipant = (participantId) => {
    removeParticipantMutation.mutate({ id: session._id, participantId });
  };

  const handleRemoveInvite = (email) => {
    removeInviteMutation.mutate({ id: session._id, email });
  };

  return (
    <div className="modal modal-open">
      <div className="modal-box max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserPlusIcon className="w-6 h-6 text-primary" />
            <h3 className="font-bold text-2xl">Add Participants</h3>
          </div>
          <button onClick={onClose} className="btn btn-ghost btn-sm btn-circle">
            <XIcon className="w-5 h-5" />
          </button>
        </div>

        {/* SHAREABLE MEETING LINK */}
        <div className="bg-base-200 rounded-xl p-4 space-y-2">
          <label className="text-sm font-semibold">Share Meeting Link</label>
          <div className="flex gap-2">
            <input
              type="text"
              readOnly
              value={inviteLink}
              className="input input-bordered input-sm flex-1 font-mono text-xs"
            />
            <button onClick={handleCopyLink} className="btn btn-primary btn-sm gap-1.5">
              {copiedLink ? <CheckIcon className="w-4 h-4" /> : <CopyIcon className="w-4 h-4" />}
              {copiedLink ? "Copied" : "Copy Link"}
            </button>
          </div>
        </div>

        {/* ADD BY EMAIL */}
        <form onSubmit={handleAddByEmail} className="space-y-2">
          <label className="text-sm font-semibold flex items-center gap-1.5">
            <MailIcon className="w-4 h-4 text-primary" />
            Add Participant by Email
          </label>
          <div className="flex gap-2">
            <input
              type="email"
              placeholder="participant@example.com"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              className="input input-bordered flex-1"
              required
            />
            <button
              type="submit"
              disabled={addParticipantMutation.isPending || !emailInput.trim()}
              className="btn btn-primary gap-2"
            >
              {addParticipantMutation.isPending ? (
                <Loader2Icon className="w-4 h-4 animate-spin" />
              ) : (
                <UserPlusIcon className="w-4 h-4" />
              )}
              Add
            </button>
          </div>
        </form>

        {/* SEARCH REGISTERED USERS */}
        <div className="space-y-2">
          <label className="text-sm font-semibold flex items-center gap-1.5">
            <SearchIcon className="w-4 h-4 text-primary" />
            Add Registered User
          </label>
          <input
            type="text"
            placeholder="Search by name or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="input input-bordered w-full input-sm"
          />

          <div className="max-h-44 overflow-y-auto space-y-2 pt-1">
            {loadingUsers ? (
              <div className="flex justify-center py-4">
                <Loader2Icon className="w-5 h-5 animate-spin text-primary" />
              </div>
            ) : users.length > 0 ? (
              users.map((u) => {
                const added = isAlreadyAdded(u._id);
                return (
                  <div
                    key={u._id}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-base-200"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-sm truncate">{u.name}</p>
                      <p className="text-xs text-base-content/60 truncate">{u.email}</p>
                    </div>
                    {added ? (
                      <span className="badge badge-success badge-sm">Added</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleAddUser(u._id)}
                        disabled={addParticipantMutation.isPending}
                        className="btn btn-primary btn-xs gap-1"
                      >
                        <UserPlusIcon className="w-3.5 h-3.5" />
                        Add
                      </button>
                    )}
                  </div>
                );
              })
            ) : (
              <p className="text-sm text-base-content/60 text-center py-3">
                No matching registered users found. You can still add them by email above.
              </p>
            )}
          </div>
        </div>

        {/* CURRENT PARTICIPANTS & PENDING INVITES */}
        <div className="space-y-2 border-t border-base-300 pt-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <UsersIcon className="w-4 h-4 text-primary" />
            <span>Session Participants ({1 + sessionParticipants.length})</span>
          </div>

          <div className="space-y-2 max-h-44 overflow-y-auto">
            <div className="flex items-center justify-between p-2 rounded-lg bg-base-200/60">
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{session.host?.name}</p>
                <p className="text-xs text-base-content/60 truncate">{session.host?.email}</p>
              </div>
              <span className="badge badge-primary badge-sm">Host</span>
            </div>

            {sessionParticipants.map((p) => (
              <div
                key={p._id}
                className="flex items-center justify-between p-2 rounded-lg bg-base-200"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{p.name}</p>
                  <p className="text-xs text-base-content/60 truncate">{p.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="badge badge-success badge-sm">Participant</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveParticipant(p._id)}
                    disabled={removeParticipantMutation.isPending}
                    className="btn btn-ghost btn-xs text-error"
                    title="Remove participant"
                  >
                    <Trash2Icon className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}

            {invitedEmails.map((email) => (
              <div
                key={email}
                className="flex items-center justify-between p-2 rounded-lg bg-base-200/80"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{email}</p>
                  <p className="text-xs text-base-content/60">Pending invite</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="badge badge-warning badge-sm">Invited</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveInvite(email)}
                    disabled={removeInviteMutation.isPending}
                    className="btn btn-ghost btn-xs text-error"
                    title="Remove invite"
                  >
                    <Trash2Icon className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="modal-action">
          <button className="btn btn-ghost" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
      <div className="modal-backdrop" onClick={onClose}></div>
    </div>
  );
}

export default AddParticipantModal;
