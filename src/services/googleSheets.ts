
import { getSessionToken } from "./auth";

// ==========================================
// CONFIGURATION
// ==========================================

const APPS_SCRIPT_URL = import.meta.env
  .VITE_GOOGLE_APPS_SCRIPT_URL as string | undefined;

// ==========================================
// TYPES
// ==========================================

type SheetCell = string | number | boolean | null | undefined;

interface AppsScriptUpdateResponse {
  success: boolean;
  message?: string;
}

export interface Employee {
  _row: number;
  [key: string]: SheetCell;
}

export interface UpdateEmployeeStatusParams {
  sheetName: string;
  row: number;
  status: string;
}

export type EmployeeMailType = "form11" | "form16";

export interface SendEmployeeEmailParams {
  employeeName: string;
  recipientEmail: string;
  mailType: EmployeeMailType;
  attachmentBase64?: string;
  attachmentFileName?: string;
}

// ==========================================
// HELPERS
// ==========================================

function requireAppsScriptUrl(): string {
  if (!APPS_SCRIPT_URL) {
    throw new Error(
      "Google Apps Script URL is missing from your .env file.",
    );
  }

  return APPS_SCRIPT_URL;
}

function requireSessionToken(): string {
  const token = getSessionToken();

  if (!token) {
    throw new Error("Your session has expired. Please sign in again.");
  }

  return token;
}

async function readError(response: Response): Promise<string> {
  const data = await response.json().catch(() => null);

  return (
    data?.error?.message ??
    data?.message ??
    `Request failed with status ${response.status}.`
  );
}

// ==========================================
// NORMALIZE COLUMN NAMES
// ==========================================

export const normalizeKey = (key: string = ""): string => {
  return key
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
};

// ==========================================
// PARSE GOOGLE SHEET ROWS
// ==========================================

export function parseRows(values?: SheetCell[][]): Employee[] {
  if (!values || values.length === 0) {
    return [];
  }

  const headers = values[0].map((header) =>
    normalizeKey(String(header ?? "")),
  );

  return values
    .slice(1)
    .filter((row) =>
      row.some((value) => String(value ?? "").trim() !== ""),
    )
    .map((row, index): Employee => {
      const employee: Employee = {
        _row: index + 2,
      };

      headers.forEach((header, columnIndex) => {
        if (header) {
          employee[header] = row[columnIndex] ?? "";
        }
      });

      return employee;
    });
}

// ==========================================
// GET ALL SHEET/TAB NAMES
// ==========================================

export async function fetchSheetNames(): Promise<string[]> {
  const result = await postProtectedAction({
    action: "getSheetNames",
  });

  return (result as any).sheetNames ?? [];
}

// ==========================================
// GET DATA FROM SELECTED SHEET
// ==========================================

export async function fetchEmployees(
  sheetName: string,
): Promise<Employee[]> {
  if (!sheetName.trim()) {
    throw new Error("Please select a sheet.");
  }

  const result = await postProtectedAction({
    action: "getEmployees",
    sheetName,
  });

  if (!Array.isArray(result.employees)) {
    throw new Error("Invalid employee data received from Apps Script.");
  }

  return result.employees.map(
    (employee: Record<string, SheetCell>, index: number) => ({
      ...employee,
      _row: Number(employee._row ?? index + 2),
    }),
  );
}

// ==========================================
// POST PROTECTED APPS SCRIPT ACTION
// ==========================================

async function postProtectedAction(
  fields: Record<string, string>,
): Promise<any> {
  const url = requireAppsScriptUrl();
  const token = requireSessionToken();

  const body = new URLSearchParams({
    ...fields,
    token,
  });

  const response = await fetch(url, {
    method: "POST",
    body,
    redirect: "follow",
  });

  if (!response.ok) {
    throw new Error(await readError(response));
  }

  const result =
    (await response.json()) as AppsScriptUpdateResponse;

  if (!result.success) {
    const message = result.message ?? "The operation failed.";

    if (/unauthorized|session expired/i.test(message)) {
      window.dispatchEvent(new Event("auth:session-expired"));
    }

    throw new Error(message);
  }

  return result;
}

// ==========================================
// UPDATE EMPLOYEE STATUS
// ==========================================

export async function updateEmployeeStatus({
  sheetName,
  row,
  status,
}: UpdateEmployeeStatusParams): Promise<AppsScriptUpdateResponse> {
  if (!sheetName.trim()) {
    throw new Error("Sheet name is missing.");
  }

  if (!Number.isInteger(row) || row < 2) {
    throw new Error("A valid employee row number is required.");
  }

  if (!status.trim()) {
    throw new Error("Employee status is missing.");
  }

  return postProtectedAction({
    action: "updateEmployeeStatus",
    sheetName,
    row: String(row),
    status,
  });
}

// ==========================================
// UPDATE ADDITION / DEDUCTION
// ==========================================

export type AdditionDeductionField =
  | "addition"
  | "addition_amount"
  | "deduction"
  | "deduction_amount"
  | "remarks_1"
  | "remarks_2";

export async function updateAdditionDeduction(
  sheetName: string,
  row: number,
  field: AdditionDeductionField,
  value: string,
): Promise<void> {
  await postProtectedAction({
    action: "updateAdditionDeduction",
    sheetName,
    row: String(row),
    field,
    value,
  });
}

// ==========================================
// UPDATE LAST WORKING DAY
// ==========================================

export async function updateLastWorkingDay(
  sheetName: string,
  row: number,
  lastWorkingDay: string,
): Promise<AppsScriptUpdateResponse> {
  if (!sheetName.trim()) {
    throw new Error("Sheet name is missing.");
  }

  if (!Number.isInteger(row) || row < 2) {
    throw new Error("A valid employee row number is required.");
  }

  if (
    lastWorkingDay &&
    !/^\d{4}-\d{2}-\d{2}$/.test(lastWorkingDay)
  ) {
    throw new Error("Please provide a valid date in YYYY-MM-DD format.");
  }

  return postProtectedAction({
    action: "updateLastWorkingDay",
    sheetName,
    row: String(row),
    lastWorkingDay,
  });
}

// ==========================================
// ADD EMPLOYEE
// ==========================================

export interface AddEmployeeParams {
  sheetName: string;
  employeeId: string;
  employeeName: string;
  email: string;
  gender: string;
  department: string;
  location: string;
  workStatus: string;
  manager: string;
  doj: string;
  employeeStatus: string;
}

export async function addEmployee(
  employee: AddEmployeeParams,
): Promise<void> {
  if (!employee.sheetName.trim()) {
    throw new Error("Please select a Google Sheet.");
  }

  await postProtectedAction({
    action: "addEmployee",
    sheetName: employee.sheetName,
    employeeId: employee.employeeId,
    employeeName: employee.employeeName,
    email: employee.email,
    gender: employee.gender,
    department: employee.department,
    location: employee.location,
    workStatus: employee.workStatus,
    manager: employee.manager,
    doj: employee.doj,
    employeeStatus: "Active",
  });
}

// ==========================================
// SEND EMPLOYEE EMAIL
// EPFO FORM 11 + FORM 16
// ==========================================

export async function sendEmployeeForm11Email(params: {
  employeeName: string;
  recipientEmail: string;
  mailType: "form11" | "form16";
  attachmentBase64: string;
  attachmentFileName?: string;
}): Promise<void> {
  const {
    employeeName,
    recipientEmail,
    mailType,
    attachmentBase64,
    attachmentFileName,
  } = params;

  if (!employeeName.trim()) {
    throw new Error("Employee name is missing.");
  }

  if (!recipientEmail.trim()) {
    throw new Error("Employee email address is missing.");
  }

  if (!["form11", "form16"].includes(mailType)) {
    throw new Error("Invalid email type.");
  }

  // Both email types require a PDF attachment.
  if (!attachmentBase64) {
    throw new Error(
      mailType === "form11"
        ? "EPF Form 11 PDF is missing."
        : "Form 16 PDF is missing."
    );
  }

  if (mailType === "form16") {
    if (!attachmentFileName?.toLowerCase().endsWith(".pdf")) {
      throw new Error("Form 16 attachment must be a PDF.");
    }
  }

  await postProtectedAction({
    action: "sendEmployeeForm11Email",
    employeeName: employeeName.trim(),
    recipientEmail: recipientEmail.trim(),
    mailType,
    attachmentBase64,
    attachmentFileName: attachmentFileName ?? "EPFO Form11.pdf",
  });
}
