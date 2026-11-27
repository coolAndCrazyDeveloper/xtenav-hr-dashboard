
import { Download } from "lucide-react";
import type { Employee } from "../types/employee";
import PageHeader from "../components/layout/PageHeader";


export default function Reports({ employees }: { employees: Employee[] }) {
  function exportCsv() {
    if (!employees.length) {
      window.alert("There are no employee records to export.");
      return;
    }

    const headers = [...new Set(employees.flatMap((employee) => Object.keys(employee)))];
    const csvEscape = (value: unknown) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;

    const csv = [
      headers.map(csvEscape).join(","),
      ...employees.map((employee) =>
        headers.map((header) => csvEscape(employee[header])).join(",")
      ),
    ].join("\r\n");

    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" })
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "xten-employee-report.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="page-content">
      <PageHeader eyebrow="DATA & REPORTING" title="Reports & Export" description="Export employee data currently returned by the selected Google Sheet." />

      <div className="report-grid">
        <section className="content-card report-card">
          <div className="report-icon"><Download size={22} /></div>
          <h2>Employee Master Report</h2>
          <p>Export all employee rows and available columns from the selected sheet as a CSV file.</p>
          <div className="report-meta"><span>Total records</span><strong>{employees.length}</strong></div>
          <button className="primary-button" onClick={exportCsv}><Download size={16} /> Export full report</button>
        </section>
      </div>
    </div>
  );
}