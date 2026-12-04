import { Bell, ChevronDown } from "lucide-react";
import { initials } from "@/lib/customer";

export default function TopBar({ name }: { name: string }) {
  return (
    <div className="cx-topbar">
      <button type="button" className="cx-bell" aria-label="Notifications">
        <Bell size={18} />
      </button>
      <div className="cx-user">
        <span className="cx-avatar">{initials(name)}</span>
        <span className="cx-user-name">{name}</span>
        <ChevronDown size={16} />
      </div>
    </div>
  );
}