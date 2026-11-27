import React from "react";

interface EmployeeAction {
  Employee: string;
   Status: string;
  "Last Working Day": string;
  Addition: string;
  Deduction: string;
  "Remark 1": string;
  "Remark 2": string;
  "Next Action": string;
}

interface RecentActionsProps {
  employees: EmployeeAction[];
}

const RecentActions: React.FC<RecentActionsProps> = ({
  employees,
}) => {
  const pendingEmployees = employees.filter((employee) =>
    [
      employee.Status,
      employee["Last Working Day"],
      employee.Addition,
      employee.Deduction,
      employee["Remark 1"],
      employee["Remark 2"],
      employee["Next Action"],
    ].some((value) => String(value ?? "").trim() !== "")
  );

  return (
    <div className="action-card">
      <h3>Action Center</h3>
      <p className="subtitle">Employees requiring action</p>

      {pendingEmployees.length === 0 ? (
        <p className="empty-state">No pending actions</p>
      ) : (
        pendingEmployees.map((employee, index) => (
          <div className="employee-name" key={`${employee.Employee}-${index}`}>
            {employee.Employee}
          </div>
        ))
      )}
    </div>
  );
};

export default RecentActions;