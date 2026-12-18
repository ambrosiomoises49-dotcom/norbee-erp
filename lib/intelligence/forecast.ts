import {
  mean,
  roundTo,
  sampleStdDev,
} from "./statistics";

export type ForecastResult = {
  productId: string;
  cantinaId: string;
  horizonDays: number;
  expectedDemand: number;
  lowerBound: number;
  upperBound: number;
  averageDailyDemand: number;
};

type ForecastDemandInput = {
  sales: number[];
  productId: string;
  cantinaId: string;
  horizonDays?: number;
};

export function forecastDemand({
  sales,
  productId,
  cantinaId,
  horizonDays = 30,
}: ForecastDemandInput): ForecastResult {
  if (!Number.isInteger(horizonDays) || horizonDays <= 0) {
    throw new Error("FORECAST_HORIZON_INVALID");
  }

  if (sales.some((value) => !Number.isFinite(value) || value < 0)) {
    throw new Error("FORECAST_SALES_INVALID");
  }

  // Sem dias disponíveis, não inventamos procura.
  if (sales.length === 0) {
    return {
      productId,
      cantinaId,
      horizonDays,
      expectedDemand: 0,
      lowerBound: 0,
      upperBound: 0,
      averageDailyDemand: 0,
    };
  }

  // Utiliza todos os dias em que houve disponibilidade real.
  const avg = mean(sales);
  const sigma = sales.length > 1 ? sampleStdDev(sales) : 0;

  const expected = avg * horizonDays;
  const uncertainty = 1.96 * sigma * Math.sqrt(horizonDays);

  return {
    productId,
    cantinaId,
    horizonDays,
    expectedDemand: roundTo(expected, 2),
    lowerBound: roundTo(Math.max(0, expected - uncertainty), 2),
    upperBound: roundTo(expected + uncertainty, 2),
    averageDailyDemand: roundTo(avg, 2),
  };
}