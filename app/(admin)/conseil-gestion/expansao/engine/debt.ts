import type { DebtMonth, DebtSystem } from "../types";
export function buildDebtSchedule({principal,annualInterestRate,termMonths,graceMonths,system}:{principal:number;annualInterestRate:number;termMonths:number;graceMonths:number;system:DebtSystem;}):DebtMonth[]{
  const debt=Math.max(0,principal);
  const term=Math.max(0,Math.round(termMonths));
  const grace=Math.min(term,Math.max(0,Math.round(graceMonths)));
  if(debt<=0||term<=0) return [];
  const rate=Math.max(0,annualInterestRate)/12;
  const amortizationMonths=Math.max(1,term-grace);
  const annuity=rate===0?debt/amortizationMonths:debt*(rate*Math.pow(1+rate,amortizationMonths))/(Math.pow(1+rate,amortizationMonths)-1);
  const constantPrincipal=debt/amortizationMonths;
  const result:DebtMonth[]=[];
  let balance=debt;
  for(let month=1;month<=term;month++){
    const openingBalance=balance;
    const interest=openingBalance*rate;
    let principalPaid=0;
    let payment=0;
    if(month<=grace){payment=interest;}
    else if(system==="ANNUITY"){
      payment=Math.min(openingBalance+interest,annuity);
      principalPaid=Math.max(0,payment-interest);
    }else{
      principalPaid=Math.min(openingBalance,constantPrincipal);
      payment=principalPaid+interest;
    }
    balance=Math.max(0,openingBalance-principalPaid);
    result.push({month,openingBalance,payment,interest,principal:principalPaid,closingBalance:balance});
  }
  return result;
}
