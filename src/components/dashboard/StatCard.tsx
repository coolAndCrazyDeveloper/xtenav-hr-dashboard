
import type { LucideIcon } from "lucide-react";
import { ArrowUpRight } from "lucide-react";

interface StatCardProps {
  label: string;
  value: number | string;
  subtitle: string;
  icon: LucideIcon;
  color: "blue" | "green" | "orange" | "purple";
  onClick?: () => void;
}

export default function StatCard({
  label,
  value,
  subtitle,
  icon: Icon,
  color,
  onClick,
}: StatCardProps) {
  return (
    <button
      type="button"
      className={`stat-card stat-${color}`}
      onClick={onClick}
    >
      <div className="stat-top">
        <span>{label}</span>
        <div className="stat-icon">
          <Icon size={20} />
        </div>
      </div>

      <div className="stat-value">{value}</div>

      <div className="stat-bottom">
        <span>{subtitle}</span>
        <ArrowUpRight size={16} />
      </div>
    </button>
  );
}