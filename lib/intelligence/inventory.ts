import {
  inverseStandardNormal,
  mean,
  roundTo,
  sampleStdDev,
} from "./statistics";

export type InventoryDecision = {
  averageDailyDemand: number;

  demandDuringLeadTime: number;

  reorderPoint: number;

  safetyStock: number;

  targetStock: number;

  recommendedQuantity: number;

  estimatedCost: number;

  stockoutRiskBeforeDelivery: number;
};

export type RecommendPurchaseInput = {
  sales: number[];

  currentStock: number;

  leadTimeDays: number;

  reviewDays: number;

  serviceLevel: number;

  unitCost: number;

  packSize?: number;

  onOrder?: number;

  backorders?: number;
};

export function recommendPurchase({
  sales,
  currentStock,
  leadTimeDays,
  reviewDays,
  serviceLevel,
  unitCost,
  packSize = 1,
  onOrder = 0,
  backorders = 0,
}: RecommendPurchaseInput): InventoryDecision {
  if (sales.some((value) => !Number.isFinite(value) || value < 0)) {
  throw new Error("INVENTORY_SALES_INVALID");
}

  if (
    sales.some(
      (value) =>
        !Number.isFinite(value) ||
        value < 0
    )
  ) {
    throw new Error(
      "INVENTORY_SALES_INVALID"
    );
  }

  if (
    currentStock < 0 ||
    onOrder < 0 ||
    backorders < 0
  ) {
    throw new Error(
      "INVENTORY_STOCK_INVALID"
    );
  }

  if (
    leadTimeDays < 0 ||
    reviewDays < 1
  ) {
    throw new Error(
      "INVENTORY_PERIOD_INVALID"
    );
  }

  if (
    !(
      serviceLevel > 0 &&
      serviceLevel < 1
    )
  ) {
    throw new Error(
      "INVENTORY_SERVICE_LEVEL_INVALID"
    );
  }

  if (
    unitCost < 0 ||
    packSize < 1
  ) {
    throw new Error(
      "INVENTORY_COST_OR_PACK_INVALID"
    );
  }
if (sales.length === 0) {
  return {
    averageDailyDemand: 0,
    demandDuringLeadTime: 0,
    reorderPoint: 0,
    safetyStock: 0,
    targetStock: 0,
    recommendedQuantity: 0,
    estimatedCost: 0,
    stockoutRiskBeforeDelivery: 0,
  };
}
  /*
   * Igual ao Python:
   * exatamente últimos 28 valores.
   */
  const dailyMean = mean(sales);
const dailyStd = sales.length > 1
  ? sampleStdDev(sales)
  : 0;
  /*
   * Equivalente a:
   *
   * NormalDist().inv_cdf(service_level)
   */
  const z =
    inverseStandardNormal(
      serviceLevel
    );

  /*
   * Período de proteção:
   *
   * lead time
   * +
   * período até próxima revisão.
   */
  const protectionDays =
    leadTimeDays +
    reviewDays;

  const safetyStock =
    Math.max(
      0,
      Math.ceil(
        z *
          dailyStd *
          Math.sqrt(
            protectionDays
          )
      )
    );

  const reorderPoint =
    Math.ceil(
      dailyMean *
        leadTimeDays +
        z *
          dailyStd *
          Math.sqrt(
            leadTimeDays
          )
    );

  const targetStock =
    Math.ceil(
      dailyMean *
        protectionDays
    ) +
    safetyStock;

  const inventoryPosition =
    currentStock +
    onOrder -
    backorders;

  const needed =
    Math.max(
      0,
      targetStock -
        inventoryPosition
    );

  /*
   * Compra sempre em embalagens completas.
   */
  const recommendedQuantity =
    Math.ceil(
      needed / packSize
    ) *
    packSize;

  const leadDemand =
    dailyMean *
    leadTimeDays;

  const leadSigma =
    dailyStd *
    Math.sqrt(
      leadTimeDays
    );

  /*
   * Mantemos exatamente a regra Python:
   *
   * o risco antes da entrega considera
   * stock atual - backorders.
   *
   * Não assume que encomendas pendentes
   * chegam a tempo.
   */
  const availableNow =
    Math.max(
      0,
      currentStock -
        backorders
    );

  let risk: number;

  if (leadSigma > 0) {
    const zRisk =
      (availableNow -
        leadDemand) /
      leadSigma;

    risk =
      1 -
      normalCdf(zRisk);
  } else {
    risk =
      leadDemand >
      availableNow
        ? 1
        : 0;
  }

  return {
    averageDailyDemand:
      roundTo(
        dailyMean,
        2
      ),

    demandDuringLeadTime:
      roundTo(
        leadDemand,
        2
      ),

    reorderPoint:
      Math.max(
        0,
        reorderPoint
      ),

    safetyStock,

    targetStock,

    recommendedQuantity,

    estimatedCost:
      roundTo(
        recommendedQuantity *
          unitCost,
        2
      ),

    stockoutRiskBeforeDelivery:
      roundTo(
        Math.max(
          0,
          Math.min(
            1,
            risk
          )
        ),
        4
      ),
  };
}

/*
 * CDF Normal padrão.
 *
 * Precisamos desta função apenas para
 * calcular o risco de rutura.
 */
function normalCdf(
  value: number
): number {
  return (
    0.5 *
    (1 +
      erf(
        value /
          Math.sqrt(2)
      ))
  );
}

/*
 * Aproximação numérica de erf().
 * Sem dependências externas.
 */
function erf(value: number): number {
  const sign =
    value < 0 ? -1 : 1;

  const x =
    Math.abs(value);

  const a1 =
    0.254829592;
  const a2 =
    -0.284496736;
  const a3 =
    1.421413741;
  const a4 =
    -1.453152027;
  const a5 =
    1.061405429;
  const p =
    0.3275911;

  const t =
    1 /
    (1 + p * x);

  const y =
    1 -
    (((((a5 * t + a4) * t +
      a3) *
      t +
      a2) *
      t +
      a1) *
      t) *
      Math.exp(-x * x);

  return sign * y;
}