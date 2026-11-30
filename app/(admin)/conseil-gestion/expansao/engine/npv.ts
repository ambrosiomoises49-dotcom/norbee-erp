export function calculateNpv({cashFlows,annualDiscountRate}:{cashFlows:number[];annualDiscountRate:number;}){
  const safeAnnualRate=Math.max(-0.999999,annualDiscountRate);
  const monthlyRate=Math.pow(1+safeAnnualRate,1/12)-1;
  return cashFlows.reduce((total,cashFlow,index)=>total+cashFlow/Math.pow(1+monthlyRate,index),0);
}
