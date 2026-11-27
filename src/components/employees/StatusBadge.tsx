
interface StatusBadgeProps {
  status?: unknown;
}

export default function StatusBadge({ status }: StatusBadgeProps) {
  const value = String(status ?? "Unknown").trim();
  const normalized = value.toLowerCase();

  let className = "status-neutral";
  if (normalized === "active") className = "status-active";
  else if (
    ["dismissed", "exited"].includes(
      normalized
    )
  ) {
    className = "status-exited";
  } else if (normalized === "hold salary" || normalized == "action pending") {
    className = "status-warning";
  }

  return <span className={`status-badge ${className}`}>{value || "Unknown"}</span>;
}