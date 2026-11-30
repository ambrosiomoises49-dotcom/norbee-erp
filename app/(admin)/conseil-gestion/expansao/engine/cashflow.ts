import type { ExpansionInput, ProjectionMonth } from "../types";
import { buildMaturationCurve } from "./maturation";
import { buildDebtSchedule } from "./debt";

export function buildProjection(input:ExpansionInput){
  const {horizonMonths,investment,operations,financing}=input;
  const horizon=Math.max(1,Math.round(horizonMonths));
  const totalInvestment=Math.max(0,investment.initialInvestment)+Math.max(0,investment.workingCapital);
  const plannedOwnCapital=Math.max(0,financing.ownCapital);
  const debtAmount=Math.max(0,financing.debtAmount);
  const totalPlannedFunding=plannedOwnCapital+debtAmount;
  const initialFundingGap=Math.max(0,totalInvestment-totalPlannedFunding);
  const initialFundingSurplus=Math.max(0,totalPlannedFunding-totalInvestment);
  const effectiveInitialEquity=plannedOwnCapital+initialFundingGap;

  const maturityCurve=buildMaturationCurve({
    profile:operations.maturationProfile,
    maturationMonths:operations.maturationMonths,
    horizonMonths:horizon,
    customMaturation:operations.customMaturation,
  });

  const debtSchedule=buildDebtSchedule({
    principal:debtAmount,
    annualInterestRate:financing.annualInterestRate,
    termMonths:financing.termMonths,
    graceMonths:financing.graceMonths,
    system:financing.debtSystem,
  });

  let cumulativeProjectCashFlow=-totalInvestment;
  let cumulativeEquityInvestorCashFlow=-effectiveInitialEquity;
  let liquidityBalance=initialFundingSurplus;

  const projection:ProjectionMonth[]=Array.from({length:horizon},(_,index)=>{
    const month=index+1;
    const maturityRate=maturityCurve[index]??1;
    const sales=Math.max(0,operations.matureMonthlySales)*maturityRate;
    const grossMargin=sales*Math.max(0,operations.grossMarginRate);
    const variableCosts=sales*Math.max(0,operations.variableCostRate);
    const fixedCosts=Math.max(0,operations.fixedMonthlyCosts);
    const operatingProfit=grossMargin-variableCosts-fixedCosts;

    const debtRow=debtSchedule.find(item=>item.month===month);
    const debtPayment=debtRow?.payment??0;
    const debtInterest=debtRow?.interest??0;
    const debtPrincipal=debtRow?.principal??0;
    const debtBalance=debtRow?.closingBalance??0;

    const projectCashFlow=operatingProfit;
    const equityCashFlowBeforeInjection=operatingProfit-debtPayment;
    const liquidityBeforeInjection=liquidityBalance+equityCashFlowBeforeInjection;
    const additionalEquityInjection=Math.max(0,-liquidityBeforeInjection);
    liquidityBalance=liquidityBeforeInjection+additionalEquityInjection;

    const equityInvestorCashFlow=equityCashFlowBeforeInjection-additionalEquityInjection;
    cumulativeProjectCashFlow+=projectCashFlow;
    cumulativeEquityInvestorCashFlow+=equityInvestorCashFlow;

    return {
      month,maturityRate,sales,grossMargin,variableCosts,fixedCosts,operatingProfit,
      debtPayment,debtInterest,debtPrincipal,debtBalance,
      projectCashFlow,equityCashFlowBeforeInjection,additionalEquityInjection,
      equityInvestorCashFlow,cumulativeProjectCashFlow,cumulativeEquityInvestorCashFlow,
      liquidityBeforeInjection,liquidityBalance
    };
  });

  return {projection,debtSchedule,totalInvestment,plannedOwnCapital,debtAmount,totalPlannedFunding,initialFundingGap,initialFundingSurplus,effectiveInitialEquity};
}
