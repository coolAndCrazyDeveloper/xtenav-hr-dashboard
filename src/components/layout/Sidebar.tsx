import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  LogOut,
  ClipboardList,
  PanelLeftClose,
  PanelLeftOpen,
  LogOutIcon,
  Calculator,
  FileText,
} from "lucide-react";

export type PageName =
  | "dashboard"
  | "employees"
  | "probation"
  | "exits"
  | "actions"
  | "reports"
  | "performance"
  | "addition-deduction"
  | "ctc-calculator";

interface SidebarProps {
  activePage: PageName;
  onNavigate: (page: PageName) => void;
  collapsed: boolean;
  onToggle: () => void;
  userEmail: string;
  onLogout: () => void;
  isOpen: boolean;
  onClose: () => void;
}

const menuItems = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "employees", label: "Employees", icon: Users },
  { id: "actions", label: "Actions & Follow-ups", icon: ClipboardList },
  { id: "probation", label: "Probation & Insurance", icon: ShieldCheck },
  { id: "exits", label: "Exit Management", icon: LogOut },
  { id: "addition-deduction", label: "Addition & Deduction", icon: Calculator },
  { id: "ctc-calculator", label: "CTC Calculator", icon: FileText },
] as const;

export default function Sidebar({
  activePage,
  onNavigate,
  collapsed,
  onToggle,
  userEmail,
  onLogout,
  isOpen,
  onClose,
}: SidebarProps) {
  return (
    <aside className={`sidebar ${collapsed ? "sidebar-collapsed" : ""} ${isOpen ? "sidebar-open" : ""}`}>
      <div className="brand">
        <img src="logo.png" height={30} />
        {!collapsed && (
          <div className="brand-copy">
            <span>People Management</span>
          </div>
        )}
      </div>

      <div className="sidebar-section-label">{!collapsed && "WORKSPACE"}</div>

      <nav className="sidebar-nav">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;

          return (
            <button
              type="button"
              key={item.id}
              className={`nav-item ${active ? "active" : ""}`}
              onClick={() => onNavigate(item.id)}
              title={collapsed ? item.label : undefined}
            >
              <Icon size={19} strokeWidth={1.8} />
              {!collapsed && <span>{item.label}</span>}
            </button>
          );
        })}
      </nav>

      <div className="sidebar-bottom">
        <button className="collapse-button" onClick={onLogout} type="button">
          <LogOutIcon size={18} />
          {!collapsed && <span>Logout</span>}
        </button>
        <button className="collapse-button" onClick={() => { onClose(); onToggle(); }} type="button">
          {collapsed ? (
            <PanelLeftOpen size={18} />
          ) : (
            <PanelLeftClose size={18} />
          )}
          {!collapsed && <span>Collapse sidebar</span>}
        </button>

        {!collapsed && (
          <div className="sidebar-footer">
            <span className="connection-dot" />
            {userEmail}
          </div>
        )}
      </div>
    </aside>
  );
}
