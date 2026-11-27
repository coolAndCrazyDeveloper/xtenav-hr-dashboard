
import type { Employee } from "../types/employee";
import PageHeader from "../components/layout/PageHeader";
import StatusBadge from "../components/employees/StatusBadge";

export default function Actions({ employees }: { employees: Employee[] }) {
  const rows = employees.filter((e) =>
    [e.next_action, e.remarks_1, e.remarks_2, e.addition, e.deduction, e.last_working_day]
      .some((value) => String(value ?? "").trim() !== "" && e.employee_status == "Active") || (e.employee_status == "Hold salary" ) || e.employee_status == "Action Pending"
  );

  return (
    <div className="page-content">
      <PageHeader eyebrow="FOLLOW-UP WORKSPACE" title="Actions & Follow-ups" description="Review next actions, remarks, additions and deduction recorded in the employee sheet." />

      <section className="content-card table-card">
        <div className="filter-toolbar"><span className="result-count">{rows.length} records requiring review</span></div>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Employee</th><th>Status</th><th>Last Working Day</th><th>Addition</th><th>Deduction</th><th>Remark 1</th><th>Remark 2</th><th>Next Action</th></tr></thead>
            <tbody>
              {rows.map((e, i) => (
                <tr key={`${e._row ?? e.employee_id ?? e.employee_name}-${i}`}>
                  <td><div className="employee-cell"><div className="person-avatar">{String(e.employee_name ?? "E").trim().charAt(0).toUpperCase()}</div><div><strong>{String(e.employee_name ?? "Unnamed")}</strong><small>{String(e.department ?? "No department")}</small></div></div></td>
                  <td><StatusBadge status={e.employee_status} /></td>
                  <td>{String(e.last_working_day ?? "—") || "—"}</td>
                  <td>{String(e.addition ?? "—") || "—"}</td>
                  <td>{String(e.deduction ?? "—") || "—"}</td>
                  <td>{String(e.remarks_1 ?? "—") || "—"}</td>
                  <td>{String(e.remarks_2 ?? "—") || "—"}</td>
                  <td>{String(e.next_action ?? "—") || "—"}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={7} className="empty-table">No action-related records found.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}