// A compact "who is here right now" stack for the room header.
// Same presence rule as the responder list: you always count as online.

import { Responder } from "@/lib/api";
import { Avatar } from "@/components/ui/kit";

interface PresenceUser {
  userId: string;
  userName: string;
}

interface Props {
  responders: Responder[];
  onlineUsers: PresenceUser[];
  currentUserId: string | undefined;
}

export function PresenceBar({ responders, onlineUsers, currentUserId }: Props) {
  const onlineIds = new Set(onlineUsers.map((u) => u.userId));
  const online = responders.filter((r) => r.userId === currentUserId || onlineIds.has(r.userId));

  return (
    <div className="flex items-center gap-2.5">
      <div className="flex -space-x-1.5" aria-hidden>
        {online.slice(0, 5).map((r) => (
          <span key={r.userId} className="rounded-md ring-2 ring-background">
            <Avatar name={r.user?.name} size="sm" />
          </span>
        ))}
      </div>
      <p className="tnum text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{online.length}</span> of {responders.length} responders
        online
      </p>
    </div>
  );
}
