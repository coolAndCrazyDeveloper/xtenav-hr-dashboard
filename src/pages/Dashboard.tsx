import {
  Users,
  UserCheck,
  UserX,
  ClipboardCheck,
  ShieldCheck,
  CalendarClock,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import type { Employee } from "../types/employee";

import PageHeader from "../components/layout/PageHeader";
import StatCard from "../components/dashboard/StatCard";
import StatusBadge from "../components/employees/StatusBadge";
import { formatDate, getInsuranceStatus, parseDate } from "../utils/dateUtils";


interface Props {
  employees: Employee[];
  onNavigate: (page: "employees" | "probation" | "exits" | "actions" | "reports") => void;
}

export default function Dashboard({ employees, onNavigate }: Props) {
  const active = employees.filter(
    (e) => String(e.employee_status ?? "").toLowerCase() === "active"
  );

  const exited = employees.filter((e) =>
    ["dismissed","exited"].includes(
      String(e.employee_status ?? "").toLowerCase()
    )
  );

  const pending = active.filter((e) =>
    [e.next_action, e.remarks_1, e.remarks_2, e.addition, e.deduction, e.last_working_day]
      .some((value) => String(value ?? "").trim() !== "" && e.employee_status == "Active") || (e.employee_status == "Hold salary" )
  );
  const insurancePending = active.filter(
    (e) => getInsuranceStatus(e.doj, e.insurance) === "Eligible for Insurance"
  );

  const departmentCounts = Object.entries(
    active.reduce<Record<string, number>>((counts, employee) => {
      const department = String(employee.department ?? "Unassigned").trim() || "Unassigned";
      counts[department] = (counts[department] ?? 0) + 1;
      return counts;
    }, {})
  )
    .map(([department, total]) => ({ department, total }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 7);

  const recentJoiners = [...employees]
    .filter((e) => parseDate(e.doj))
    .sort(
      (a, b) =>
        parseDate(b.doj)!.getTime() - parseDate(a.doj)!.getTime()
    )
    .slice(0, 5);

  return (
    <div className="page-content">
      <PageHeader
        eyebrow="PEOPLE OVERVIEW"
        title="Dashboard"
        description="Your employee operations at a glance."
      />

      <div className="stats-grid">
        <StatCard label="Total Employees" value={employees.length} subtitle="All sheet records" icon={Users} color="blue" onClick={() => onNavigate("employees")} />
        <StatCard label="Active Employees" value={active.length} subtitle="Currently active" icon={UserCheck} color="green" onClick={() => onNavigate("employees")} />
        <StatCard label="Exited Employees" value={exited.length} subtitle="Dismissed and exited" icon={UserX} color="orange" onClick={() => onNavigate("exits")} />
        <StatCard label="Pending Actions" value={pending.length} subtitle="Records with next action" icon={ClipboardCheck} color="purple" onClick={() => onNavigate("actions")} />
      </div>

      <div className="dashboard-grid">
        <section className="content-card chart-card">
          <div className="card-heading">
            <div>
              <h2>Employees by Department</h2>
              <p>Active workforce distribution</p>
            </div>
          </div>

          {departmentCounts.length ? (
            <div className="chart-area">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={departmentCounts} margin={{ top: 8, right: 8, left: -20, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e9edf4" />
                  <XAxis dataKey="department" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="total" name="Employees" fill="#4361ee" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer> 
            </div>
          ) : (
            <div className="empty-state">No department data available.</div>
          )}
        </section>

        <section className="content-card">
          <div className="card-heading">
            <div>
              <h2>Action Center</h2>
              <p>Items to review</p>
            </div>
          </div>

          <button className="action-row" onClick={() => onNavigate("actions")}>
            <span className="action-icon orange"><ClipboardCheck size={19} /></span>
            <span className="action-copy"><strong>Pending actions</strong><small>Employees with a next action</small></span>
            <strong className="action-count">{pending.length}</strong>
          </button>

          <button className="action-row" onClick={() => onNavigate("probation")}>
            <span className="action-icon blue"><ShieldCheck size={19} /></span>
            <span className="action-copy"><strong>Insurance review</strong><small>Eligible without a recorded policy value</small></span>
            <strong className="action-count">{insurancePending.length}</strong>
          </button>

          <button className="action-row" onClick={() => onNavigate("probation")}>
            <span className="action-icon purple"><CalendarClock size={19} /></span>
            <span className="action-copy"><strong>Probation & milestones</strong><small>Review joining dates and six-month status</small></span>
            <span className="action-arrow">→</span>
          </button>
        </section>

        <section className="content-card recent-card">
          <div className="card-heading">
            <div>
              <h2>Recent Joiners</h2>
              <p>Latest joining dates recorded in the sheet</p>
            </div>
            <button className="text-button" onClick={() => onNavigate("employees")}>View all →</button>
          </div>

          <div className="simple-list">
            {recentJoiners.length ? recentJoiners.map((employee, index) => (
              <div className="recent-row" key={`${employee._row ?? employee.employee_id ?? employee.employee_name}-${index}`}>
                <div className="person-avatar">{String(employee.employee_name ?? "E").trim().charAt(0).toUpperCase()}</div>
                <div className="person-info">
                  <strong>{String(employee.employee_name ?? "Unnamed employee")}</strong>
                  <small>{String(employee.department ?? "No department")}</small>
                </div>
                <div className="person-meta">
                  <span>{formatDate(employee.doj)}</span>
                  <StatusBadge status={employee.employee_status} />
                </div>
              </div>
            )) : <div className="empty-state">No joining dates found.</div>}
          </div>
        </section>

        <section className="content-card">
          <div className="card-heading">
            <div>
              <h2>Workforce Summary</h2>
              <p>Quick workforce indicators</p>
            </div>
          </div>
          <div className="summary-line"><span>Active workforce</span><strong>{employees.length ? Math.round(active.length / employees.length * 100) : 0}%</strong></div>
          <div className="progress-track"><div style={{ width: `${employees.length ? active.length / employees.length * 100 : 0}%` }} /></div>
          <div className="summary-line"><span>Exited records</span><strong>{exited.length}</strong></div>
          <div className="summary-line"><span>Insurance reviews</span><strong>{insurancePending.length}</strong></div>
          <div className="summary-line"><span>Pending actions</span><strong>{pending.length}</strong></div>
        </section>
      </div>
    </div>
  );
}
