
import { useCallback, useEffect, useState } from "react";
import Login from "./pages/Login";
import { checkSession, logout, type AuthUser } from "./services/auth";

import Sidebar, { type PageName } from "./components/layout/Sidebar";
import Topbar from "./components/layout/Topbar";
import Dashboard from "./pages/Dashboard";
import Employees from "./pages/Employees";
import ProbationInsurance from "./pages/ProbationInsurance";
import ExitManagement from "./pages/ExitManagement";
import Actions from "./pages/Actions";
import Reports from "./pages/Reports";
import AdditionDeduction from "./pages/AdditionDeduction";
import CTCCalculator from "./pages/CTCCalculator";

import { useEmployees } from "./hooks/useEmployees";

import {
  updateLastWorkingDay,
  addEmployee,
  sendEmployeeForm11Email,
  type SendEmployeeEmailParams,
} from "./services/googleSheets";

import type { Employee } from "./types/employee";

export default function App() {
  const [activePage, setActivePage] = useState<PageName>("dashboard");

  const [collapsed, setCollapsed] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Authentication state
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState("");

  // ==========================================
  // VERIFY SESSION
  // ==========================================

  const verifySession = useCallback(async (): Promise<boolean> => {
    setAuthLoading(true);
    setAuthError("");

    try {
      const result = await checkSession();

      if (result.success && result.user) {
        setAuthUser(result.user);
        return true;
      }

      setAuthUser(null);
      return false;
    } catch {
      setAuthUser(null);
      setAuthError("Unable to verify your session. Please try again.");
      return false;
    } finally {
      setAuthLoading(false);
    }
  }, []);

  // ==========================================
  // INITIAL AUTHENTICATION
  // ==========================================

  useEffect(() => {
    let mounted = true;

    async function initializeAuth() {
      try {
        const result = await checkSession();

        if (!mounted) return;

        if (result.success && result.user) {
          setAuthUser(result.user);
        } else {
          setAuthUser(null);
        }
      } catch {
        if (mounted) {
          setAuthUser(null);
          setAuthError("Unable to verify your session. Please try again.");
        }
      } finally {
        if (mounted) {
          setAuthLoading(false);
        }
      }
    }

    void initializeAuth();

    return () => {
      mounted = false;
    };
  }, []);

  // ==========================================
  // EMPLOYEE DATA HOOK
  // ==========================================

  const {
    employees,
    sheetNames,
    selectedSheet,
    setSelectedSheet,
    loading,
    error,
    lastUpdated,
    refresh,
    changeStatus,
  } = useEmployees({
    enabled: Boolean(authUser),
  });

  // ==========================================
  // ADD EMPLOYEE
  // ==========================================

  async function handleAddEmployee(employee: Employee): Promise<void> {
    if (!selectedSheet) {
      throw new Error("Please select a Google Sheet.");
    }

    await addEmployee({
      sheetName: selectedSheet,
      employeeId: String(employee.employee_id ?? ""),
      employeeName: String(employee.employee_name ?? ""),
      email: String(employee.email ?? ""),
      gender: String(employee.gender ?? ""),
      department: String(employee.department ?? ""),
      location: String(employee.location ?? ""),
      workStatus: String(employee.work_status ?? ""),
      manager: String(employee.manager ?? ""),
      doj: String(employee.doj ?? ""),
      employeeStatus: "Active",
    });

    await refresh();
  }

  // ==========================================
  // LOGIN SUCCESS
  // ==========================================

  async function handleLoginSuccess(): Promise<void> {
    const authenticated = await verifySession();

    if (!authenticated) {
      setAuthError("Your session could not be verified. Please sign in again.");
    }
  }

  // ==========================================
  // LOGOUT
  // ==========================================

  async function handleLogout(): Promise<void> {
    setAuthUser(null);
    setAuthError("");
    setAuthLoading(false);

    try {
      await logout();
    } catch {
      // Keep dashboard hidden if server is unavailable.
    }

    setActivePage("dashboard");
  }

  // ==========================================
  // UPDATE EMPLOYEE STATUS
  // ==========================================

  async function handleChangeStatus(
    employee: Employee,
    status: string,
  ): Promise<void> {
    await changeStatus(employee, status);
  }

  // ==========================================
  // UPDATE LAST WORKING DAY
  // ==========================================

  async function handleLastWorkingDay(
    employee: Employee,
    date: string,
  ): Promise<void> {
    const row = Number(employee._row);

    if (!selectedSheet) {
      throw new Error("Please select a Google Sheet.");
    }

    if (!Number.isInteger(row) || row < 2) {
      throw new Error(
        "Employee Google Sheet row number is missing or invalid.",
      );
    }

    await updateLastWorkingDay(selectedSheet, row, date);

    await refresh();
  }

  // ==========================================
  // SEND EMPLOYEE EMAIL
  // FORM 11 + FORM 16
  // ==========================================


async function handleSendEmployeeEmail(
  params: SendEmployeeEmailParams,
): Promise<void> {
  await sendEmployeeForm11Email({
    employeeName: params.employeeName,
    recipientEmail: params.recipientEmail,
    mailType: params.mailType,
    attachmentBase64: params.attachmentBase64 ?? "",
    attachmentFileName:
      params.attachmentFileName ??
      (params.mailType === "form11" ? "EPFO Form11.pdf" : ""),
  });
}


  // ==========================================
  // PAGE NAVIGATION
  // ==========================================

  function renderPage() {
    switch (activePage) {
      case "employees":
        return (
          <Employees
            employees={employees}
            onChangeStatus={handleChangeStatus}
            onChangeLastWorkingDay={handleLastWorkingDay}
            onAddEmployee={handleAddEmployee}
            onSendEmployeeEmail={handleSendEmployeeEmail}
          />
        );

      case "probation":
        return <ProbationInsurance employees={employees} />;

      case "exits":
        return <ExitManagement employees={employees} />;

      case "actions":
        return <Actions employees={employees} />;

      case "reports":
        return <Reports employees={employees} />;

      case "addition-deduction":
        return (
          <AdditionDeduction
            employees={employees}
            selectedSheet={selectedSheet}
            onRefresh={refresh}
          />
        );

      case "ctc-calculator":
        return <CTCCalculator />;

      default:
        return (
          <Dashboard
            employees={employees}
            onNavigate={setActivePage}
          />
        );
    }
  }

  // ==========================================
  // AUTH LOADING
  // ==========================================

  if (authLoading) {
    return (
      <div className="auth-loading" aria-live="polite">
        <div className="loading-spinner" />
        <p>Verifying your session...</p>
      </div>
    );
  }

  // ==========================================
  // LOGIN PAGE
  // ==========================================

  if (!authUser) {
    return (
      <>
        {authError && (
          <div className="auth-error-banner" role="alert">
            {authError}

            <button
              type="button"
              onClick={() => void verifySession()}
            >
              Retry
            </button>
          </div>
        )}

        <Login onLoginSuccess={handleLoginSuccess} />
      </>
    );
  }

  // ==========================================
  // MAIN HR DASHBOARD
  // ==========================================

  return (
    <div className="app-shell">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        collapsed={collapsed}
        onToggle={() => setCollapsed((value) => !value)}
        userEmail={authUser.email}
        onLogout={() => void handleLogout()}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div
        className="sidebar-overlay"
        onClick={() => setSidebarOpen(false)}
      />

      <main className="main-area">
        <Topbar
          selectedSheet={selectedSheet}
          sheetNames={sheetNames}
          onSheetChange={setSelectedSheet}
          onRefresh={() => void refresh()}
          loading={loading}
          lastUpdated={lastUpdated}
          userName={authUser.name}
          onMenuClick={() => setSidebarOpen(!sidebarOpen)}
        />

        {error && (
          <div className="error-banner">
            <strong>Google Sheets connection issue:</strong> {error}

            <button
              type="button"
              onClick={() => void refresh()}
            >
              Try again
            </button>
          </div>
        )}

        {loading && employees.length === 0 ? (
          <div className="loading-screen">
            <div className="loading-spinner" />
            <h2>Loading employee data</h2>
            <p>Connecting to your Google Sheet...</p>
          </div>
        ) : (
          renderPage()
        )}

        <footer className="app-footer">
          <span>XTEN-AV · People Management</span>
          <span>Employee records from Google Sheets</span>
        </footer>
      </main>
    </div>
  );
}
