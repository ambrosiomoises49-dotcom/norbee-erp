import type {
  MaturationProfile,
} from "../types";

/* =========================================================
   HELPERS
   ========================================================= */

const clamp01 = (
  value: number
) =>
  Math.max(
    0,
    Math.min(
      1,
      value
    )
  );

/* =========================================================
   LOGISTIC CURVE
   ========================================================= */

function logistic(
  month: number,
  maturationMonths: number,
  midpointRatio: number
) {
  const maturity =
    Math.max(
      1,
      maturationMonths
    );

  /*
   * Mantemos a mesma inclinação para todos os perfis.
   *
   * O que muda é o ponto central da curva:
   *
   * FAST   -> mais cedo
   * NORMAL -> centro
   * SLOW   -> mais tarde
   */
  const steepness =
    0.8;

  const midpoint =
    maturity *
    midpointRatio;

  const raw =
    1 /
    (
      1 +
      Math.exp(
        -steepness *
          (
            month -
            midpoint
          )
      )
    );

  /*
   * Valor da curva exatamente no mês
   * de maturação.
   */
  const atMaturity =
    1 /
    (
      1 +
      Math.exp(
        -steepness *
          (
            maturity -
            midpoint
          )
      )
    );

  /*
   * Normalizamos para garantir que
   * a curva chega a 100% no mês
   * de maturação.
   */
  return clamp01(
    raw /
      atMaturity
  );
}

/* =========================================================
   MATURATION CURVE
   ========================================================= */

export function buildMaturationCurve({
  profile,
  maturationMonths,
  horizonMonths,
  customMaturation,
}: {
  profile:
    MaturationProfile;

  maturationMonths:
    number;

  horizonMonths:
    number;

  customMaturation?:
    number[];
}) {
  const maturity =
    Math.max(
      1,
      Math.round(
        maturationMonths
      )
    );

  const horizon =
    Math.max(
      1,
      Math.round(
        horizonMonths
      )
    );

  return Array.from(
    {
      length:
        horizon,
    },
    (
      _,
      index
    ) => {
      const month =
        index + 1;

      /* ===================================================
         CUSTOM
         =================================================== */

      if (
        profile ===
        "CUSTOM"
      ) {
        const custom =
          customMaturation?.[
            index
          ];

        if (
          typeof custom ===
          "number"
        ) {
          return clamp01(
            custom
          );
        }
      }

      /* ===================================================
         FULL MATURITY
         =================================================== */

      if (
        month >=
        maturity
      ) {
        return 1;
      }

      /* ===================================================
         PROFILE
         =================================================== */

      const midpointRatio =
        profile === "FAST"
          ? 0.35
          : profile ===
            "SLOW"
          ? 0.65
          : 0.5;

      return logistic(
        month,
        maturity,
        midpointRatio
      );
    }
  );
}