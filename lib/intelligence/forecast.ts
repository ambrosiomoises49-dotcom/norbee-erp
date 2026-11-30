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

  /**
   * No Python chamava-se branch_id.
   * No Norbee usamos diretamente Cantina.id.
   */
  cantinaId: string;

  horizonDays?: number;
};

export function forecastDemand({
  sales,
  productId,
  cantinaId,
  horizonDays = 30,
}: ForecastDemandInput): ForecastResult {
  if (
    !Number.isInteger(horizonDays) ||
    horizonDays <= 0
  ) {
    throw new Error(
      "FORECAST_HORIZON_INVALID"
    );
  }

  if (sales.length < 14) {
    throw new Error(
      "FORECAST_HISTORY_INSUFFICIENT"
    );
  }

  if (
    sales.some(
      (value) =>
        !Number.isFinite(value) ||
        value < 0
    )
  ) {
    throw new Error(
      "FORECAST_SALES_INVALID"
    );
  }

  /*
   * Preservamos exatamente a lógica Python:
   * no máximo os últimos 28 dias.
   */
  const recent = sales.slice(-28);

  const avg = mean(recent);

  const sigma =
    recent.length > 1
      ? sampleStdDev(recent)
      : 0;

  const expected =
    avg * horizonDays;

  /*
   * Mesmo intervalo aproximado do Python:
   *
   * 1.96 × sigma × sqrt(horizon)
   */
  const uncertainty =
    1.96 *
    sigma *
    Math.sqrt(horizonDays);

  return {
    productId,
    cantinaId,
    horizonDays,

    expectedDemand:
      roundTo(expected, 2),

    lowerBound:
      roundTo(
        Math.max(
          0,
          expected - uncertainty
        ),
        2
      ),

    upperBound:
      roundTo(
        expected + uncertainty,
        2
      ),

    averageDailyDemand:
      roundTo(avg, 2),
  };
}