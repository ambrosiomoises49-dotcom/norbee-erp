import type { ExpansionInput, ExpansionResult } from "../types";
import { buildProjection } from "./cashflow";
import { calculateBreakEvenMonthlySales } from "./breakEven";
import { calculateNpv } from "./npv";
import { calculateMonthlyIrr, monthlyToAnnualRate } from "./irr";

export function simulateExpansion(input:ExpansionInput):ExpansionResult{
  const built=buildProjection(input);

  const breakEvenMonthlySales=calculateBreakEvenMonthlySales({
    grossMarginRate:input.operations.grossMarginRate,
    variableCostRate:input.operations.variableCostRate,
    fixedMonthlyCosts:input.operations.fixedMonthlyCosts,
  });

  const firstOperatingProfitMonth=built.projection.find(r=>r.operatingProfit>0)?.month??null;
  const firstPositiveEquityCashFlowMonth=built.projection.find(r=>r.equityCashFlowBeforeInjection>0)?.month??null;
  const projectPaybackMonth=built.projection.find(r=>r.cumulativeProjectCashFlow>=0)?.month??null;
  const equityPaybackMonth=built.projection.find(r=>r.cumulativeEquityInvestorCashFlow>=0)?.month??null;

  const operatingEquityInjections=built.projection.reduce((t,r)=>t+r.additionalEquityInjection,0);
  const totalEquityCommitted=built.effectiveInitialEquity+operatingEquityInjections;
  const firstAdditionalInjectionMonth=built.projection.find(r=>r.additionalEquityInjection>0)?.month??null;

  const totalInterestPaid=built.debtSchedule.reduce((t,r)=>t+r.interest,0);
  const totalDebtPaid=built.debtSchedule.reduce((t,r)=>t+r.payment,0);

  const projectCashFlows=[-built.totalInvestment,...built.projection.map(r=>r.projectCashFlow)];
  const equityCashFlows=[-built.effectiveInitialEquity,...built.projection.map(r=>r.equityInvestorCashFlow)];

  const projectNpv=calculateNpv({cashFlows:projectCashFlows,annualDiscountRate:input.projectDiscountRateAnnual});
  const equityNpv=calculateNpv({cashFlows:equityCashFlows,annualDiscountRate:input.equityDiscountRateAnnual});
  const projectIrrMonthly=calculateMonthlyIrr(projectCashFlows);
  const equityIrrMonthly=calculateMonthlyIrr(equityCashFlows);

  return {
    inputs:input,
    breakEvenMonthlySales,
    firstOperatingProfitMonth,
    firstPositiveEquityCashFlowMonth,
    financing:{
      totalInvestment:built.totalInvestment,
      plannedOwnCapital:built.plannedOwnCapital,
      debtAmount:built.debtAmount,
      totalPlannedFunding:built.totalPlannedFunding,
      initialFundingGap:built.initialFundingGap,
      initialFundingSurplus:built.initialFundingSurplus,
      effectiveInitialEquity:built.effectiveInitialEquity,
      operatingEquityInjections,
      totalEquityCommitted,
      firstAdditionalInjectionMonth,
      totalInterestPaid,
      totalDebtPaid,
    },
    project:{
      paybackMonth:projectPaybackMonth,
      npv:projectNpv,
      irrMonthly:projectIrrMonthly,
      irrAnnual:projectIrrMonthly===null?null:monthlyToAnnualRate(projectIrrMonthly),
    },
    equity:{
      paybackMonth:equityPaybackMonth,
      npv:equityNpv,
      irrMonthly:equityIrrMonthly,
      irrAnnual:equityIrrMonthly===null?null:monthlyToAnnualRate(equityIrrMonthly),
    },
    projection:built.projection,
    debtSchedule:built.debtSchedule,
  };
}
