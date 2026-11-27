
import type { Employee } from "../types/employee";
import PageHeader from "../components/layout/PageHeader";
import StatusBadge from "../components/employees/StatusBadge";
import { formatDate } from "../utils/dateUtils";

export default function ExitManagement({ employees }: { employees: Employee[] }) {
  const exited = employees.filter((e) =>
    ["dismissed", "exited"].includes(
      String(e.employee_status ?? "").toLowerCase()
    )
  );

  return (
    <div className="page-content">
      <PageHeader eyebrow="EMPLOYEE LIFECYCLE" title="Exit Management" description="Review exited employees and their last working day records." />

      <section className="content-card table-card">
        <div className="filter-toolbar"><span className="result-count">{exited.length} exit-related records</span></div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Employee</th><th>Department</th><th>Status</th><th>Date of Joining</th><th>Last Working Day</th><th>Assets Record</th><th>Next Action</th></tr></thead>
            <tbody>
              {exited.map((e, i) => (
                <tr key={`${e._row ?? e.employee_id ?? e.employee_name}-${i}`}>
                  <td><div className="employee-cell"><div className="person-avatar">{String(e.employee_name ?? "E").trim().charAt(0).toUpperCase()}</div><div><strong>{String(e.employee_name ?? "Unnamed")}</strong><small>#{String(e.employee_id ?? "—")}</small></div></div></td>
                  <td>{String(e.department ?? "—")}</td>
                  <td><StatusBadge status={e.employee_status} /></td>
                  <td>{formatDate(e.doj)}</td>
                  <td>{formatDate(e.last_working_day)}</td>
                  <td>{String(e.assets_record ?? "—") || "—"}</td>
                  <td>{String(e.next_action ?? "—") || "—"}</td>
                </tr>
              ))}
              {!exited.length && <tr><td colSpan={7} className="empty-table">No exit-related records found.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}