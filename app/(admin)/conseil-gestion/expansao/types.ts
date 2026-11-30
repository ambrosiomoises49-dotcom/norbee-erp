export type MaturationProfile = "FAST" | "NORMAL" | "SLOW" | "CUSTOM";
export type DebtSystem = "ANNUITY" | "CONSTANT_PRINCIPAL";

export type ExpansionInput = {
  horizonMonths: number;
  investment: { initialInvestment: number; workingCapital: number; };
  operations: {
    matureMonthlySales: number;
    grossMarginRate: number;
    fixedMonthlyCosts: number;
    variableCostRate: number;
    maturationProfile: MaturationProfile;
    maturationMonths: number;
    customMaturation?: number[];
  };
  financing: {
    ownCapital: number;
    debtAmount: number;
    annualInterestRate: number;
    termMonths: number;
    graceMonths: number;
    debtSystem: DebtSystem;
  };
  projectDiscountRateAnnual: number;
  equityDiscountRateAnnual: number;
};

export type DebtMonth = {
  month: number;
  openingBalance: number;
  payment: number;
  interest: number;
  principal: number;
  closingBalance: number;
};

export type ProjectionMonth = {
  month: number;
  maturityRate: number;
  sales: number;
  grossMargin: number;
  variableCosts: number;
  fixedCosts: number;
  operatingProfit: number;
  debtPayment: number;
  debtInterest: number;
  debtPrincipal: number;
  debtBalance: number;
  projectCashFlow: number;
  equityCashFlowBeforeInjection: number;
  additionalEquityInjection: number;
  equityInvestorCashFlow: number;
  cumulativeProjectCashFlow: number;
  cumulativeEquityInvestorCashFlow: number;
  liquidityBeforeInjection: number;
  liquidityBalance: number;
};

export type FinancialMetrics = {
  paybackMonth: number | null;
  npv: number | null;
  irrMonthly: number | null;
  irrAnnual: number | null;
};

export type ExpansionResult = {
  inputs: ExpansionInput;
  breakEvenMonthlySales: number | null;
  firstOperatingProfitMonth: number | null;
  firstPositiveEquityCashFlowMonth: number | null;
  financing: {
    totalInvestment: number;
    plannedOwnCapital: number;
    debtAmount: number;
    totalPlannedFunding: number;
    initialFundingGap: number;
    initialFundingSurplus: number;
    effectiveInitialEquity: number;
    operatingEquityInjections: number;
    totalEquityCommitted: number;
    firstAdditionalInjectionMonth: number | null;
    totalInterestPaid: number;
    totalDebtPaid: number;
  };
  project: FinancialMetrics;
  equity: FinancialMetrics;
  projection: ProjectionMonth[];
  debtSchedule: DebtMonth[];
};
