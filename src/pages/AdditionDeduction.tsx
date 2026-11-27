import { useMemo, useState } from "react";
import type { Employee } from "../types/employee";
import {
  updateAdditionDeduction,
  type AdditionDeductionField,
} from "../services/googleSheets";

interface Props {
  employees: Employee[];
  selectedSheet: string;
  onRefresh: () => Promise<void>;
}

interface EditableColumn {
  key: AdditionDeductionField;
  label: string;
  getValue: (employee: Employee) => string;
}

const columns: EditableColumn[] = [
  {
    key: "addition",
    label: "Addition",
    getValue: (employee) => String(employee.addition ?? ""),
  },
  {
    key: "addition_amount",
    label: "Addition Amount",
    getValue: (employee) => String(employee.addition_amount ?? ""),
  },
  {
    key: "deduction",
    label: "Deduction",
    getValue: (employee) =>
      String(employee.deduction ?? employee.deductions ?? ""),
  },
  {
    key: "deduction_amount",
    label: "Deduction Amount",
    getValue: (employee) => String(employee.deduction_amount ?? ""),
  },
  {
    key: "remarks_1",
    label: "Remarks 1",
    getValue: (employee) => String(employee.remarks_1 ?? ""),
  },
  {
    key: "remarks_2",
    label: "Remarks 2",
    getValue: (employee) => String(employee.remarks_2 ?? ""),
  },
];

export default function AdditionDeduction({
  employees,
  selectedSheet,
  onRefresh,
}: Props) {
  const [search, setSearch] = useState("");
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const filteredEmployees = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return employees;

    return employees.filter((employee) =>
      String(employee.employee_name ?? "")
        .toLowerCase()
        .includes(query)
    );
  }, [employees, search]);

  const startEditing = (
    employee: Employee,
    field: EditableColumn
  ) => {
    if (!employee._row) return;

    const key = `${employee._row}-${field.key}`;

    setEditingKey(key);
    setEditValue(field.getValue(employee));
    setMessage("");
    setError("");
  };

  const cancelEditing = () => {
    setEditingKey(null);
    setEditValue("");
  };

  const saveCell = async (
    employee: Employee,
    field: EditableColumn
  ) => {
    if (!employee._row || !selectedSheet) {
      setError("Employee row number or sheet name is missing.");
      return;
    }

    const key = `${employee._row}-${field.key}`;

    try {
      setSavingKey(key);
      setError("");
      setMessage("");

      await updateAdditionDeduction(
        selectedSheet,
        employee._row,
        field.key,
        editValue
      );

      await onRefresh();

      setEditingKey(null);
      setEditValue("");
      setMessage(`${field.label} updated successfully.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update the value."
      );
    } finally {
      setSavingKey(null);
    }
  };

  const renderEditableCell = (
    employee: Employee,
    field: EditableColumn
  ) => {
    const key = `${employee._row}-${field.key}`;
    const isEditing = editingKey === key;
    const isSaving = savingKey === key;
    const value = field.getValue(employee);

    return (
      <td
        key={field.key}
        className="addition-deduction-cell"
        onDoubleClick={() => startEditing(employee, field)}
        title="Double-click to edit"
      >
        {isEditing ? (
          <div className="addition-cell-editor">
            <textarea
              autoFocus
              rows={2}
              value={editValue}
              onChange={(event) => setEditValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") cancelEditing();
              }}
            />

            <div className="addition-cell-actions">
              <button
                type="button"
                className="addition-update-button"
                disabled={isSaving}
                onClick={() => void saveCell(employee, field)}
              >
                {isSaving ? "Saving..." : "Update"}
              </button>

              <button
                type="button"
                className="addition-cancel-button"
                disabled={isSaving}
                onClick={cancelEditing}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="addition-cell-value">
            <span>{value || "—"}</span>
            <small>Double-click to edit</small>
          </div>
        )}
      </td>
    );
  };

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <div className="page-eyebrow">EMPLOYEE MANAGEMENT</div>
          <h1>Addition &amp; Deduction</h1>
          <p>
            Manage employee additions, deductions and remarks.
          </p>
        </div>
      </div>

      <div className="content-card table-card">
        <div className="filter-toolbar">
          <div className="search-field">
            <input
              type="text"
              placeholder="Search employee name..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <span className="result-count">
            {filteredEmployees.length} employees
          </span>
        </div>

        {message && (
          <div className="addition-success-message">{message}</div>
        )}

        {error && (
          <div className="addition-error-message">{error}</div>
        )}

        <div className="table-scroll">
          <table className="data-table addition-deduction-table">
            <thead>
              <tr>
                <th>Employee Name</th>
                {columns.map((column) => (
                  <th key={column.key}>{column.label}</th>
                ))}
              </tr>
            </thead>

            <tbody>
              {filteredEmployees.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length + 1}
                    className="empty-table"
                  >
                    No employees found.
                  </td>
                </tr>
              ) : (
                filteredEmployees.map((employee) => (
                  <tr key={employee._row ?? employee.employee_id}>
                    <td>
                      <div className="employee-cell">
                        <div className="person-avatar">
                          {String(employee.employee_name ?? "E")
                            .trim()
                            .charAt(0)
                            .toUpperCase()}
                        </div>

                        <div>
                          <strong>{employee.employee_name || "—"}</strong>
                          <small>{employee.employee_id || ""}</small>
                        </div>
                      </div>
                    </td>

                    {columns.map((column) =>
                      renderEditableCell(employee, column)
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}