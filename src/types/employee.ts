
// export interface Employee {
//   _row?: number;
//   employee_id?: string | number;
//   employee_name?: string;
//   department?: string;
//   manager?: string;
//   doj?: string;
//   employee_status?: string;
//   last_working_day?: string;
//   insurance?: string;
//   assets_record?: string;
//   increment_cycle_month?: string;
//   addition?: string | number;
//   addition_amount?: string | number;
//   deduction?: string | number;
//   deduction_amount?: string | number;
//   remarks_1?: string;
//   remarks_2?: string;
//   next_action?: string;

//   // Supports any additional columns in your Google Sheet.
//   [key: string]: unknown;
// }

export interface Employee {
  _row?: number;
  employee_id?: string | number;
  employee_name?: string;
  email?: string;
  department?: string;
  location?: string;
  work_status?: string;
  manager?: string;
  doj?: string;
  employee_status?: string;
  last_working_day?: string;
  insurance?: string;
  assets_record?: string;
  increment_cycle_month?: string;
  addition?: string | number;
  addition_amount?: string | number;
  deduction?: string | number;
  deduction_amount?: string | number;
  remarks_1?: string;
  remarks_2?: string;
  next_action?: string;

  // Supports any additional columns in your Google Sheet.
  [key: string]: unknown;
}
