
import { useMemo, useState } from "react";
import type { Employee } from "../types/employee";
import PageHeader from "../components/layout/PageHeader";
import { formatDate, getInsuranceStatus, getProbationStatus, addMonths, parseDate } from "../utils/dateUtils";

export default function ProbationInsurance({ employees }: { employees: Employee[] }) {
  const [filter, setFilter] = useState("All");

  const rows = useMemo(() => employees.filter((e) => {
    const probation = getProbationStatus(e.doj);
    const insurance = getInsuranceStatus(e.doj, e.insurance);

    if (filter === "In-provision") return probation === "In-provision";
    if (filter === "Provision completed") return probation === "Provision completed";
    if (filter === "Eligible for Insurance") return insurance === "Eligible for Insurance";
    if (filter === "Not Eligible") return insurance === "Not Eligible";
    if (filter === "Enrolled / Covered") return insurance === "Enrolled / Covered";
    return e.employee_status === "Active";
  }), [employees, filter]);

  return (
    <div className="page-content">
      <PageHeader eyebrow="EMPLOYEE MILESTONES" title="Probation & Insurance" description="Review six-month probation status and insurance eligibility based on date of joining." />

      <section className="content-card table-card">
        <div className="filter-toolbar">
          <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter probation and insurance">
            <option>All</option>
            <option>In-provision</option>
            <option>Provision completed</option>
            <option>Eligible for Insurance</option>
            <option>Not Eligible</option>
            <option>Enrolled / Covered</option>
          </select>
          <span className="result-count">{rows.length} records</span>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Employee</th><th>Department</th><th>Joining Date</th><th>Six-Month Date</th><th>Probation</th><th>Increment cycle month</th><th>Insurance Eligibility</th><th>Recorded Insurance Value</th></tr></thead>
            <tbody>
              {rows.map((e, i) => {
                const joiningDate = parseDate(e.doj);
                const sixMonthDate = joiningDate ? addMonths(joiningDate, 6) : null;
                const probation = getProbationStatus(e.doj);
                const insurance = getInsuranceStatus(e.doj, e.insurance);
                return (
                  <tr key={`${e._row ?? e.employee_id ?? e.employee_name}-${i}`}>
                    <td><div className="employee-cell"><div className="person-avatar">{String(e.employee_name ?? "E").trim().charAt(0).toUpperCase()}</div><div><strong>{String(e.employee_name ?? "Unnamed")}</strong><small>#{String(e.employee_id ?? "—")}</small></div></div></td>
                    <td>{String(e.department ?? "—")}</td>
                    <td>{formatDate(e.doj)}</td>
                    <td>{sixMonthDate ? formatDate(sixMonthDate.toISOString()) : "—"}</td>
                    <td><span className={`status-badge ${probation === "In-provision" ? "status-warning" : probation === "-" ? "" : "status-active"}`}>{probation}</span></td>
                    <td>{e.increment_cycle_month}</td>
                    <td><span className={`status-badge ${insurance === "Eligible for Insurance" ? "status-active" : insurance == "Enrolled / Covered" ? "status-primary" : insurance == "-" ? "" : "status-neutral"}`}>{insurance}</span></td>
                    <td>{String(e.insurance ?? "—") || "—"}</td>
                  </tr>
                );
              })}
              {!rows.length && <tr><td colSpan={7} className="empty-table">No matching records.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}