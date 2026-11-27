import { RefreshCw, ChevronDown, Menu } from "lucide-react";

interface TopbarProps {
  selectedSheet: string;
  sheetNames: string[];
  onSheetChange: (sheet: string) => void;
  onRefresh: () => void;
  loading: boolean;
  lastUpdated: Date | null;
  userName: string;
  onMenuClick: () => void;
}

export default function Topbar({
  selectedSheet,
  sheetNames,
  onSheetChange,
  onRefresh,
  loading,
  lastUpdated,
  userName,
  onMenuClick,
}: TopbarProps) {
  return (
    <header className="topbar">
      <button className="hamburger-button" onClick={onMenuClick} type="button" aria-label="Toggle menu">
        <Menu size={20} />
      </button>
      
      <div className="topbar-actions">
        <label className="sheet-select-wrap">
          <span>Sheet</span>
          <select
            value={selectedSheet}
            onChange={(event) => onSheetChange(event.target.value)}
          >
            {sheetNames.filter(e=> e !== "Users").map((sheet) => (
              <option key={sheet} value={sheet}>
                {sheet}
              </option>
            ))}
          </select>
          <ChevronDown size={14} className="sheet-chevron" />
        </label>

        <button
          className="icon-button refresh-button"
          type="button"
          onClick={onRefresh}
          disabled={loading}
          title="Refresh employee data"
        >
          <RefreshCw size={17} className={loading ? "spin" : ""} />
        </button>
       
        <div className="user-avatar" title={userName}>
          {userName?.[0]?.toUpperCase()}
        </div>
      </div>

      {lastUpdated && (
        <span className="last-updated">
          Updated{" "}
          {lastUpdated.toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
      )}
    </header>
  );
}
