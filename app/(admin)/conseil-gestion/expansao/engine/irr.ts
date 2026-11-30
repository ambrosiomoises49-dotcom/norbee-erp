function npvAtRate(
  rate: number,
  cashFlows: number[]
) {
  return cashFlows.reduce(
    (
      total,
      cashFlow,
      index
    ) =>
      total +
      cashFlow /
        Math.pow(
          1 + rate,
          index
        ),
    0
  );
}

export function calculateMonthlyIrr(
  cashFlows: number[]
) {
  if (
    cashFlows.length < 2
  ) {
    return null;
  }

  const hasPositive =
    cashFlows.some(
      (value) =>
        value > 0
    );

  const hasNegative =
    cashFlows.some(
      (value) =>
        value < 0
    );

  if (
    !hasPositive ||
    !hasNegative
  ) {
    return null;
  }

  let low =
    -0.9999;

  let high =
    10;

  let lowValue =
    npvAtRate(
      low,
      cashFlows
    );

  const highValue =
    npvAtRate(
      high,
      cashFlows
    );

  if (
    lowValue *
      highValue >
    0
  ) {
    return null;
  }

  for (
    let iteration = 0;
    iteration < 300;
    iteration += 1
  ) {
    const mid =
      (
        low +
        high
      ) / 2;

    const midValue =
      npvAtRate(
        mid,
        cashFlows
      );

    if (
      Math.abs(
        midValue
      ) < 1e-8
    ) {
      return mid;
    }

    if (
      lowValue *
        midValue <=
      0
    ) {
      high =
        mid;
    } else {
      low =
        mid;

      lowValue =
        midValue;
    }
  }

  return (
    low +
    high
  ) / 2;
}

export function monthlyToAnnualRate(
  monthlyRate: number
) {
  return (
    Math.pow(
      1 +
        monthlyRate,
      12
    ) -
    1
  );
}