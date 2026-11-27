
export function parseDate(value: unknown): Date | null {
  if (!value) return null;

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value;
  }

  const text = String(value).trim();
  if (!text) return null;

  // Supports DD/MM/YYYY and DD-MM-YYYY.
  const match = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);

  if (match) {
    const day = Number(match[1]);
    const month = Number(match[2]) - 1;
    const year = Number(match[3]);
    const date = new Date(year, month, day);

    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month ||
      date.getDate() !== day
    ) {
      return null;
    }

    return date;
  }

  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  const originalDay = result.getDate();

  result.setDate(1);
  result.setMonth(result.getMonth() + months);

  const lastDay = new Date(
    result.getFullYear(),
    result.getMonth() + 1,
    0
  ).getDate();

  result.setDate(Math.min(originalDay, lastDay));
  return result;
}

export function getProbationStatus(doj: unknown): string {
  const joiningDate = parseDate(doj);
  if (!joiningDate) return "-";

  return new Date() < addMonths(joiningDate, 6)
    ? "In-provision"
    : "Provision completed";
}

export function getInsuranceStatus(
  doj: unknown,
  insurance?: unknown
): string {
  if (String(insurance ?? "").trim()) {
    return "Enrolled / Covered"
  }

  const joiningDate = parseDate(doj);
  if (!joiningDate) return "-";

  return new Date() < addMonths(joiningDate, 6)
    ? "Not Eligible"
    : "Eligible for Insurance";
}

export function formatDate(value: unknown): string {
  const date = parseDate(value);
  if (!date) return value ? String(value) : "—";

  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function daysUntil(value: unknown): number | null {
  const date = parseDate(value);
  if (!date) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  date.setHours(0, 0, 0, 0);

  return Math.ceil((date.getTime() - today.getTime()) / 86400000);
}