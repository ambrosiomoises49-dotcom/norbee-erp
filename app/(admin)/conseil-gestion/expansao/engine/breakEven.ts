export function calculateBreakEvenMonthlySales({grossMarginRate,variableCostRate,fixedMonthlyCosts}:{grossMarginRate:number;variableCostRate:number;fixedMonthlyCosts:number;}){
  const contributionRate=grossMarginRate-variableCostRate;
  if(contributionRate<=0) return null;
  return Math.max(0,fixedMonthlyCosts)/contributionRate;
}
