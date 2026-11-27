import {
  useMemo,
  useState,
  useOptimistic,
  startTransition,
  type FormEvent,
  type CSSProperties,
  useEffect,
} from "react";

import {
  Download,
  Search,
  CalendarDays,
  UserPlus,
  X,
  Mail,
} from "lucide-react";

import type { Employee } from "../types/employee";

import PageHeader from "../components/layout/PageHeader";
import StatusBadge from "../components/employees/StatusBadge";
import { formatDate } from "../utils/dateUtils";
import form11PdfUrl from "../assets/doc/EPFO Form11.pdf?url";

interface Props {
  employees: Employee[];

  onChangeStatus: (employee: Employee, status: string) => Promise<void>;

  onChangeLastWorkingDay: (employee: Employee, date: string) => Promise<void>;

  onAddEmployee: (employee: Employee) => Promise<void>;

  onSendEmployeeEmail: (data: {
    employee: Employee;
    employeeName: string;
    recipientEmail: string;
    mailType: "form11" | "form16";
    attachmentBase64: string;
    attachmentFileName: string;
  }) => Promise<void>;
}

type OptimisticUpdate =
  | { employeeKey: string; status: string }
  | { employeeKey: string; lastWorkingDay: string };

function getEmployeeKey(employee: Employee): string {
  return String(
    employee._row ?? employee.employee_id ?? employee.employee_name,
  );
}

async function loadForm11AsBase64(): Promise<string> {
  const response = await fetch(form11PdfUrl);

  if (!response.ok) {
    throw new Error(
      "Unable to load EPF Form 11 PDF. Please check the file path.",
    );
  }

  const blob = await response.blob();

  if (blob.size > 10 * 1024 * 1024) {
    throw new Error("EPF Form 11 PDF must be smaller than 10 MB.");
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const result = String(reader.result ?? "");
      const base64 = result.split(",")[1];

      if (!base64) {
        reject(new Error("Unable to convert EPF Form 11 PDF."));
        return;
      }

      resolve(base64);
    };

    reader.onerror = () => reject(new Error("Unable to read EPF Form 11 PDF."));
    reader.readAsDataURL(blob);
  });
}

async function loadFileAsBase64(file: File): Promise<string> {
  if (file.type !== "application/pdf") {
    throw new Error("Please select a PDF file only.");
  }

  if (file.size > 10 * 1024 * 1024) {
    throw new Error("PDF must be smaller than 10 MB.");
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      const result = String(reader.result ?? "");
      const base64 = result.split(",")[1];

      if (!base64) {
        reject(new Error("Unable to convert PDF."));
        return;
      }

      resolve(base64);
    };

    reader.onerror = () => {
      reject(new Error("Unable to read PDF."));
    };

    reader.readAsDataURL(file);
  });
}

function toInputDate(value: unknown): string {
  if (value == null || value === "") return "";

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, "0");
    const day = String(value.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  const text = String(value).trim();

  if (!text) return "";

  const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  const dmyMatch = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);

  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);

    const date = new Date(year, month - 1, day);

    if (
      date.getFullYear() === year &&
      date.getMonth() === month - 1 &&
      date.getDate() === day
    ) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  return "";
}

export default function Employees({
  employees,
  onChangeStatus,
  onChangeLastWorkingDay,
  onAddEmployee,
  onSendEmployeeEmail,
}: Props) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [department, setDepartment] = useState("All");
  const [location, setLocation] = useState("All");
  const [workStatus, setWorkStatus] = useState("All");
  const [manager, setManager] = useState("All");
  const [gender, setGender] = useState("All");

  // Add Employee Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isAddingEmployee, setIsAddingEmployee] = useState(false);
  const [addEmployeeError, setAddEmployeeError] = useState("");

  const [newEmployee, setNewEmployee] = useState({
    employee_name: "",
    email: "",
    gender: "",
    department: "",
    location: "",
    work_status: "",
    manager: "",
    doj: "",
    employee_status: "Active",
  });

  // One-click EPF Form 11 email status
  const [sendingEmailEmployee, setSendingEmailEmployee] = useState<
    string | null
  >(null);

  const [emailFeedback, setEmailFeedback] = useState<
    Record<string, { type: "success" | "error"; message: string }>
  >({});

  // Email selection modal
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);

  const [selectedEmailEmployee, setSelectedEmailEmployee] =
    useState<Employee | null>(null);

  const [selectedMailType, setSelectedMailType] = useState<"form11" | "form16">(
    "form11",
  );

  const [form16File, setForm16File] = useState<File | null>(null);

  const [emailModalError, setEmailModalError] = useState("");

  const [isSendingSelectedEmail, setIsSendingSelectedEmail] = useState(false);

  const [updatingEmployee, setUpdatingEmployee] = useState<string | null>(null);

  const [updatingDate, setUpdatingDate] = useState<string | null>(null);

  const [draftDates, setDraftDates] = useState<Record<string, string>>({});

  const [dateErrors, setDateErrors] = useState<Record<string, string>>({});

  const [dateSuccess, setDateSuccess] = useState<Record<string, string>>({});

  // Automatically remove successful email messages after 5 seconds
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];

    Object.entries(emailFeedback).forEach(([employeeKey, feedback]) => {
      if (feedback.type === "success") {
        const timer = setTimeout(() => {
          setEmailFeedback((previous) => {
            const next = { ...previous };

            // Remove only if the current message is still the same success message
            if (
              next[employeeKey]?.type === "success" &&
              next[employeeKey]?.message === feedback.message
            ) {
              delete next[employeeKey];
            }

            return next;
          });
        }, 5000);

        timers.push(timer);
      }
    });

    return () => {
      timers.forEach(clearTimeout);
    };
  }, [emailFeedback]);

  // Generate next employee ID
  const nextEmployeeId = useMemo(() => {
    const highestId = employees.reduce((highest, employee) => {
      const id = Number(employee.employee_id);

      return Number.isFinite(id) ? Math.max(highest, id) : highest;
    }, 0);

    return String(highestId + 1);
  }, [employees]);

  // Optimistic employee updates
  const [optimisticEmployees, setOptimisticEmployees] = useOptimistic(
    employees,
    (currentEmployees, update: OptimisticUpdate) =>
      currentEmployees.map((employee) => {
        const key = getEmployeeKey(employee);

        if (key !== update.employeeKey) return employee;

        if ("status" in update) {
          return {
            ...employee,
            employee_status: update.status,
          };
        }

        return {
          ...employee,
          last_working_day: update.lastWorkingDay,
        };
      }),
  );

  // Dropdown filters
  const departments = [
    ...new Set(
      optimisticEmployees
        .map((employee) => String(employee.department ?? "").trim())
        .filter(Boolean),
    ),
  ].sort();

  const locations = [
    ...new Set(
      optimisticEmployees
        .map((employee) => String(employee.location ?? "").trim())
        .filter(Boolean),
    ),
  ].sort();

  const workStatuses = [
    ...new Set(
      optimisticEmployees
        .map((employee) => String(employee.work_status ?? "").trim())
        .filter(Boolean),
    ),
  ].sort();

  const managers = [
    ...new Set(
      optimisticEmployees
        .map((employee) => String(employee.manager ?? "").trim())
        .filter(Boolean),
    ),
  ].sort();

  // Filter employees
  const filtered = useMemo(() => {
    const query = search.toLowerCase().trim();

    return optimisticEmployees.filter((employee) => {
      const searchable = [
        employee.employee_id,
        employee.employee_name,
        employee.email,
        employee.department,
        employee.manager,
        employee.employee_status,
        employee.work_status,
        employee.location,
        employee.next_action,
      ]
        .map((value) => String(value ?? ""))
        .join(" ")
        .toLowerCase();

      const matchesSearch = !query || searchable.includes(query);

      const matchesStatus =
        status === "All" || String(employee.employee_status ?? "") === status;

      const matchesDepartment =
        department === "All" ||
        String(employee.department ?? "") === department;

      const matchesLocation =
        location === "All" ||
        String(employee.location ?? "").trim() === location;

      const matchesWorkStatus =
        workStatus === "All" ||
        String(employee.work_status ?? "").trim() === workStatus;

      const matchesManager =
        manager === "All" || String(employee.manager ?? "").trim() === manager;

      const matchesGender =
        gender === "All" || String(employee.gender ?? "").trim() === gender;
        

      return (
        matchesSearch &&
        matchesStatus &&
        matchesDepartment &&
        matchesLocation &&
        matchesWorkStatus &&
        matchesManager &&
        matchesGender
      );
    });
  }, [
    optimisticEmployees,
    search,
    status,
    department,
    location,
    workStatus,
    manager,
    gender
  ]);

  // Export CSV
  function exportCsv() {
    const headers = [
      "Employee ID",
      "Employee Name",
      "Email",
      "Department",
      "Manager",
      "Date of Joining",
      "Status",
      "Last Working Day",
      "Insurance",
    ];

    const rows = filtered.map((employee) => [
      employee.employee_id,
      employee.employee_name,
      employee.email,
      employee.department,
      employee.manager,
      employee.doj,
      employee.employee_status,
      employee.last_working_day,
      employee.insurance,
    ]);

    const escape = (value: unknown) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;

    const csv = [headers, ...rows]
      .map((row) => row.map(escape).join(","))
      .join("\r\n");

    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + csv], {
        type: "text/csv;charset=utf-8;",
      }),
    );

    const link = document.createElement("a");
    link.href = url;
    link.download = "employee-directory.csv";
    link.click();

    URL.revokeObjectURL(url);
  }

  // Add employee
  function closeAddEmployeeModal() {
    if (isAddingEmployee) return;

    setIsAddModalOpen(false);
    setAddEmployeeError("");
  }

  async function handleAddEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAddEmployeeError("");

    if (!newEmployee.employee_name.trim()) {
      setAddEmployeeError("Please enter the employee name.");
      return;
    }

    if (
      !newEmployee.email.trim() ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmployee.email.trim())
    ) {
      setAddEmployeeError("Please enter a valid employee email address.");
      return;
    }

    setIsAddingEmployee(true);

    try {
      await onAddEmployee({
        employee_id: nextEmployeeId,
        employee_name: newEmployee.employee_name.trim(),
        email: newEmployee.email.trim(),
        gender: newEmployee.gender,
        department: newEmployee.department.trim(),
        location: newEmployee.location.trim(),
        work_status: newEmployee.work_status.trim(),
        manager: newEmployee.manager.trim(),
        doj: newEmployee.doj,
        employee_status: "Active",
      });

      setNewEmployee({
        employee_name: "",
        email: "",
        gender: "",
        department: "",
        location: "",
        work_status: "",
        manager: "",
        doj: "",
        employee_status: "Active",
      });

      setIsAddModalOpen(false);
    } catch (error) {
      setAddEmployeeError(
        error instanceof Error ? error.message : "Unable to add employee.",
      );
    } finally {
      setIsAddingEmployee(false);
    }
  }

  // Update employee status
  async function handleStatusChange(employee: Employee, newStatus: string) {
    const employeeKey = getEmployeeKey(employee);

    setUpdatingEmployee(employeeKey);

    try {
      await new Promise<void>((resolve, reject) => {
        startTransition(async () => {
          setOptimisticEmployees({
            employeeKey,
            status: newStatus,
          });

          try {
            await onChangeStatus(employee, newStatus);
            resolve();
          } catch (error) {
            reject(error);
          }
        });
      });
    } catch (error) {
      window.alert(
        error instanceof Error
          ? error.message
          : "Unable to update employee status.",
      );
    } finally {
      setUpdatingEmployee(null);
    }
  }

  // Update Last Working Day
  async function handleLastWorkingDaySave(employee: Employee) {
    const employeeKey = getEmployeeKey(employee);

    const date =
      draftDates[employeeKey] ?? toInputDate(employee.last_working_day);

    if (!date) {
      setDateErrors((previous) => ({
        ...previous,
        [employeeKey]: "Please select a date.",
      }));
      return;
    }

    setUpdatingDate(employeeKey);

    setDateErrors((previous) => ({
      ...previous,
      [employeeKey]: "",
    }));

    setDateSuccess((previous) => ({
      ...previous,
      [employeeKey]: "",
    }));

    try {
      await onChangeLastWorkingDay(employee, date);

      setDraftDates((previous) => {
        const next = { ...previous };
        delete next[employeeKey];
        return next;
      });

      setDateSuccess((previous) => ({
        ...previous,
        [employeeKey]: "Saved successfully",
      }));
    } catch (error) {
      setDateErrors((previous) => ({
        ...previous,
        [employeeKey]:
          error instanceof Error
            ? error.message
            : "Unable to update Last Working Day.",
      }));
    } finally {
      setUpdatingDate(null);
    }
  }

  // Send fixed EPF Form 11 email with the bundled PDF attachment.
  // async function handleSendEmail(employee: Employee) {
  //   const employeeKey = getEmployeeKey(employee);
  //   const employeeName = String(employee.employee_name ?? "").trim();
  //   const recipientEmail = String(employee.email ?? "").trim();

  //   if (!employeeName) {
  //     setEmailFeedback((previous) => ({
  //       ...previous,
  //       [employeeKey]: { type: "error", message: "Employee name is missing." },
  //     }));
  //     return;
  //   }

  //   if (!recipientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
  //     setEmailFeedback((previous) => ({
  //       ...previous,
  //       [employeeKey]: {
  //         type: "error",
  //         message: "A valid employee email address is missing.",
  //       },
  //     }));
  //     return;
  //   }

  //   setSendingEmailEmployee(employeeKey);
  //   setEmailFeedback((previous) => {
  //     const next = { ...previous };
  //     delete next[employeeKey];
  //     return next;
  //   });

  //   try {
  //     const attachmentBase64 = await loadForm11AsBase64();

  //     await onSendEmployeeEmail({
  //       employee,
  //       employeeName,
  //       recipientEmail,
  //       attachmentBase64,
  //     });

  //     setEmailFeedback((previous) => ({
  //       ...previous,
  //       [employeeKey]: { type: "success", message: "Email sent successfully." },
  //     }));
  //   } catch (error) {
  //     setEmailFeedback((previous) => ({
  //       ...previous,
  //       [employeeKey]: {
  //         type: "error",
  //         message:
  //           error instanceof Error ? error.message : "Unable to send email.",
  //       },
  //     }));
  //   } finally {
  //     setSendingEmailEmployee(null);
  //   }
  // }

  // Open email selection modal
  function handleSendEmail(employee: Employee) {
    setSelectedEmailEmployee(employee);
    setSelectedMailType("form11");
    setForm16File(null);
    setEmailModalError("");
    setIsEmailModalOpen(true);
  }

  // Close email modal
  function closeEmailModal() {
    if (isSendingSelectedEmail) return;

    setIsEmailModalOpen(false);
    setSelectedEmailEmployee(null);
    setForm16File(null);
    setEmailModalError("");
  }

  // Send selected email
  async function handleConfirmSendEmail() {
    if (!selectedEmailEmployee) return;

    const employee = selectedEmailEmployee;

    const employeeKey = getEmployeeKey(employee);
    const employeeName = String(employee.employee_name ?? "").trim();
    const recipientEmail = String(employee.email ?? "").trim();

    if (!employeeName) {
      setEmailModalError("Employee name is missing.");
      return;
    }

    if (!recipientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) {
      setEmailModalError("Valid employee email address is missing.");
      return;
    }

    if (selectedMailType === "form16" && !form16File) {
      setEmailModalError("Please attach the employee's Form 16 PDF.");
      return;
    }

    const mailType = selectedMailType;

    const confirmationMessage =
      `Are you sure you want to send ${
        mailType === "form11" ? "EPFO Form 11" : "Form 16"
      } email?\n\n` +
      `Employee: ${employeeName}\n` +
      `Email: ${recipientEmail}\n` +
      `Attachment: ${
        mailType === "form11" ? "EPFO Form11.pdf" : form16File?.name
      }`;

    // Confirmation before sending
    if (!window.confirm(confirmationMessage)) {
      return;
    }

    setIsSendingSelectedEmail(true);
    setSendingEmailEmployee(employeeKey);
    setEmailModalError("");

    try {
      let attachmentBase64 = "";
      let attachmentFileName = "";

      if (mailType === "form11") {
        // Existing fixed EPFO Form 11 PDF
        attachmentBase64 = await loadForm11AsBase64();
        attachmentFileName = "EPFO Form11.pdf";
      } else {
        // Employee-specific Form 16 PDF
        if (!form16File) {
          throw new Error("Form 16 PDF is missing.");
        }

        attachmentBase64 = await loadFileAsBase64(form16File);
        attachmentFileName = form16File.name;
      }

      // Same API function for both email types
      await onSendEmployeeEmail({
        employee,
        employeeName,
        recipientEmail,
        mailType,
        attachmentBase64,
        attachmentFileName,
      });

      setEmailFeedback((previous) => ({
        ...previous,
        [employeeKey]: {
          type: "success",
          message:
            mailType === "form11"
              ? "EPFO Form 11 email sent successfully."
              : "Form 16 email sent successfully.",
        },
      }));

      closeEmailModal();
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unable to send email.";

      setEmailFeedback((previous) => ({
        ...previous,
        [employeeKey]: {
          type: "error",
          message: errorMessage,
        },
      }));

      setEmailModalError(errorMessage);
    } finally {
      setIsSendingSelectedEmail(false);
      setSendingEmailEmployee(null);
    }
  }

  return (
    <div className="page-content">
      <PageHeader
        eyebrow="PEOPLE DIRECTORY"
        title="Employees"
        description="Search and manage employee records from your connected Google Sheet."
        action={
          <div
            style={{
              display: "flex",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              className="primary-button"
              onClick={() => setIsAddModalOpen(true)}
            >
              <UserPlus size={16} />
              Add Employee
            </button>

            <button
              type="button"
              className="primary-button"
              onClick={exportCsv}
            >
              <Download size={16} />
              Export CSV
            </button>
          </div>
        }
      />

      <section className="content-card table-card">
        {/* Filters */}
        <div className="filter-toolbar">
          <div className="search-field">
            <Search size={17} />

            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name, ID, manager..."
            />
          </div>

          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            aria-label="Filter by status"
          >
            <option>All</option>
            <option>Active</option>
            <option>Action Pending</option>
            <option>Dismissed</option>
            <option>Hold salary</option>
          </select>

          <select
            value={department}
            onChange={(event) => setDepartment(event.target.value)}
            aria-label="Filter by department"
          >
            <option>All</option>
            {departments.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <select
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            aria-label="Filter by location"
          >
            <option value="All">All Locations</option>
            {locations.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <select
            value={workStatus}
            onChange={(event) => setWorkStatus(event.target.value)}
            aria-label="Filter by work status"
          >
            <option value="All">All Work Statuses</option>
            {workStatuses.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <select
            value={manager}
            onChange={(event) => setManager(event.target.value)}
            aria-label="Filter by manager"
          >
            <option value="All">All Managers</option>
            {managers.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <select
            value={gender}
            onChange={(event) => setGender(event.target.value)}
            aria-label="Filter by gender"
          >
            <option value="All">All Genders</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
          </select>

          <span className="result-count">
            <b>{filtered.length} records</b>
          </span>
        </div>

        {/* Employee Table */}
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Mail</th>
                <th>Location</th>
                <th>Work Status</th>
                <th>Department</th>
                <th>Manager</th>
                <th>Joining Date</th>
                <th>Status</th>
                <th>Last Working Day</th>
                <th>Update Status</th>
              </tr>
            </thead>

            <tbody>
              {filtered.map((employee, index) => {
                const employeeKey = getEmployeeKey(employee);

                const isUpdatingStatus = updatingEmployee === employeeKey;

                const isUpdatingDate = updatingDate === employeeKey;

                const savedDate = toInputDate(employee.last_working_day);

                const dateValue = draftDates[employeeKey] ?? savedDate;

                const hasDateChanged = dateValue !== savedDate;

                return (
                  <tr key={`${employeeKey}-${index}`}>
                    <td>
                      <div className="employee-cell">
                        <div className="person-avatar">
                          {String(employee.employee_name ?? "E")
                            .trim()
                            .charAt(0)
                            .toUpperCase()}
                        </div>

                        <div>
                          <strong>
                            {String(employee.employee_name ?? "Unnamed")}
                          </strong>

                          <small>#{String(employee.employee_id ?? "—")}</small>
                        </div>
                      </div>
                    </td>
                    {/* Send Email Button */}
                    <td>
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={
                          !employee.email ||
                          sendingEmailEmployee === employeeKey
                        }
                        onClick={() => handleSendEmail(employee)}
                        title="Send employee email"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          whiteSpace: "nowrap",
                        }}
                      >
                        <Mail size={15} />
                        {sendingEmailEmployee === employeeKey
                          ? "Sending..."
                          : ""}
                      </button>
                      {emailFeedback[employeeKey] && (
                        <small
                          role="status"
                          style={{
                            display: "block",
                            marginTop: 5,
                            color:
                              emailFeedback[employeeKey].type === "success"
                                ? "#15803d"
                                : "#dc2626",
                            maxWidth: 190,
                          }}
                        >
                          {emailFeedback[employeeKey].message}
                        </small>
                      )}
                    </td>

                    <td>{String(employee.location ?? "—")}</td>

                    <td>{String(employee.work_status ?? "—")}</td>

                    <td>{String(employee.department ?? "—")}</td>

                    <td>{String(employee.manager ?? "—")}</td>

                    <td>{formatDate(employee.doj)}</td>

                    <td>
                      <StatusBadge status={employee.employee_status} />
                    </td>

                    <td>
                      {employee.last_working_day?.trim() ? (
                        <div>{employee.last_working_day}</div>
                      ) : (
                        <div className="last-working-day-editor">
                          <div className="date-input-wrapper">
                            <CalendarDays size={15} />

                            <input
                              type="date"
                              value={dateValue}
                              disabled={isUpdatingDate}
                              aria-label={`Last Working Day for ${String(
                                employee.employee_name ?? "employee",
                              )}`}
                              onChange={(event) => {
                                setDraftDates((previous) => ({
                                  ...previous,
                                  [employeeKey]: event.target.value,
                                }));

                                setDateErrors((previous) => ({
                                  ...previous,
                                  [employeeKey]: "",
                                }));

                                setDateSuccess((previous) => ({
                                  ...previous,
                                  [employeeKey]: "",
                                }));
                              }}
                            />
                          </div>

                          <button
                            type="button"
                            className="save-date-button"
                            disabled={
                              isUpdatingDate || !dateValue || !hasDateChanged
                            }
                            onClick={() =>
                              void handleLastWorkingDaySave(employee)
                            }
                          >
                            {isUpdatingDate ? "Saving..." : "Save"}
                          </button>

                          {dateErrors[employeeKey] && (
                            <small className="date-error">
                              {dateErrors[employeeKey]}
                            </small>
                          )}

                          {dateSuccess[employeeKey] && (
                            <small className="date-success">
                              {dateSuccess[employeeKey]}
                            </small>
                          )}
                        </div>
                      )}
                    </td>

                    <td>
                      <div className="status-update-wrapper">
                        <select
                          className="inline-status-select"
                          aria-label={`Update status for ${String(
                            employee.employee_name ?? "employee",
                          )}`}
                          value={String(employee.employee_status ?? "")}
                          disabled={isUpdatingStatus}
                          onChange={(event) =>
                            void handleStatusChange(
                              employee,
                              event.target.value,
                            )
                          }
                        >
                          <option value="">Unknown</option>
                          <option>Active</option>
                          <option>Action Pending</option>
                          <option>Dismissed</option>
                          <option>Hold salary</option>
                        </select>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {!filtered.length && (
                <tr>
                  <td colSpan={11} className="empty-table">
                    No employees match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* EMAIL TYPE SELECTION MODAL */}

      {isEmailModalOpen && selectedEmailEmployee && (
        <div
          style={modalOverlayStyle}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeEmailModal();
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="email-modal-title"
            style={{
              ...modalContentStyle,
              width: "min(480px, 100%)",
            }}
          >
            {/* Header */}
            <div style={modalHeaderStyle}>
              <div>
                <h2 id="email-modal-title" style={{ margin: 0 }}>
                  Send Employee Email
                </h2>

                <p style={modalSubtitleStyle}>
                  Select email type for{" "}
                  <strong>{selectedEmailEmployee.employee_name}</strong>
                </p>
              </div>

              <button
                type="button"
                onClick={closeEmailModal}
                disabled={isSendingSelectedEmail}
                style={closeButtonStyle}
                aria-label="Close email modal"
              >
                <X size={20} />
              </button>
            </div>

            {/* Employee details */}
            <div
              style={{
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
                borderRadius: 9,
                padding: 12,
                marginBottom: 20,
                fontSize: 13,
              }}
            >
              <div>
                <strong>Employee:</strong> {selectedEmailEmployee.employee_name}
              </div>

              <div style={{ marginTop: 5 }}>
                <strong>Email:</strong> {selectedEmailEmployee.email}
              </div>
            </div>

            {/* Email type selection */}
            <div style={{ display: "grid", gap: 12 }}>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: 14,
                  border:
                    selectedMailType === "form11"
                      ? "1px solid #2563eb"
                      : "1px solid #e2e8f0",
                  borderRadius: 9,
                  cursor: "pointer",
                  background:
                    selectedMailType === "form11" ? "#eff6ff" : "#fff",
                }}
              >
                <input
                  type="radio"
                  name="emailType"
                  value="form11"
                  checked={selectedMailType === "form11"}
                  disabled={isSendingSelectedEmail}
                  onChange={() => {
                    setSelectedMailType("form11");
                    setForm16File(null);
                    setEmailModalError("");
                  }}
                />

                <div>
                  <strong>EPFO Form 11</strong>
                  <div
                    style={{
                      fontSize: 12,
                      color: "#64748b",
                      marginTop: 3,
                    }}
                  >
                    Fixed email body and automatic PDF attachment.
                  </div>
                </div>
              </label>

              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: 14,
                  border:
                    selectedMailType === "form16"
                      ? "1px solid #2563eb"
                      : "1px solid #e2e8f0",
                  borderRadius: 9,
                  cursor: "pointer",
                  background:
                    selectedMailType === "form16" ? "#eff6ff" : "#fff",
                }}
              >
                <input
                  type="radio"
                  name="emailType"
                  value="form16"
                  checked={selectedMailType === "form16"}
                  disabled={isSendingSelectedEmail}
                  onChange={() => {
                    setSelectedMailType("form16");
                    setEmailModalError("");
                  }}
                />

                <div>
                  <strong>Form 16</strong>
                  <div
                    style={{
                      fontSize: 12,
                      color: "#64748b",
                      marginTop: 3,
                    }}
                  >
                    Fixed email body and employee-specific PDF.
                  </div>
                </div>
              </label>
            </div>

            {/* Form 16 attachment input */}
            {selectedMailType === "form16" && (
              <div
                style={{
                  marginTop: 20,
                  padding: 14,
                  border: "1px dashed #94a3b8",
                  borderRadius: 9,
                  background: "#f8fafc",
                }}
              >
                <label
                  style={{
                    display: "block",
                    fontSize: 13,
                    fontWeight: 600,
                    marginBottom: 9,
                  }}
                >
                  Attach Employee Form 16 PDF *
                </label>

                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  disabled={isSendingSelectedEmail}
                  onChange={(event) => {
                    const file = event.target.files?.[0] ?? null;

                    setEmailModalError("");

                    if (!file) {
                      setForm16File(null);
                      return;
                    }

                    if (
                      file.type !== "application/pdf" &&
                      !file.name.toLowerCase().endsWith(".pdf")
                    ) {
                      setForm16File(null);
                      setEmailModalError("Please select a PDF file only.");
                      event.target.value = "";
                      return;
                    }

                    if (file.size > 10 * 1024 * 1024) {
                      setForm16File(null);
                      setEmailModalError("PDF must be smaller than 10 MB.");
                      event.target.value = "";
                      return;
                    }

                    setForm16File(file);
                  }}
                  style={{
                    width: "100%",
                    fontSize: 13,
                  }}
                />

                {form16File && (
                  <div
                    style={{
                      marginTop: 10,
                      fontSize: 12,
                      color: "#15803d",
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <Download size={15} />
                    {form16File.name}
                  </div>
                )}

                <p
                  style={{
                    fontSize: 11,
                    color: "#64748b",
                    marginBottom: 0,
                  }}
                >
                  Maximum PDF size: 10 MB. Ensure this PDF belongs to the
                  selected employee.
                </p>
              </div>
            )}

            {/* Error */}
            {emailModalError && (
              <p
                role="alert"
                style={{
                  color: "#dc2626",
                  fontSize: 12,
                  marginTop: 12,
                }}
              >
                {emailModalError}
              </p>
            )}

            {/* Actions */}
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 10,
                marginTop: 24,
              }}
            >
              <button
                type="button"
                className="secondary-button"
                onClick={closeEmailModal}
                disabled={isSendingSelectedEmail}
              >
                Cancel
              </button>

              <button
                type="button"
                className="primary-button"
                onClick={() => void handleConfirmSendEmail()}
                disabled={
                  isSendingSelectedEmail ||
                  (selectedMailType === "form16" && !form16File)
                }
              >
                <Mail size={15} />
                {isSendingSelectedEmail ? "Sending..." : "Send Mail"}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Add Employee Modal */}
      {isAddModalOpen && (
        <div
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeAddEmployeeModal();
            }
          }}
          style={modalOverlayStyle}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-employee-title"
            style={modalContentStyle}
          >
            <div style={modalHeaderStyle}>
              <div>
                <h2 id="add-employee-title" style={{ margin: 0 }}>
                  Add Employee
                </h2>

                <p style={modalSubtitleStyle}>
                  Enter the employee details below.
                </p>
              </div>

              <button
                type="button"
                onClick={closeAddEmployeeModal}
                disabled={isAddingEmployee}
                aria-label="Close modal"
                style={closeButtonStyle}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={(event) => void handleAddEmployee(event)}>
              <div style={formGridStyle}>
                <label style={addEmployeeLabelStyle}>
                  Employee ID
                  <input
                    value={nextEmployeeId}
                    readOnly
                    style={addEmployeeInputStyle}
                  />
                </label>

                <label style={addEmployeeLabelStyle}>
                  Employee Name *
                  <input
                    required
                    value={newEmployee.employee_name}
                    onChange={(event) =>
                      setNewEmployee((current) => ({
                        ...current,
                        employee_name: event.target.value,
                      }))
                    }
                    placeholder="Enter employee name"
                    style={addEmployeeInputStyle}
                  />
                </label>

                <label style={addEmployeeLabelStyle}>
                  Email Address *
                  <input
                    type="email"
                    required
                    value={newEmployee.email}
                    onChange={(event) =>
                      setNewEmployee((current) => ({
                        ...current,
                        email: event.target.value,
                      }))
                    }
                    placeholder="e.g. employee@xtenav.com"
                    style={addEmployeeInputStyle}
                  />
                </label>
                <label style={addEmployeeLabelStyle}>
                  Gender
                  <select
                    value={newEmployee.gender}
                    onChange={(event) =>
                      setNewEmployee((current) => ({
                        ...current,
                        gender: event.target.value,
                      }))
                    }
                    style={addEmployeeInputStyle}
                  >
                   <option value="">Select gender</option>
                   <option value="Male">Male</option>
                   <option value="Female">Female</option>
                  </select>
                </label>

                <label style={addEmployeeLabelStyle}>
                  Department
                  <input
                    value={newEmployee.department}
                    onChange={(event) =>
                      setNewEmployee((current) => ({
                        ...current,
                        department: event.target.value,
                      }))
                    }
                    placeholder="e.g. Tech"
                    style={addEmployeeInputStyle}
                  />
                </label>

                <label style={addEmployeeLabelStyle}>
                  Location
                  <input
                    value={newEmployee.location}
                    onChange={(event) =>
                      setNewEmployee((current) => ({
                        ...current,
                        location: event.target.value,
                      }))
                    }
                    placeholder="e.g. NCR"
                    style={addEmployeeInputStyle}
                  />
                </label>

                <label style={addEmployeeLabelStyle}>
                  Work Status
                  <input
                    value={newEmployee.work_status}
                    onChange={(event) =>
                      setNewEmployee((current) => ({
                        ...current,
                        work_status: event.target.value,
                      }))
                    }
                    placeholder="e.g. WFO / WFH / Hybrid"
                    style={addEmployeeInputStyle}
                  />
                </label>

                <label style={addEmployeeLabelStyle}>
                  Manager
                  <input
                    value={newEmployee.manager}
                    onChange={(event) =>
                      setNewEmployee((current) => ({
                        ...current,
                        manager: event.target.value,
                      }))
                    }
                    placeholder="Enter manager name"
                    style={addEmployeeInputStyle}
                  />
                </label>

                <label style={addEmployeeLabelStyle}>
                  Date of Joining
                  <input
                    type="date"
                    value={newEmployee.doj}
                    onChange={(event) =>
                      setNewEmployee((current) => ({
                        ...current,
                        doj: event.target.value,
                      }))
                    }
                    style={addEmployeeInputStyle}
                  />
                </label>

                <label style={addEmployeeLabelStyle}>
                  Employee Status
                  <input
                    value="Active"
                    readOnly
                    style={addEmployeeInputStyle}
                  />
                </label>
              </div>

              {addEmployeeError && (
                <p role="alert" style={errorTextStyle}>
                  {addEmployeeError}
                </p>
              )}

              <div style={modalActionsStyle}>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={closeAddEmployeeModal}
                  disabled={isAddingEmployee}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-button"
                  disabled={isAddingEmployee}
                >
                  {isAddingEmployee ? "Saving..." : "Save Employee"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}

// Shared styles

const modalOverlayStyle: CSSProperties = {
  position: "fixed",
  inset: 0,
  zIndex: 1100,
  background: "rgba(15, 23, 42, 0.6)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 16,
};

const modalContentStyle: CSSProperties = {
  width: "min(680px, 100%)",
  maxHeight: "90vh",
  overflowY: "auto",
  background: "#fff",
  borderRadius: 14,
  padding: 24,
  boxShadow: "0 20px 60px rgba(0,0,0,.25)",
  boxSizing: "border-box",
};

const modalHeaderStyle: CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  marginBottom: 22,
};

const modalSubtitleStyle: CSSProperties = {
  margin: "6px 0 0",
  color: "#64748b",
  fontSize: 13,
};

const formGridStyle: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
  gap: 16,
};

const addEmployeeLabelStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 7,
  color: "#334155",
  fontSize: 13,
  fontWeight: 600,
};

const addEmployeeInputStyle: CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  minHeight: 40,
  padding: "9px 11px",
  border: "1px solid #cbd5e1",
  borderRadius: 7,
  background: "#fff",
  color: "#0f172a",
  fontSize: 14,
};

const modalActionsStyle: CSSProperties = {
  display: "flex",
  justifyContent: "flex-end",
  gap: 10,
  marginTop: 12,
};

const closeButtonStyle: CSSProperties = {
  border: 0,
  background: "transparent",
  cursor: "pointer",
  padding: 6,
};

const errorTextStyle: CSSProperties = {
  color: "#dc2626",
  fontSize: 13,
  margin: 0,
};
