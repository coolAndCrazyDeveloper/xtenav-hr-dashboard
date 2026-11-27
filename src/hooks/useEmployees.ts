
import { useCallback, useEffect, useState } from "react";
import type { Employee } from "../types/employee";

import {
  fetchEmployees,
  fetchSheetNames,
  updateEmployeeStatus,
} from "../services/googleSheets";

interface UseEmployeesOptions {
  enabled: boolean;
}

export function useEmployees({
  enabled,
}: UseEmployeesOptions) {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheet, setSelectedSheet] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // ==========================================
  // LOAD GOOGLE SHEET NAMES
  // ==========================================

  const loadSheets = useCallback(async () => {
    if (!enabled) return;

    try {
      setError("");

      const names = await fetchSheetNames();

      setSheetNames(names);

      setSelectedSheet((current) => {
        if (current && names.includes(current)) {
          return current;
        }

        const configured = import.meta.env.VITE_SHEET_NAME;

        if (configured && names.includes(configured)) {
          return configured;
        }

        return names[0] ?? "";
      });

      if (!names.length) {
        setError("No Google Sheets tabs were found.");
      }
      if (!names.length) {
        setError("No Google Sheets tabs were found.");
        setLoading(false);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load sheet names."
      );
    }
  }, [enabled]);

  // ==========================================
  // LOAD EMPLOYEES
  // ==========================================

  const loadEmployees = useCallback(async () => {
    if (!enabled || !selectedSheet) return;

    try {
      setError("");

      const data = await fetchEmployees(selectedSheet);

      setEmployees(data as Employee[]);
      setLastUpdated(new Date());
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load employees."
      );
    } finally {
      setLoading(false);
    }
  }, [enabled, selectedSheet]);

  // ==========================================
  // AUTHENTICATION CONTROL
  // ==========================================

  useEffect(() => {
    if (!enabled) {
      setEmployees([]);
      setSheetNames([]);
      setSelectedSheet("");
      setError("");
      setLastUpdated(null);
      setLoading(false);

      return;
    }

    setLoading(true);
    setError("");

    void loadSheets();
  }, [enabled, loadSheets]);

  // ==========================================
  // LOAD DATA AFTER SHEET SELECTION
  // ==========================================

  useEffect(() => {
    if (!enabled || !selectedSheet) return;

    setLoading(true);
    void loadEmployees();

    const interval = window.setInterval(() => {
      void loadEmployees();
    }, 30000);

    return () => window.clearInterval(interval);
  }, [enabled, selectedSheet, loadEmployees]);

  // ==========================================
  // CHANGE EMPLOYEE STATUS
  // ==========================================

  const changeStatus = useCallback(
    async (employee: Employee, status: string) => {
      if (!enabled) {
        throw new Error("Please sign in first.");
      }

      if (!employee._row || !selectedSheet) {
        throw new Error(
          "Employee row number or selected sheet is missing."
        );
      }

      await updateEmployeeStatus({
        sheetName: selectedSheet,
        row: employee._row,
        status,
      });

      await loadEmployees();
    },
    [enabled, selectedSheet, loadEmployees]
  );

  // ==========================================
  // RETURN
  // ==========================================

  return {
    employees,
    sheetNames,
    selectedSheet,
    setSelectedSheet,
    loading,
    error,
    lastUpdated,
    refresh: loadEmployees,
    changeStatus,
  };
}
