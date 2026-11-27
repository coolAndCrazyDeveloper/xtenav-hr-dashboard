import { useState, useCallback, useMemo } from "react";
import { RotateCcw, FileText } from "lucide-react";
import * as XLSX from "xlsx-js-style";

// --------------------------------------------------
// Utility functions
// --------------------------------------------------

const formatMoney = (value: number): string => {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(Math.round(value || 0));
};

const roundNumber = (value: number): number => Math.round(value);

const DEFAULT_CTC = "";

type TaxRegime = "new" | "old";

interface SalaryResult {
  annualCTC: number;
  monthlyCTC: number;
  basic: number;
  hra: number;
  lta: number;
  special: number;
  gross: number;
  employeePF: number;
  employeeESI: number;
  employerPF: number;
  employerESI: number;
  totalDeductions: number;
  netSalary: number;
  totalEmployer: number;
  reconciledCTC: number;
  annualGross: number;
  annualPF: number;
  annualESI: number;
  annualNet: number;
  esiApplicable: boolean;
}

interface TaxResult {
  annualTaxableSalary: number;
  standardDeduction: number;
  additionalDeductions: number;
  taxableIncome: number;
  taxBeforeCess: number;
  rebate: number;
  cess: number;
  totalTax: number;
  previousTDS: number;
  remainingTax: number;
  remainingMonths: number;
  monthlyTDS: number;
}

// --------------------------------------------------
// Income tax calculation
// FY 2026-27 slabs based on the payroll benchmark
// --------------------------------------------------

const calculateSlabTax = (income: number, regime: TaxRegime): number => {
  if (income <= 0) return 0;

  const slabs =
    regime === "new"
      ? [
          { limit: 400000, rate: 0 },
          { limit: 800000, rate: 0.05 },
          { limit: 1200000, rate: 0.1 },
          { limit: 1600000, rate: 0.15 },
          { limit: 2000000, rate: 0.2 },
          { limit: 2400000, rate: 0.25 },
          { limit: Infinity, rate: 0.3 },
        ]
      : [
          { limit: 250000, rate: 0 },
          { limit: 500000, rate: 0.05 },
          { limit: 1000000, rate: 0.2 },
          { limit: Infinity, rate: 0.3 },
        ];

  let tax = 0;
  let previousLimit = 0;

  for (const slab of slabs) {
    if (income <= previousLimit) break;

    const taxableInSlab = Math.min(income, slab.limit) - previousLimit;

    tax += taxableInSlab * slab.rate;
    previousLimit = slab.limit;

    if (income <= slab.limit) break;
  }

  return roundNumber(tax);
};

const calculateIncomeTax = (
  annualTaxableSalary: number,
  regime: TaxRegime,
  previousTDS: number,
  remainingMonths: number,
  oldRegimeDeductions: number,
): TaxResult => {
  const standardDeduction = regime === "new" ? 75000 : 50000;

  const additionalDeductions =
    regime === "old" ? Math.max(0, oldRegimeDeductions) : 0;

  const taxableIncome = Math.max(
    0,
    annualTaxableSalary - standardDeduction - additionalDeductions,
  );

  let taxBeforeCess = calculateSlabTax(taxableIncome, regime);
  let rebate = 0;

  if (regime === "new") {
    // Section 87A rebate for eligible resident individuals.
    if (taxableIncome <= 1200000) {
      rebate = Math.min(taxBeforeCess, 60000);
    } else if (taxableIncome > 1200000) {
      // Marginal relief immediately above ₹12 lakh.
      const excessIncome = taxableIncome - 1200000;

      if (taxBeforeCess > excessIncome) {
        rebate = taxBeforeCess - excessIncome;
      }
    }
  } else {
    if (taxableIncome <= 500000) {
      rebate = Math.min(taxBeforeCess, 12500);
    }
  }

  taxBeforeCess = Math.max(0, taxBeforeCess - rebate);

  const cess = roundNumber(taxBeforeCess * 0.04);
  const totalTax = taxBeforeCess + cess;

  const remainingTax = Math.max(0, totalTax - previousTDS);

  const validMonths = Math.max(
    1,
    Math.min(12, Math.floor(remainingMonths) || 1),
  );

  const monthlyTDS = roundNumber(remainingTax / validMonths);

  return {
    annualTaxableSalary,
    standardDeduction,
    additionalDeductions,
    taxableIncome,
    taxBeforeCess,
    rebate,
    cess,
    totalTax,
    previousTDS,
    remainingTax,
    remainingMonths: validMonths,
    monthlyTDS,
  };
};

// --------------------------------------------------
// Main component
// --------------------------------------------------

export default function CTCCalculator() {
  const [annualCTC, setAnnualCTC] = useState<string>(String(DEFAULT_CTC));

  // Tax settings
  const [taxRegime, setTaxRegime] = useState<TaxRegime>("new");

  // This is intentionally separate from the CTC salary calculation.
  const [annualTaxableSalary, setAnnualTaxableSalary] = useState<string>("0");

  // TDS deducted before the current payroll month.
  const [previousTDS, setPreviousTDS] = useState<string>("0");

  // Number of payroll months including the current month.
  const [remainingMonths, setRemainingMonths] = useState<string>("12");

  // Manually entered deductions for Old Regime.
  const [oldRegimeDeductions, setOldRegimeDeductions] = useState<string>("0");

  const [exporting, setExporting] = useState<boolean>(false);

  // --------------------------------------------------
  // Salary calculation
  // --------------------------------------------------

  const calculateSalary = useCallback((ctcValue: number): SalaryResult => {
    const monthlyCTC = ctcValue / 12;

    const basic = roundNumber(monthlyCTC * 0.5);
    const hra = roundNumber(basic * 0.5);
    const lta = roundNumber(monthlyCTC * 0.1);

    const esiApplicable = monthlyCTC <= 21000;

    /*
     * Solve gross salary so:
     * Monthly CTC = Gross + Employer PF + Employer ESI.
     */

    let gross = monthlyCTC;

    for (let i = 0; i < 100; i++) {
      const pfWages = Math.max(0, gross - hra);

      const employerPF = pfWages > 25000 ? 3000 : pfWages * 0.12;

      const employerESI = esiApplicable ? gross * 0.0325 : 0;

      const nextGross = Math.max(0, monthlyCTC - employerPF - employerESI);

      if (Math.abs(nextGross - gross) < 0.000001) {
        gross = nextGross;
        break;
      }

      gross = nextGross;
    }

    gross = roundNumber(gross);

    const special = gross - basic - hra - lta;

    // PF wage base = Basic + LTA + Special Allowance.
    const pfWages = Math.max(0, basic + lta + special);

    let employeePF: number;
    let employerPF: number;

    if (pfWages > 25000) {
      employeePF = 3000;
      employerPF = 3000;
    } else {
      employeePF = roundNumber(pfWages * 0.12);
      employerPF = roundNumber(pfWages * 0.12);
    }

    const employeeESI = esiApplicable ? roundNumber(gross * 0.0075) : 0;

    const employerESI = esiApplicable ? roundNumber(gross * 0.0325) : 0;

    const totalDeductions = employeePF + employeeESI;
    const netSalary = gross - totalDeductions;

    const totalEmployer = employerPF + employerESI;
    const reconciledCTC = gross + totalEmployer;

    return {
      annualCTC: ctcValue,
      monthlyCTC,
      basic,
      hra,
      lta,
      special,
      gross,
      employeePF,
      employeeESI,
      employerPF,
      employerESI,
      totalDeductions,
      netSalary,
      totalEmployer,
      reconciledCTC,
      annualGross: gross * 12,
      annualPF: employeePF * 12,
      annualESI: employeeESI * 12,
      annualNet: netSalary * 12,
      esiApplicable,
    };
  }, []);

  const result = useMemo(
    () => calculateSalary(Math.max(0, Number(annualCTC) || 0)),
    [annualCTC, calculateSalary],
  );

  // --------------------------------------------------
  // Tax calculation
  // --------------------------------------------------

  const taxResult = useMemo(
    () =>
      calculateIncomeTax(
        Math.max(0, Number(annualTaxableSalary) || 0),
        taxRegime,
        Math.max(0, Number(previousTDS) || 0),
        Math.max(1, Number(remainingMonths) || 1),
        Math.max(0, Number(oldRegimeDeductions) || 0),
      ),
    [
      annualTaxableSalary,
      taxRegime,
      previousTDS,
      remainingMonths,
      oldRegimeDeductions,
    ],
  );

  const monthlyInHand = result.netSalary - taxResult.monthlyTDS;

  // --------------------------------------------------
  // Input handlers
  // --------------------------------------------------

  const handleCTCChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      setAnnualCTC(value);

      // Automatically populate the initial tax salary from annual gross.
      // The user can subsequently edit it to match the payroll tax statement.
      const newSalary = calculateSalary(Math.max(0, Number(value) || 0));

      setAnnualTaxableSalary(String(newSalary.annualGross));
    },
    [calculateSalary],
  );

  const resetCalculator = useCallback(() => {
    setAnnualCTC(String(DEFAULT_CTC));
    setAnnualTaxableSalary("0");
    setTaxRegime("new");
    setPreviousTDS("0");
    setRemainingMonths("12");
    setOldRegimeDeductions("0");
  }, []);

  // --------------------------------------------------
  // Excel export
  // --------------------------------------------------

  const exportSalarySlip = useCallback(() => {
    setExporting(true);

    try {
      // ------------------------------------------
      // Employee information
      // ------------------------------------------

      const employeeHeader = "CTC structure";

      // ------------------------------------------
      // Salary calculations
      // ------------------------------------------

      const {
        basic,
        hra,
        special,
        lta,
        employeePF,
        employeeESI,
        employerPF,
        employerESI,
        monthlyCTC,
      } = result;

      // Gross Salary (A) = Monthly CTC
      const grossMonthly = monthlyCTC;

      // Total deductions include employer and employee
      // statutory contributions, as shown in the screenshot.
      const totalDeductionsMonthly =
        employerPF + employeePF + employerESI + employeeESI;

      const netPayMonthly = grossMonthly - totalDeductionsMonthly;

      // Annual calculations
      const grossAnnual = Math.round(grossMonthly * 12);

      const totalDeductionsAnnual = Math.round(totalDeductionsMonthly * 12);

      const netPayAnnual = grossAnnual - totalDeductionsAnnual;

      // ------------------------------------------
      // Main salary breakup worksheet
      // ------------------------------------------

      const rows = [
        [employeeHeader, "", "", ""],
        ["", "Component", "Monthly", "Annual"],

        ["Fixed Salary", "Basic Salary", basic, Math.round(basic * 12)],
        ["", "HRA", hra, Math.round(hra * 12)],
        ["", "Special Allowance", special, Math.round(special * 12)],
        ["", "Leave & Travel Allowance", lta, Math.round(lta * 12)],
        ["", "PF Employer Contribution", employerPF, Math.round(employerPF * 12)],
        ["", "ESIC Employer Contribution", employerESI, Math.round(employerESI * 12)],
        ["", "Gross Salary (A)", grossMonthly, grossAnnual],

        ["Statutory Deductions (-)", "PF Employer Contribution", employerPF, Math.round(employerPF * 12)],
        ["", "PF Employee Contribution", employeePF, Math.round(employeePF * 12)],
        ["", "ESIC Employer Contribution", employerESI, Math.round(employerESI * 12)],
        ["", "ESIC Employee Contribution", employeeESI, Math.round(employeeESI * 12)],
        ["", "Total Deductions (B)", totalDeductionsMonthly, totalDeductionsAnnual],

        ["", "*Net Pay (A-B)", netPayMonthly, netPayAnnual],
        ["", "Monthly TDS", taxResult.monthlyTDS, Math.round(taxResult.monthlyTDS * 12)],
        ["", "Net In-Hand Salary", monthlyInHand, Math.round(monthlyInHand * 12)],

        // Note row at the end (Index 17)
        ["*Net Salary is subject to tax as applicable.", "", "", ""],
      ];

      const ws = XLSX.utils.aoa_to_sheet(rows);

      // ------------------------------------------
      // Column widths
      // ------------------------------------------

      ws["!cols"] = [{ wch: 22 }, { wch: 35 }, { wch: 24 }, { wch: 24 }];

      // Row heights (Total 18 rows: indices 0 to 17)
      ws["!rows"] = [
        { hpt: 30 },
        { hpt: 27 },
        ...Array.from({ length: 15 }, () => ({ hpt: 25 })),
        { hpt: 30 }, // Note row height
      ];

      // ------------------------------------------
      // Merge cells
      // ------------------------------------------

      ws["!merges"] = [
        // Main employee heading
        { s: { r: 0, c: 0 }, e: { r: 0, c: 3 } },

        // Fixed Salary section span
        { s: { r: 2, c: 0 }, e: { r: 8, c: 0 } },

        // Statutory Deductions section span
        { s: { r: 9, c: 0 }, e: { r: 14, c: 0 } },

        // Note row span across columns A to D
        { s: { r: 17, c: 0 }, e: { r: 17, c: 3 } },
      ];

      // ------------------------------------------
      // Styling & Borders (Covering up to row index 16)
      // ------------------------------------------

      const thinBorder = {
        style: "thin",
        color: { rgb: "000000" },
      };

      const fullBorder = {
        top: thinBorder,
        bottom: thinBorder,
        left: thinBorder,
        right: thinBorder,
      };

      const centerAlignment = {
        horizontal: "center",
        vertical: "center",
        wrapText: true,
      };

      const leftAlignment = {
        horizontal: "left",
        vertical: "center",
        wrapText: true,
      };

      const rightAlignment = {
        horizontal: "left",
        vertical: "center",
      };

      // Apply borders and fonts to all table data rows (0 to 16)
      for (let r = 0; r <= 16; r++) {
        for (let c = 0; c <= 3; c++) {
          const cellRef = XLSX.utils.encode_cell({ r, c });

          if (!ws[cellRef]) {
            ws[cellRef] = {
              t: "s",
              v: "",
            };
          }

          ws[cellRef].s = {
            border: fullBorder,
            font: {
              name: "Arial",
              sz: 11,
            },
            alignment: c === 0 ? leftAlignment : rightAlignment,
          };
        }
      }

      // ------------------------------------------
      // Main employee heading
      // ------------------------------------------

      ws["A1"].s = {
        font: {
          name: "Arial",
          sz: 14,
          bold: true,
        },
        alignment: centerAlignment,
        border: fullBorder,
      };

      // ------------------------------------------
      // Column headings
      // ------------------------------------------

      ["B2", "C2", "D2"].forEach((cell) => {
        ws[cell].s = {
          font: {
            name: "Arial",
            sz: 12,
            bold: true,
          },
          alignment: {
            horizontal: "left",
            vertical: "center",
          },
          border: fullBorder,
        };
      });

      // ------------------------------------------
      // Section headings
      // ------------------------------------------

      ["A3", "A10"].forEach((cell) => {
        ws[cell].s = {
          font: {
            name: "Arial",
            sz: 12,
            bold: true,
          },
          alignment: {
            horizontal: "left",
            vertical: "center",
            wrapText: true,
          },
          border: fullBorder,
        };
      });

      // ------------------------------------------
      // Number formatting (Covering rows 2 to 16)
      // ------------------------------------------

      for (let r = 2; r <= 16; r++) {
        ["C", "D"].forEach((col) => {
          const cellRef = `${col}${r + 1}`;

          if (ws[cellRef] && typeof ws[cellRef].v === "number") {
            ws[cellRef].z = col === "C" ? "#,##0.##" : "#,##0";
          }
        });
      }

      // ------------------------------------------
      // Highlights & Total rows
      // ------------------------------------------

      const highlightStyle = {
        fill: {
          patternType: "solid",
          fgColor: {
            rgb: "D5E1FF",
          },
        },
        font: {
          name: "Arial",
          sz: 11,
          bold: true,
          color: {
            rgb: "000000",
          },
        },
        border: fullBorder,
        alignment: {
          horizontal: "left",
          vertical: "center",
        },
      };

      // Apply highlight style to Gross, Total Deductions, Net Pay, and Net In-Hand Salary
      const highlightRows = [9, 14, 15, 17]; // Excel row numbers for Gross (9), Total Deductions (14), Net Pay (15), Net In-Hand (17)
      highlightRows.forEach((rNum) => {
        ["B", "C", "D"].forEach((col) => {
          const cellRef = `${col}${rNum}`;
          if (ws[cellRef]) {
            ws[cellRef].s = {
              ...ws[cellRef].s,
              ...highlightStyle,
            };
          }
        });
      });

      // ------------------------------------------
      // Note below the salary table (Row 18 / Index 17)
      // ------------------------------------------

      ws["A18"].s = {
        font: {
          name: "Arial",
          sz: 11,
          bold: true,
        },
        alignment: {
          horizontal: "left",
          vertical: "center",
        },
        border: fullBorder,
      };

      // ------------------------------------------
      // Separate income tax worksheet
      // ------------------------------------------

      // ------------------------------------------
      // Income Tax Details - SAME WORKSHEET
      // ------------------------------------------

      const taxStartRow = 18;

      const taxRows = [
        ["INCOME TAX / TDS DETAILS", "Amount", ""],
        ["Tax Regime", taxRegime === "new" ? "New Regime" : "Old Regime"],
        ["Annual Taxable Salary", taxResult.annualTaxableSalary],
        ["Standard Deduction", taxResult.standardDeduction],
        ["Additional Deductions", taxResult.additionalDeductions],
        ["Taxable Income", taxResult.taxableIncome],
        ["Tax After Rebate", taxResult.taxBeforeCess],
        ["Rebate", taxResult.rebate],
        ["Health & Education Cess", taxResult.cess],
        ["Total Annual Tax Liability", taxResult.totalTax],
        ["TDS Already Deducted", taxResult.previousTDS],
        ["Remaining Tax Liability", taxResult.remainingTax],
        ["Remaining Payroll Months", taxResult.remainingMonths],
        ["Monthly TDS", taxResult.monthlyTDS],
        [],
        ["FINAL MONTHLY TAKE-HOME SALARY"],
        ["Gross Salary", result.gross],
        ["Employee PF", result.employeePF],
        ["Employee ESI", result.employeeESI],
        ["Monthly TDS", taxResult.monthlyTDS],
        ["Net In-Hand Salary", monthlyInHand],
      ];

      XLSX.utils.sheet_add_aoa(ws, taxRows, {
        origin: `A${taxStartRow}`,
      });

      // Style tax section
      const taxHeaderRow = taxStartRow - 1;

      ["A", "B"].forEach((col) => {
        const cell = ws[`${col}${taxStartRow}`];

        if (cell) {
          cell.s = {
            font: {
              name: "Arial",
              sz: 12,
              bold: true,
            },
            alignment: {
              horizontal: "left",
              vertical: "center",
            },
            border: fullBorder,
          };
        }
      });

      // Style remaining tax rows
      for (let r = taxHeaderRow + 1; r < taxHeaderRow + taxRows.length; r++) {
        for (let c = 0; c < 2; c++) {
          const cellRef = XLSX.utils.encode_cell({
            r,
            c,
          });

          if (!ws[cellRef]) continue;

          ws[cellRef].s = {
            font: {
              name: "Arial",
              sz: 11,
            },
            alignment: leftAlignment,
            border: fullBorder,
          };

          if (c === 1 && typeof ws[cellRef].v === "number") {
            ws[cellRef].z = "#,##0.##";
          }
        }
      }

      // Bold final tax totals
      const taxBoldRows = [taxStartRow + 9, taxStartRow + 13, taxStartRow + 20];

      taxBoldRows.forEach((rowNumber) => {
        ["A", "B"].forEach((col) => {
          const cell = ws[`${col}${rowNumber}`];

          if (cell) {
            cell.s = {
              ...cell.s,
              font: {
                name: "Arial",
                sz: 11,
                bold: true,
              },
            };
          }
        });
      });

      // Merge final monthly take-home heading
      ws["!merges"].push({
        s: {
          r: taxStartRow + 14,
          c: 0,
        },
        e: {
          r: taxStartRow + 14,
          c: 1,
        },
      });

      // ------------------------------------------
      // Create SINGLE worksheet workbook
      // ------------------------------------------

      const wb = XLSX.utils.book_new();

      XLSX.utils.book_append_sheet(wb, ws, "Salary Breakup");

      // ------------------------------------------
      // Download Excel
      // ------------------------------------------

      XLSX.writeFile(wb, "Salary_Breakup.xlsx");
    } catch (error) {
      console.error("Error exporting salary breakup:", error);

      alert("Error exporting Excel file. Please try again.");
    } finally {
      setExporting(false);
    }
  }, [result, taxResult, taxRegime, monthlyInHand]);

  // --------------------------------------------------
  // UI
  // --------------------------------------------------

  return (
    <div className="page-content">
      <div className="page-header">
        <div>
          <div className="page-eyebrow">PAYROLL MANAGEMENT</div>
          <h1>CTC Calculator</h1>
          <p>
            View salary components, statutory deductions and income tax in
            monthly and yearly format.
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="primary-button"
            onClick={exportSalarySlip}
            disabled={exporting}
          >
            <FileText size={16} />
            {exporting ? "Generating..." : "Export Excel"}
          </button>

          <button
            type="button"
            className="secondary-button"
            onClick={resetCalculator}
          >
            <RotateCcw size={16} />
            Reset
          </button>
        </div>
      </div>

      {/* CTC Input */}
      <div className="content-card ctc-card" style={{ padding: "12px" }}>
        <div className="card-heading">
          <h2>Enter Annual CTC</h2>
        </div>

        <div className="ctc-input-section">
          <div className="ctc-field">
            <label htmlFor="annualCTC">Annual Cost to Company (CTC)</label>

            <div className="ctc-input-wrap">
              <span className="ctc-currency">₹</span>
              <input
                type="number"
                id="annualCTC"
                value={annualCTC}
                min="0"
                step="1"
                onChange={handleCTCChange}
                className="ctc-input"
              />
            </div>
          </div>

          <div className="ctc-monthly-preview">
            <span>Monthly CTC</span>
            <strong>{formatMoney(result.monthlyCTC)}</strong>
          </div>
        </div>
      </div>

      {/* Summary Grid */}
      <div className="ctc-summary-grid">
        <div className="ctc-summary-card ctc-summary-highlight">
          <span>Annual CTC</span>
          <strong>{formatMoney(result.annualCTC)}</strong>
        </div>

        <div className="ctc-summary-card">
          <span>Monthly CTC</span>
          <strong>{formatMoney(result.monthlyCTC)}</strong>
        </div>

        <div className="ctc-summary-card">
          <span>Monthly Gross Salary</span>
          <strong>{formatMoney(result.gross)}</strong>
        </div>

        <div className="ctc-summary-card ctc-summary-net">
          <span>Monthly In-Hand Salary</span>
          <strong>{formatMoney(monthlyInHand)}</strong>
        </div>
      </div>

      {/* Salary Breakup */}
      <div className="content-card ctc-card">
        <div className="ctc-section-heading">
          <h2>Salary Breakup</h2>
        </div>

        <div className="ctc-table-wrap">
          <table className="ctc-table">
            <thead>
              <tr>
                <th>Salary Component</th>
                <th>Monthly</th>
                <th>Yearly</th>
              </tr>
            </thead>

            <tbody>
              <tr>
                <td>Basic Salary</td>
                <td>{formatMoney(result.basic)}</td>
                <td>{formatMoney(result.basic * 12)}</td>
              </tr>
              <tr>
                <td>HRA</td>
                <td>{formatMoney(result.hra)}</td>
                <td>{formatMoney(result.hra * 12)}</td>
              </tr>
              <tr>
                <td>Special Allowance</td>
                <td>{formatMoney(result.special)}</td>
                <td>{formatMoney(result.special * 12)}</td>
              </tr>
              <tr>
                <td>LTA</td>
                <td>{formatMoney(result.lta)}</td>
                <td>{formatMoney(result.lta * 12)}</td>
              </tr>
              <tr>
                <td>ESI Employer Contribution</td>
                <td>{formatMoney(result.employerESI)}</td>
                <td>{formatMoney(result.employerESI * 12)}</td>
              </tr>
              <tr>
                <td>PF Employer Contribution</td>
                <td>{formatMoney(result.employerPF)}</td>
                <td>{formatMoney(result.employerPF * 12)}</td>
              </tr>
              <tr className="ctc-total-row">
                <td>Total CTC</td>
                <td>{formatMoney(result.monthlyCTC)}</td>
                <td>{formatMoney(result.annualCTC)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Earnings and Employee Deductions */}
      <div className="ctc-two-column">
        <div className="content-card ctc-card">
          <div className="ctc-section-heading">
            <h2>Earnings / Salary Components</h2>
            <span className="ctc-pill">Monthly</span>
          </div>

          <div className="ctc-table-wrap">
            <table className="ctc-table">
              <thead>
                <tr>
                  <th>Component</th>
                  <th>Amount</th>
                </tr>
              </thead>

              <tbody>
                <tr>
                  <td>Basic Salary</td>
                  <td>{formatMoney(result.basic)}</td>
                </tr>
                <tr>
                  <td>House Rent Allowance (HRA)</td>
                  <td>{formatMoney(result.hra)}</td>
                </tr>
                <tr>
                  <td>Leave Travel Allowance (LTA)</td>
                  <td>{formatMoney(result.lta)}</td>
                </tr>
                <tr>
                  <td>Special Allowance</td>
                  <td>{formatMoney(result.special)}</td>
                </tr>
                <tr className="ctc-total-row">
                  <td>Gross Salary</td>
                  <td>{formatMoney(result.gross)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="content-card ctc-card">
          <div className="ctc-section-heading">
            <h2>Employee Deductions</h2>
            <span className="ctc-pill">Monthly</span>
          </div>

          <div className="ctc-table-wrap">
            <table className="ctc-table">
              <thead>
                <tr>
                  <th>Deduction</th>
                  <th>Amount</th>
                </tr>
              </thead>

              <tbody>
                <tr>
                  <td>Employee PF</td>
                  <td>{formatMoney(result.employeePF)}</td>
                </tr>
                <tr>
                  <td>Employee ESI</td>
                  <td>{formatMoney(result.employeeESI)}</td>
                </tr>
                <tr>
                  <td>Income Tax / TDS</td>
                  <td>{formatMoney(taxResult.monthlyTDS)}</td>
                </tr>
                <tr className="ctc-total-row">
                  <td>Total Deductions Including TDS</td>
                  <td>
                    {formatMoney(result.totalDeductions + taxResult.monthlyTDS)}
                  </td>
                </tr>
                <tr className="ctc-net-row">
                  <td>Net In-Hand Salary</td>
                  <td>{formatMoney(monthlyInHand)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Employer and Annual Summary */}
      <div className="ctc-two-column">
        <div className="content-card ctc-card">
          <div className="ctc-section-heading">
            <h2>Employer Contributions</h2>
            <span className="ctc-pill">Monthly</span>
          </div>

          <div className="ctc-table-wrap">
            <table className="ctc-table">
              <thead>
                <tr>
                  <th>Contribution</th>
                  <th>Amount</th>
                </tr>
              </thead>

              <tbody>
                <tr>
                  <td>Employer PF</td>
                  <td>{formatMoney(result.employerPF)}</td>
                </tr>
                <tr>
                  <td>Employer ESI</td>
                  <td>{formatMoney(result.employerESI)}</td>
                </tr>
                <tr className="ctc-total-row">
                  <td>Total Employer Contribution</td>
                  <td>{formatMoney(result.totalEmployer)}</td>
                </tr>
                <tr className="ctc-total-row">
                  <td>Total Monthly CTC (Reconciled)</td>
                  <td>{formatMoney(result.reconciledCTC)}</td>
                </tr>
                <tr>
                  <td
                    colSpan={2}
                    style={{ textAlign: "left", fontWeight: "normal" }}
                  >
                    <strong>NOTE:</strong> Employer statutory contributions form
                    part of CTC and are not employee salary deductions.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div className="content-card ctc-card">
          <div className="ctc-section-heading">
            <h2>Annual Salary Summary</h2>
            <span className="ctc-pill">Annual</span>
          </div>

          <div className="ctc-table-wrap">
            <table className="ctc-table">
              <thead>
                <tr>
                  <th>Component</th>
                  <th>Annual Amount</th>
                </tr>
              </thead>

              <tbody>
                <tr>
                  <td>Annual Gross Salary</td>
                  <td>{formatMoney(result.annualGross)}</td>
                </tr>
                <tr>
                  <td>Annual Employee PF</td>
                  <td>{formatMoney(result.annualPF)}</td>
                </tr>
                <tr>
                  <td>Annual Employee ESI</td>
                  <td>{formatMoney(result.annualESI)}</td>
                </tr>
                <tr>
                  <td>Annual Projected TDS</td>
                  <td>{formatMoney(taxResult.monthlyTDS * 12)}</td>
                </tr>
                <tr className="ctc-net-row">
                  <td>Annual Projected In-Hand</td>
                  <td>
                    {formatMoney(
                      (result.netSalary - taxResult.monthlyTDS) * 12,
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Income Tax Calculator */}
      <div className="content-card ctc-card">
        <div className="ctc-section-heading">
          <h2>Income Tax / TDS Calculator</h2>
          <span className="ctc-pill">FY 2026-27</span>
        </div>

        <div style={{ padding: "12px" }}>
          <div className="ctc-two-column">
            <div className="ctc-field">
              <label htmlFor="taxRegime">Select Tax Regime</label>
              <select
                id="taxRegime"
                className="ctc-input"
                value={taxRegime}
                onChange={(e) => setTaxRegime(e.target.value as TaxRegime)}
              >
                <option value="new">New Tax Regime</option>
                <option value="old">Old Tax Regime</option>
              </select>
            </div>

            <div className="ctc-field">
              <label htmlFor="annualTaxableSalary">
                Annual Taxable Salary (Before Standard Deduction)
              </label>
              <div className="ctc-input-wrap">
                <span className="ctc-currency">₹</span>
                <input
                  id="annualTaxableSalary"
                  type="number"
                  min="0"
                  className="ctc-input"
                  value={annualTaxableSalary}
                  onChange={(e) => setAnnualTaxableSalary(e.target.value)}
                />
              </div>
            </div>

            <div className="ctc-field">
              <label htmlFor="previousTDS">
                TDS Already Deducted Before Current Month
              </label>
              <div className="ctc-input-wrap">
                <span className="ctc-currency">₹</span>
                <input
                  id="previousTDS"
                  type="number"
                  min="0"
                  className="ctc-input"
                  value={previousTDS}
                  onChange={(e) => setPreviousTDS(e.target.value)}
                />
              </div>
            </div>

            <div className="ctc-field">
              <label htmlFor="remainingMonths">
                Remaining Payroll Months (Including Current Month)
              </label>
              <input
                id="remainingMonths"
                type="number"
                min="1"
                max="12"
                className="ctc-input"
                value={remainingMonths}
                onChange={(e) => setRemainingMonths(e.target.value)}
              />
            </div>

            {taxRegime === "old" && (
              <div className="ctc-field">
                <label htmlFor="oldRegimeDeductions">
                  Additional Deductions (80C, 80D etc.)
                </label>
                <div className="ctc-input-wrap">
                  <span className="ctc-currency">₹</span>
                  <input
                    id="oldRegimeDeductions"
                    type="number"
                    min="0"
                    className="ctc-input"
                    value={oldRegimeDeductions}
                    onChange={(e) => setOldRegimeDeductions(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="ctc-note" style={{ marginTop: "16px" }}>
            <strong>Important:</strong> Annual Taxable Salary is editable
            independently of the CTC salary breakup. Enter the figure from your
            payroll annual taxable salary statement to match Razorpay. TDS
            already deducted should be the amount deducted before the current
            payroll month.
          </div>
        </div>

        <div className="ctc-table-wrap" style={{ padding: "12px" }}>
          <table className="ctc-table">
            <thead>
              <tr>
                <th>Income Tax Calculation</th>
                <th>Amount</th>
              </tr>
            </thead>

            <tbody>
              <tr>
                <td>Annual Taxable Salary</td>
                <td>{formatMoney(taxResult.annualTaxableSalary)}</td>
              </tr>
              <tr>
                <td>Standard Deduction</td>
                <td>{formatMoney(taxResult.standardDeduction)}</td>
              </tr>

              {taxRegime === "old" && (
                <tr>
                  <td>Additional Deductions</td>
                  <td>{formatMoney(taxResult.additionalDeductions)}</td>
                </tr>
              )}

              <tr className="ctc-total-row">
                <td>Net Taxable Income</td>
                <td>{formatMoney(taxResult.taxableIncome)}</td>
              </tr>
              <tr>
                <td>Tax After Rebate</td>
                <td>{formatMoney(taxResult.taxBeforeCess)}</td>
              </tr>
              <tr>
                <td>Rebate u/s 87A</td>
                <td>{formatMoney(taxResult.rebate)}</td>
              </tr>
              <tr>
                <td>Health & Education Cess (4%)</td>
                <td>{formatMoney(taxResult.cess)}</td>
              </tr>
              <tr className="ctc-total-row">
                <td>Total Annual Tax Liability</td>
                <td>{formatMoney(taxResult.totalTax)}</td>
              </tr>
              <tr>
                <td>TDS Already Deducted</td>
                <td>{formatMoney(taxResult.previousTDS)}</td>
              </tr>
              <tr>
                <td>Remaining Tax to be Deducted</td>
                <td>{formatMoney(taxResult.remainingTax)}</td>
              </tr>
              <tr>
                <td>Remaining Payroll Months</td>
                <td>{taxResult.remainingMonths}</td>
              </tr>
              <tr className="ctc-net-row">
                <td>Monthly TDS Deduction</td>
                <td>{formatMoney(taxResult.monthlyTDS)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Final Take Home */}
      <div className="content-card ctc-card">
        <div className="ctc-section-heading">
          <h2>Final Monthly Take-Home Salary</h2>
        </div>

        <div className="ctc-table-wrap">
          <table className="ctc-table">
            <tbody>
              <tr>
                <td>Monthly Gross Salary</td>
                <td>{formatMoney(result.gross)}</td>
              </tr>
              <tr>
                <td>Employee PF</td>
                <td>{formatMoney(result.employeePF)}</td>
              </tr>
              <tr>
                <td>Employee ESI</td>
                <td>{formatMoney(result.employeeESI)}</td>
              </tr>
              <tr>
                <td>Monthly TDS</td>
                <td>{formatMoney(taxResult.monthlyTDS)}</td>
              </tr>
              <tr className="ctc-net-row">
                <td>
                  <strong>Net In-Hand Salary</strong>
                </td>
                <td>
                  <strong>{formatMoney(monthlyInHand)}</strong>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Calculation Rules */}
      <div className="content-card ctc-card">
        <div className="card-heading" style={{ margin: "12px" }}>
          <h2>Calculation Rules</h2>
        </div>

        <div className="ctc-note">
          <strong>Salary structure:</strong> Basic = 50% of monthly CTC; HRA =
          50% of Basic; LTA = 10% of monthly CTC; Special Allowance = balancing
          amount to reach gross salary.
          <br />
          <br />
          <strong>PF:</strong> PF wages = Basic + LTA + Special Allowance. If PF
          wages exceed ₹25,000, employee and employer PF are each fixed at
          ₹3,000. Otherwise, each is 12% of PF wages.
          <br />
          <br />
          <strong>ESI:</strong> This calculator applies ESI when monthly CTC is
          ₹21,000 or below. Employee ESI = 0.75% of gross salary; employer ESI =
          3.25% of gross salary.
          <br />
          <br />
          <strong>New Regime:</strong> Standard deduction ₹75,000. Tax slabs
          used are 0%, 5%, 10%, 15%, 20%, 25% and 30% as configured for FY
          2026-27.
          <br />
          <br />
          <strong>Old Regime:</strong> Standard deduction ₹50,000. Additional
          deductions can be entered manually.
          <br />
          <br />
          <strong>TDS:</strong> Remaining annual tax liability = total tax
          liability minus TDS already deducted. Monthly TDS = remaining
          liability divided by remaining payroll months.
          <br />
          <br />
          <strong>Note:</strong> The tax calculation is based on the entered
          annual taxable salary and the configured tax rules. Actual payroll TDS
          can also depend on employee residency, declarations, exemptions, other
          income, surcharge and payroll rounding policies. Verify the applicable
          FY 2026-27 tax rules before using this for actual payroll deductions.
        </div>
      </div>
    </div>
  );
}
