"use client";

import {
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { useRouter } from "next/navigation";

import { Download, X } from "lucide-react";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import {
  simulateExpansion,
} from "./engine";

/* =========================================================
   HELPERS
   ========================================================= */

function formatMoney(
  value: number | null | undefined
) {
  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(value)
  ) {
    return "—";
  }

  return `${Math.round(value).toLocaleString("pt-PT")} Kz`;
}

function formatPercent(
  value: number | null | undefined
) {
  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(value)
  ) {
    return "—";
  }

  return `${value.toLocaleString("pt-PT", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} %`;
}

function formatMonth(
  value: number | null | undefined
) {
  if (
    value === null ||
    value === undefined
  ) {
    return "—";
  }

  return `${value} meses`;
}

function formatEventMonth(
  value: number | null | undefined
) {
  if (
    value === null ||
    value === undefined
  ) {
    return "—";
  }

  return `Mês ${value}`;
}

function formatAxisMoney(
  value: number
) {
  const absolute =
    Math.abs(value);

  if (
    absolute >=
    1_000_000
  ) {
    return `${(
      value /
      1_000_000
    ).toLocaleString(
      "pt-PT",
      {
        maximumFractionDigits:
          1,
      }
    )} M`;
  }

  if (
    absolute >=
    1_000
  ) {
    return `${(
      value /
      1_000
    ).toLocaleString(
      "pt-PT",
      {
        maximumFractionDigits:
          0,
      }
    )} mil`;
  }

  return value.toLocaleString(
    "pt-PT"
  );
}

function formatTooltipMoney(
  value: unknown
) {
  const numeric =
    typeof value ===
    "number"
      ? value
      : Number(value);

  if (
    !Number.isFinite(
      numeric
    )
  ) {
    return "—";
  }

  return formatMoney(
    numeric
  );
}

/* =========================================================
   SHARED STYLES
   ========================================================= */

const labelClass = `
  mb-1
  block
  text-[13px]
  font-semibold
  text-[#3F586A]
`;

const fieldBoxClass = `
  flex
  h-12
  w-full
  min-w-0
  items-center
  rounded-lg
  border
  border-[#9FB3C2]
  bg-white
  px-4
  transition
  focus-within:border-[#315D7A]
  focus-within:ring-2
  focus-within:ring-[#D3E2EB]
`;

const fieldInputClass = `
  min-w-0
  flex-1
  border-0
  bg-transparent
  p-0
  text-[17px]
  font-bold
  text-[#17364D]
  outline-none
`;

const unitClass = `
  ml-2
  shrink-0
  whitespace-nowrap
  text-[15px]
  font-bold
  text-[#17364D]
`;

/* =========================================================
   GRID
   ========================================================= */

function TwoColumnGrid({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div
      className="grid"
      style={{
        gridTemplateColumns:
          "minmax(0, 1fr) minmax(0, 1fr)",
        columnGap: "10px",
        rowGap: "16px",
      }}
    >
      {children}
    </div>
  );
}

/* =========================================================
   LABEL
   ========================================================= */

function FieldLabel({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <span
      className={
        labelClass
      }
    >
      {children}
    </span>
  );
}

/* =========================================================
   MONEY INPUT
   ========================================================= */

function MoneyInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (
    value: number
  ) => void;
}) {
  return (
    <label className="block min-w-0">
      <FieldLabel>
        {label}
      </FieldLabel>

      <div
        className={
          fieldBoxClass
        }
      >
        <input
          type="number"
          min={0}
          step={10000}
          value={value}
          onChange={(
            event
          ) => {
            const nextValue =
              Number(
                event
                  .target
                  .value
              );

            onChange(
              Number.isFinite(
                nextValue
              )
                ? nextValue
                : 0
            );
          }}
          className={
            fieldInputClass
          }
        />

        <span
          className={
            unitClass
          }
        >
          Kz
        </span>
      </div>
    </label>
  );
}

/* =========================================================
   PERCENT INPUT
   ========================================================= */

function PercentInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (
    value: number
  ) => void;
}) {
  return (
    <label className="block min-w-0">
      <FieldLabel>
        {label}
      </FieldLabel>

      <div
        className={
          fieldBoxClass
        }
      >
        <input
          type="number"
          min={0}
          step={0.1}
          value={value}
          onChange={(
            event
          ) => {
            const nextValue =
              Number(
                event
                  .target
                  .value
              );

            onChange(
              Number.isFinite(
                nextValue
              )
                ? nextValue
                : 0
            );
          }}
          className={
            fieldInputClass
          }
        />

        <span
          className={
            unitClass
          }
        >
          %
        </span>
      </div>
    </label>
  );
}

/* =========================================================
   MONTH INPUT
   ========================================================= */

function MonthInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (
    value: number
  ) => void;
}) {
  return (
    <label className="block min-w-0">
      <FieldLabel>
        {label}
      </FieldLabel>

      <div
        className={
          fieldBoxClass
        }
      >
        <input
          type="number"
          min={0}
          step={1}
          value={value}
          onChange={(
            event
          ) => {
            const nextValue =
              Number(
                event
                  .target
                  .value
              );

            onChange(
              Number.isFinite(
                nextValue
              )
                ? nextValue
                : 0
            );
          }}
          className={
            fieldInputClass
          }
        />

        <span
          className={
            unitClass
          }
        >
          meses
        </span>
      </div>
    </label>
  );
}

/* =========================================================
   SELECT
   ========================================================= */

function SelectField({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (
    value: string
  ) => void;
  children: ReactNode;
}) {
  return (
    <label className="block min-w-0">
      <FieldLabel>
        {label}
      </FieldLabel>

      <select
        value={value}
        onChange={(
          event
        ) =>
          onChange(
            event.target
              .value
          )
        }
        className="
          h-12
          w-full
          min-w-0
          cursor-pointer
          rounded-lg
          border
          border-[#9FB3C2]
          bg-white
          px-4
          text-[15px]
          font-bold
          text-[#17364D]
          outline-none
          transition
          focus:border-[#315D7A]
          focus:ring-2
          focus:ring-[#D3E2EB]
        "
      >
        {children}
      </select>
    </label>
  );
}

/* =========================================================
   RESULTS TABLE
   ========================================================= */

function ResultsTable({
  projectPaybackMonth,
  equityPaybackMonth,
  projectNpv,
  equityNpv,
  projectIrr,
  equityIrr,
}: {
  projectPaybackMonth:
    | number
    | null
    | undefined;

  equityPaybackMonth:
    | number
    | null
    | undefined;

  projectNpv:
    | number
    | null
    | undefined;

  equityNpv:
    | number
    | null
    | undefined;

  projectIrr:
    | number
    | null
    | undefined;

  equityIrr:
    | number
    | null
    | undefined;
}) {
  return (
    <div
      className="
        overflow-hidden
        rounded-xl
        border
        border-[#D6E0E8]
        bg-white
      "
    >
      <table
        className="
          w-full
          table-fixed
          border-collapse
          text-center
        "
      >
        <thead
          className="
            bg-[#123A5C]
            text-[11px]
            uppercase
            tracking-wide
            text-white
          "
        >
          <tr>
            <th
              className="
                w-[32%]
                border-r
                border-[#365B78]
                px-4
                py-3
                text-left
              "
            >
              Indicador
            </th>

            <th
              className="
                w-[34%]
                border-r
                border-[#365B78]
                px-4
                py-3
              "
            >
              Projeto
            </th>

            <th
              className="
                w-[34%]
                px-4
                py-3
              "
            >
              Investidor
            </th>
          </tr>
        </thead>

        <tbody>
          <tr className="text-[13px] hover:bg-[#F8FAFC]">
            <td
              className="
                border-b
                border-r
                border-[#DCE4EB]
                px-4
                py-4
                text-left
                font-semibold
                text-[#17364D]
              "
            >
              Payback
            </td>

            <td
              className="
                border-b
                border-r
                border-[#DCE4EB]
                px-4
                py-4
                font-bold
                tabular-nums
                text-[#17364D]
              "
            >
              {formatMonth(
                projectPaybackMonth
              )}
            </td>

            <td
              className="
                border-b
                border-[#DCE4EB]
                px-4
                py-4
                font-bold
                tabular-nums
                text-[#17364D]
              "
            >
              {formatMonth(
                equityPaybackMonth
              )}
            </td>
          </tr>

          <tr className="text-[13px] hover:bg-[#F8FAFC]">
            <td
              className="
                border-b
                border-r
                border-[#DCE4EB]
                px-4
                py-4
                text-left
                font-semibold
                text-[#17364D]
              "
            >
              VAN
            </td>

            <td
              className="
                border-b
                border-r
                border-[#DCE4EB]
                px-4
                py-4
                font-bold
                tabular-nums
                text-[#17364D]
              "
            >
              {formatMoney(
                projectNpv
              )}
            </td>

            <td
              className="
                border-b
                border-[#DCE4EB]
                px-4
                py-4
                font-bold
                tabular-nums
                text-[#17364D]
              "
            >
              {formatMoney(
                equityNpv
              )}
            </td>
          </tr>

          <tr className="text-[13px] hover:bg-[#F8FAFC]">
            <td
              className="
                border-r
                border-[#DCE4EB]
                px-4
                py-4
                text-left
                font-semibold
                text-[#17364D]
              "
            >
              TIR
            </td>

            <td
              className="
                border-r
                border-[#DCE4EB]
                px-4
                py-4
                font-bold
                tabular-nums
                text-[#17364D]
              "
            >
              {projectIrr ===
                null ||
              projectIrr ===
                undefined
                ? "—"
                : formatPercent(
                    projectIrr *
                      100
                  )}
            </td>

            <td
              className="
                px-4
                py-4
                font-bold
                tabular-nums
                text-[#17364D]
              "
            >
              {equityIrr ===
                null ||
              equityIrr ===
                undefined
                ? "—"
                : formatPercent(
                    equityIrr *
                      100
                  )}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/* =========================================================
   OPERATIONS & LIQUIDITY TABLE
   ========================================================= */

function OperationsLiquidityTable({
  breakEvenMonthlySales,
  firstOperatingProfitMonth,
  firstPositiveCashFlowMonth,
  firstAdditionalInjectionMonth,
  additionalEquityInjections,
  totalInterestPaid,
}: {
  breakEvenMonthlySales:
    | number
    | null
    | undefined;

  firstOperatingProfitMonth:
    | number
    | null
    | undefined;

  firstPositiveCashFlowMonth:
    | number
    | null
    | undefined;

  firstAdditionalInjectionMonth:
    | number
    | null
    | undefined;

  additionalEquityInjections:
    | number
    | null
    | undefined;

  totalInterestPaid:
    | number
    | null
    | undefined;
}) {
  const rows = [
    {
      label:
        "Break-even mensal",
      value:
        formatMoney(
          breakEvenMonthlySales
        ),
    },

    {
      label:
        "Primeiro lucro operacional",
      value:
        formatEventMonth(
          firstOperatingProfitMonth
        ),
    },

    {
      label:
        "Primeiro fluxo positivo após dívida",
      value:
        formatEventMonth(
          firstPositiveCashFlowMonth
        ),
    },

    {
      label:
        "Primeira injeção adicional",
      value:
        formatEventMonth(
          firstAdditionalInjectionMonth
        ),
    },

    {
      label:
        "Injeções adicionais",
      value:
        formatMoney(
          additionalEquityInjections
        ),
    },

    {
      label:
        "Juros totais pagos",
      value:
        formatMoney(
          totalInterestPaid
        ),
    },
  ];

  return (
    <div
      className="
        overflow-hidden
        rounded-xl
        border
        border-[#D6E0E8]
        bg-white
      "
    >
      <table
        className="
          w-full
          table-fixed
          border-collapse
        "
      >
        <thead
          className="
            bg-[#123A5C]
            text-[11px]
            uppercase
            tracking-wide
            text-white
          "
        >
          <tr>
            <th
              className="
                w-[50%]
                border-r
                border-[#365B78]
                px-4
                py-3
                text-left
              "
            >
              Indicador
            </th>

            <th
              className="
                w-[50%]
                px-4
                py-3
                text-center
              "
            >
              Resultado
            </th>
          </tr>
        </thead>

        <tbody>
          {rows.map(
            (
              row,
              index
            ) => {
              const isLast =
                index ===
                rows.length -
                  1;

              return (
                <tr
                  key={
                    row.label
                  }
                  className="
                    text-[13px]
                    transition-colors
                    hover:bg-[#F8FAFC]
                  "
                >
                  <td
                    className={`
                      border-r
                      border-[#DCE4EB]
                      px-4
                      py-4
                      font-semibold
                      text-[#17364D]

                      ${
                        !isLast
                          ? "border-b"
                          : ""
                      }
                    `}
                  >
                    {
                      row.label
                    }
                  </td>

                  <td
                    className={`
                      px-4
                      py-4
                      text-center
                      font-bold
                      tabular-nums
                      text-[#17364D]

                      ${
                        !isLast
                          ? "border-b border-[#DCE4EB]"
                          : ""
                      }
                    `}
                  >
                    {
                      row.value
                    }
                  </td>
                </tr>
              );
            }
          )}
        </tbody>
      </table>
    </div>
  );
}

/* =========================================================
   PROJECT EVOLUTION CHART
   ========================================================= */

function ProjectEvolutionChart({
  data,
}: {
  data: Array<{
    month: number;
    sales: number;
    operatingProfit: number;
    equityCashFlow: number;
  }>;
}) {
  return (
    <div
      className="
        overflow-hidden
        rounded-xl
        border
        border-[#D6E0E8]
        bg-white
      "
    >
      {/* DESCRIPTION */}

      <div
        className="
          border-b
          border-[#E5EBEF]
          px-5
          py-4
        "
      >
        <p
          className="
            text-[12px]
            text-[#6A7F90]
          "
        >
          Evolução mensal das vendas, lucro operacional e fluxo de caixa do investidor.
        </p>
      </div>

      {/* GRAPH
          IMPORTANT:
          fixed inline height because arbitrary Tailwind
          height was not being applied reliably.
      */}

      <div
        className="
          w-full
          px-3
          pb-4
          pt-3
        "
        style={{
          height: "350px",
          minHeight: "350px",
        }}
      >
        <ResponsiveContainer
          width="100%"
          height="100%"
        >
          <LineChart
            data={data}
            margin={{
              top: 10,
              right: 20,
              left: 10,
              bottom: 5,
            }}
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="#E4EBF0"
              vertical={false}
            />

            <XAxis
              dataKey="month"
              tickFormatter={(
                value
              ) =>
                `M${value}`
              }
              tick={{
                fontSize: 11,
                fill: "#718699",
              }}
              axisLine={{
                stroke:
                  "#C8D5DF",
              }}
              tickLine={false}
              minTickGap={28}
            />

            <YAxis
              tickFormatter={
                formatAxisMoney
              }
              tick={{
                fontSize: 11,
                fill: "#718699",
              }}
              axisLine={false}
              tickLine={false}
              width={65}
            />

            <Tooltip
              formatter={(
                value
              ) =>
                formatTooltipMoney(
                  value
                )
              }
              labelFormatter={(
                label
              ) =>
                `Mês ${label}`
              }
              contentStyle={{
                borderRadius:
                  "10px",
                border:
                  "1px solid #D6E0E8",
                fontSize:
                  "12px",
              }}
            />

            <Legend
              verticalAlign="top"
              height={34}
              wrapperStyle={{
                fontSize:
                  "12px",
              }}
            />

            <ReferenceLine
              y={0}
              stroke="#9AAAB7"
              strokeDasharray="4 4"
            />

            <Line
              type="monotone"
              dataKey="sales"
              name="Vendas"
              stroke="#123A5C"
              strokeWidth={2.4}
              dot={false}
              activeDot={{
                r: 4,
              }}
            />

            <Line
              type="monotone"
              dataKey="operatingProfit"
              name="Lucro operacional"
              stroke="#087F68"
              strokeWidth={2.4}
              dot={false}
              activeDot={{
                r: 4,
              }}
            />

            <Line
              type="monotone"
              dataKey="equityCashFlow"
              name="Fluxo do investidor"
              stroke="#D18A16"
              strokeWidth={2.2}
              dot={false}
              activeDot={{
                r: 4,
              }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/* =========================================================
   PAGE
   ========================================================= */

export default function ExpansionPage() {
  const router =
    useRouter();

  const reportRef =
    useRef<HTMLElement | null>(
      null
    );

  const [
    isDownloading,
    setIsDownloading,
  ] = useState(false);

  const [
    scenarioName,
    setScenarioName,
  ] = useState(
    "Nova unidade"
  );

  /* =======================================================
     INVESTMENT
     ======================================================= */

  const [
    initialInvestment,
    setInitialInvestment,
  ] = useState(
    5_000_000
  );

  const [
    workingCapital,
    setWorkingCapital,
  ] = useState(
    1_000_000
  );

  /* =======================================================
     FINANCING
     ======================================================= */

  const [
    ownCapital,
    setOwnCapital,
  ] = useState(
    3_000_000
  );

  const [
    debtAmount,
    setDebtAmount,
  ] = useState(
    3_000_000
  );

  const [
    annualInterestRate,
    setAnnualInterestRate,
  ] = useState(
    18
  );

  const [
    termMonths,
    setTermMonths,
  ] = useState(
    24
  );

  const [
    graceMonths,
    setGraceMonths,
  ] = useState(
    0
  );

  const [
    debtSystem,
    setDebtSystem,
  ] = useState(
    "ANNUITY"
  );

  /* =======================================================
     OPERATIONS
     ======================================================= */

  const [
    monthlySales,
    setMonthlySales,
  ] = useState(
    2_500_000
  );

  const [
    grossMarginRate,
    setGrossMarginRate,
  ] = useState(
    25
  );

  const [
    fixedMonthlyCosts,
    setFixedMonthlyCosts,
  ] = useState(
    250_000
  );

  const [
    variableCostRate,
    setVariableCostRate,
  ] = useState(
    5
  );

  const [
    maturationProfile,
    setMaturationProfile,
  ] = useState(
    "NORMAL"
  );

  const [
    maturationMonths,
    setMaturationMonths,
  ] = useState(
    6
  );

  /* =======================================================
     EVALUATION
     ======================================================= */

  const [
    projectDiscountRate,
    setProjectDiscountRate,
  ] = useState(
    18
  );

  const [
    equityDiscountRate,
    setEquityDiscountRate,
  ] = useState(
    25
  );

  const [
    horizonMonths,
    setHorizonMonths,
  ] = useState(
    60
  );

  /* =======================================================
     COMPUTED
     ======================================================= */

  const totalInvestment =
    useMemo(() => {
      return (
        initialInvestment +
        workingCapital
      );
    }, [
      initialInvestment,
      workingCapital,
    ]);

  const totalFunding =
    useMemo(() => {
      return (
        ownCapital +
        debtAmount
      );
    }, [
      ownCapital,
      debtAmount,
    ]);

  const fundingDifference =
    totalFunding -
    totalInvestment;

  /* =======================================================
     SIMULATION RESULT
     ======================================================= */

  const [
    simulationResult,
    setSimulationResult,
  ] = useState(() =>
    simulateExpansion({
      investment: {
        initialInvestment:
          5_000_000,

        workingCapital:
          1_000_000,
      },

      operations: {
        matureMonthlySales:
          2_500_000,

        grossMarginRate:
          0.25,

        fixedMonthlyCosts:
          250_000,

        variableCostRate:
          0.05,

        maturationProfile:
          "NORMAL",

        maturationMonths:
          6,
      },

      financing: {
        ownCapital:
          3_000_000,

        debtAmount:
          3_000_000,

        annualInterestRate:
          0.18,

        termMonths:
          24,

        graceMonths:
          0,

        debtSystem:
          "ANNUITY",
      },

      projectDiscountRateAnnual:
        0.18,

      equityDiscountRateAnnual:
        0.25,

      horizonMonths:
        60,
    })
  );

  /* =======================================================
     CHART DATA
     ======================================================= */

  const chartData =
    useMemo(
      () =>
        simulationResult
          .projection
          .map(
            (
              row
            ) => ({
              month:
                row.month,

              sales:
                row.sales,

              operatingProfit:
                row.operatingProfit,

              equityCashFlow:
                row.equityInvestorCashFlow,
            })
          ),
      [
        simulationResult,
      ]
    );

  /* =======================================================
     SIMULATE
     ======================================================= */

  function handleSimulate() {
    const nextResult =
      simulateExpansion({
        investment: {
          initialInvestment,
          workingCapital,
        },

        operations: {
          matureMonthlySales:
            monthlySales,

          grossMarginRate:
            grossMarginRate /
            100,

          fixedMonthlyCosts,

          variableCostRate:
            variableCostRate /
            100,

          maturationProfile:
            maturationProfile as
              | "FAST"
              | "NORMAL"
              | "SLOW",

          maturationMonths,
        },

        financing: {
          ownCapital,
          debtAmount,

          annualInterestRate:
            annualInterestRate /
            100,

          termMonths,
          graceMonths,

          debtSystem:
            debtSystem as
              | "ANNUITY"
              | "CONSTANT_PRINCIPAL",
        },

        projectDiscountRateAnnual:
          projectDiscountRate /
          100,

        equityDiscountRateAnnual:
          equityDiscountRate /
          100,

        horizonMonths,
      });

    setSimulationResult(
      nextResult
    );
  }

  /* =======================================================
     DOWNLOAD CURRENT SCREEN
     ======================================================= */

  async function handleDownload() {
    const node =
      reportRef.current;

    if (
      !node ||
      isDownloading
    ) {
      return;
    }

    setIsDownloading(
      true
    );

    try {
      /*
       * Imported only when the user
       * clicks Download, so these
       * libraries do not increase the
       * initial page bundle.
       */
      const [
        htmlToImage,
        jspdfModule,
      ] =
        await Promise.all([
          import(
            "html-to-image"
          ),
          import(
            "jspdf"
          ),
        ]);

      /*
       * Wait until the browser has
       * finished loading the fonts.
       * This keeps the exported
       * typography as close as
       * possible to the screen.
       */
      if (
        document.fonts
          ?.ready
      ) {
        await document
          .fonts
          .ready;
      }

      await new Promise<void>(
        (resolve) => {
          window
            .requestAnimationFrame(
              () =>
                resolve()
            );
        }
      );

      const width =
        node.scrollWidth;

      const height =
        node.scrollHeight;

      /*
       * html-to-image captures the
       * actual rendered DOM. The PDF
       * page then uses the same aspect
       * ratio instead of forcing the
       * layout into A4.
       */
      const dataUrl =
        await htmlToImage
          .toPng(
            node,
            {
              cacheBust:
                true,

              pixelRatio:
                2,

              width,

              height,

              backgroundColor:
                "#F4F7FA",

              filter:
                (
                  element
                ) => {
                  if (
                    element instanceof
                      HTMLElement &&
                    element
                      .dataset
                      .exportIgnore ===
                      "true"
                  ) {
                    return false;
                  }

                  return true;
                },
            }
          );

      const {
        jsPDF,
      } =
        jspdfModule;

      const pdf =
        new jsPDF({
          orientation:
            width >= height
              ? "landscape"
              : "portrait",

          unit: "px",

          format: [
            width,
            height,
          ],

          hotfixes: [
            "px_scaling",
          ],
        });

      pdf.addImage(
        dataUrl,
        "PNG",
        0,
        0,
        width,
        height,
        undefined,
        "FAST"
      );

      const safeName =
        scenarioName
          .trim()
          .replace(
            /[\\/:*?"<>|]+/g,
            "-"
          )
          .replace(
            /\s+/g,
            "-"
          )
          .toLowerCase() ||
        "simulacao";

      pdf.save(
        `${safeName}-expansao.pdf`
      );
    } catch (
      error
    ) {
      console.error(
        "Erro ao gerar PDF:",
        error
      );

      window.alert(
        "Não foi possível gerar o PDF."
      );
    } finally {
      setIsDownloading(
        false
      );
    }
  }

  /* =======================================================
     VIABILITY
     ======================================================= */

  const projectNpv =
    simulationResult
      .project
      .npv;

  const equityNpv =
    simulationResult
      .equity
      .npv;

  const viabilityAvailable =
    projectNpv !==
      null &&
    projectNpv !==
      undefined &&
    equityNpv !==
      null &&
    equityNpv !==
      undefined;

  const isViable =
    viabilityAvailable &&
    projectNpv >= 0 &&
    equityNpv >= 0;

  /* =======================================================
     VIEW
     ======================================================= */

  return (
    <main
      ref={reportRef}
      className="
        mx-auto
        w-full
        max-w-[1700px]
        px-4
        pb-6
        pt-3
        lg:px-6
      "
    >
      {/* PAGE HEADER */}

      <header
        className="
          flex
          items-start
          justify-between
          gap-4
          pb-3
        "
      >
        <div>
          <h1
            className="
              text-[36px]
              font-bold
              leading-tight
              tracking-[-0.02em]
              text-[#15364D]
            "
          >
            Expansão e investimentos
          </h1>

          <p
            className="
              mt-1
              text-[15px]
              font-medium
              leading-6
              text-[#5F7788]
            "
          >
            Simule e avalie a viabilidade financeira de uma expansão.
          </p>
        </div>

        <div
          className="
            mt-1
            flex
            items-center
            gap-2
          "
          data-export-ignore="true"
        >
          <button
            type="button"
            onClick={
              handleDownload
            }
            disabled={
              isDownloading
            }
            aria-label="Baixar PDF"
            title="Baixar PDF"
            className="
              flex
              h-10
              cursor-pointer
              items-center
              justify-center
              gap-2
              rounded-lg
              bg-[#123A5C]
              px-4
              text-[13px]
              font-bold
              text-white
              transition
              hover:bg-[#0D304D]
              disabled:cursor-not-allowed
              disabled:opacity-60
            "
          >
            <Download
              size={17}
              strokeWidth={2.2}
            />

            {isDownloading
              ? "A gerar..."
              : "Baixar"}
          </button>

          <button
            type="button"
            onClick={() =>
              router.back()
            }
            aria-label="Fechar"
            title="Fechar"
            className="
              flex
              h-10
              w-10
              shrink-0
              cursor-pointer
              items-center
              justify-center
              rounded-lg
              text-red-600
              transition
              hover:bg-red-50
              hover:text-red-700
            "
          >
            <X
              size={24}
              strokeWidth={
                2.4
              }
            />
          </button>
        </div>
      </header>

      {/* WORKSPACE */}

      <section
        className="
          mt-2
          min-h-[720px]
          overflow-hidden
          rounded-2xl
          border
          border-[#DCE4EB]
          bg-white
        "
      >
        <div
          className="
            grid
            min-h-[720px]
            w-full
          "
          style={{
            gridTemplateColumns:
              "30% 70%",
          }}
        >
          {/* LEFT COLUMN */}

          <aside
            className="
              min-w-0
              border-r
              border-[#DCE4EB]
              bg-white
            "
          >
            <div
              className="
                border-b
                border-[#E5EBEF]
                px-6
                py-5
              "
            >
              <h2
                className="
                  text-[19px]
                  font-bold
                  text-[#17364D]
                "
              >
                Definir cenário
              </h2>

              <p
                className="
                  mt-1
                  text-[13px]
                  leading-5
                  text-[#6A7F90]
                "
              >
                Configure os parâmetros da simulação.
              </p>
            </div>

            <div
              className="
                px-6
                py-5
              "
            >
              {/* NAME */}

              <label className="block">
                <FieldLabel>
                  Nome do cenário
                </FieldLabel>

                <input
                  type="text"
                  value={
                    scenarioName
                  }
                  onChange={(
                    event
                  ) =>
                    setScenarioName(
                      event
                        .target
                        .value
                    )
                  }
                  className="
                    h-12
                    w-full
                    rounded-lg
                    border
                    border-[#9FB3C2]
                    bg-white
                    px-4
                    text-[17px]
                    font-semibold
                    text-[#17364D]
                    outline-none
                    transition
                    focus:border-[#315D7A]
                    focus:ring-2
                    focus:ring-[#D3E2EB]
                  "
                />
              </label>

              {/* INVESTMENT */}

              <section
                className="
                  mt-5
                  border-t
                  border-[#DCE4EB]
                  pt-4
                "
              >
                <TwoColumnGrid>
                  <MoneyInput
                    label="Investimento inicial"
                    value={
                      initialInvestment
                    }
                    onChange={
                      setInitialInvestment
                    }
                  />

                  <MoneyInput
                    label="Capital operacional"
                    value={
                      workingCapital
                    }
                    onChange={
                      setWorkingCapital
                    }
                  />
                </TwoColumnGrid>

                <div
                  className="
                    mt-5
                    flex
                    items-center
                    justify-between
                    rounded-lg
                    bg-[#F0F5F8]
                    px-4
                    py-3.5
                  "
                >
                  <span
                    className="
                      text-[13px]
                      font-semibold
                      text-[#536A7C]
                    "
                  >
                    Investimento total
                  </span>

                  <strong
                    className="
                      text-[18px]
                      font-bold
                      text-[#17364D]
                    "
                  >
                    {formatMoney(
                      totalInvestment
                    )}
                  </strong>
                </div>
              </section>

              {/* FINANCING */}

              <section
                className="
                  mt-5
                  border-t
                  border-[#DCE4EB]
                  pt-4
                "
              >
                <h3
                  className="
                    mb-3
                    text-[17px]
                    font-bold
                    text-[#17364D]
                  "
                >
                  Financiamento
                </h3>

                <TwoColumnGrid>
                  <MoneyInput
                    label="Capital próprio"
                    value={
                      ownCapital
                    }
                    onChange={
                      setOwnCapital
                    }
                  />

                  <MoneyInput
                    label="Dívida"
                    value={
                      debtAmount
                    }
                    onChange={
                      setDebtAmount
                    }
                  />

                  <PercentInput
                    label="Juro anual"
                    value={
                      annualInterestRate
                    }
                    onChange={
                      setAnnualInterestRate
                    }
                  />

                  <MonthInput
                    label="Prazo"
                    value={
                      termMonths
                    }
                    onChange={
                      setTermMonths
                    }
                  />

                  <MonthInput
                    label="Carência"
                    value={
                      graceMonths
                    }
                    onChange={
                      setGraceMonths
                    }
                  />

                  <SelectField
                    label="Sistema"
                    value={
                      debtSystem
                    }
                    onChange={
                      setDebtSystem
                    }
                  >
                    <option value="ANNUITY">
                      Prestação constante
                    </option>

                    <option value="CONSTANT_PRINCIPAL">
                      Capital constante
                    </option>
                  </SelectField>
                </TwoColumnGrid>

                <div
                  className="
                    mt-5
                    flex
                    items-center
                    justify-between
                    rounded-lg
                    bg-[#F0F5F8]
                    px-4
                    py-3.5
                  "
                >
                  <span
                    className="
                      text-[13px]
                      font-semibold
                      text-[#536A7C]
                    "
                  >
                    Diferença de financiamento
                  </span>

                  <strong
                    className={`
                      text-[17px]
                      font-bold

                      ${
                        Math.abs(
                          fundingDifference
                        ) < 1
                          ? "text-emerald-700"
                          : fundingDifference <
                            0
                          ? "text-red-600"
                          : "text-blue-700"
                      }
                    `}
                  >
                    {formatMoney(
                      fundingDifference
                    )}
                  </strong>
                </div>
              </section>

              {/* OPERATIONS */}

              <section
                className="
                  mt-5
                  border-t
                  border-[#DCE4EB]
                  pt-4
                "
              >
                <h3
                  className="
                    mb-3
                    text-[17px]
                    font-bold
                    text-[#17364D]
                  "
                >
                  Operação
                </h3>

                <TwoColumnGrid>
                  <MoneyInput
                    label="Vendas mensais"
                    value={
                      monthlySales
                    }
                    onChange={
                      setMonthlySales
                    }
                  />

                  <PercentInput
                    label="Margem bruta"
                    value={
                      grossMarginRate
                    }
                    onChange={
                      setGrossMarginRate
                    }
                  />

                  <MoneyInput
                    label="Custos fixos"
                    value={
                      fixedMonthlyCosts
                    }
                    onChange={
                      setFixedMonthlyCosts
                    }
                  />

                  <PercentInput
                    label="Custos variáveis"
                    value={
                      variableCostRate
                    }
                    onChange={
                      setVariableCostRate
                    }
                  />

                  <SelectField
                    label="Maturação"
                    value={
                      maturationProfile
                    }
                    onChange={
                      setMaturationProfile
                    }
                  >
                    <option value="FAST">
                      Rápida
                    </option>

                    <option value="NORMAL">
                      Normal
                    </option>

                    <option value="SLOW">
                      Lenta
                    </option>
                  </SelectField>

                  <MonthInput
                    label="Tempo de maturação"
                    value={
                      maturationMonths
                    }
                    onChange={
                      setMaturationMonths
                    }
                  />
                </TwoColumnGrid>
              </section>

              {/* EVALUATION */}

              <section
                className="
                  mt-5
                  border-t
                  border-[#DCE4EB]
                  pt-4
                "
              >
                <h3
                  className="
                    mb-3
                    text-[17px]
                    font-bold
                    text-[#17364D]
                  "
                >
                  Avaliação
                </h3>

                <TwoColumnGrid>
                  <PercentInput
                    label="Rentabilidade mínima do projeto"
                    value={
                      projectDiscountRate
                    }
                    onChange={
                      setProjectDiscountRate
                    }
                  />

                  <PercentInput
                    label="Retorno do investidor"
                    value={
                      equityDiscountRate
                    }
                    onChange={
                      setEquityDiscountRate
                    }
                  />

                  <MonthInput
                    label="Horizonte"
                    value={
                      horizonMonths
                    }
                    onChange={
                      setHorizonMonths
                    }
                  />

                  {/* SIMULAR */}

                  <div
                    className="
                      flex
                      min-w-0
                      flex-col
                      justify-end
                    "
                  >
                    <button
                      type="button"
                      onClick={
                        handleSimulate
                      }
                      className="
                        flex
                        h-12
                        w-full
                        cursor-pointer
                        items-center
                        justify-center
                        rounded-lg
                        bg-[#123A5C]
                        px-4
                        text-[15px]
                        font-bold
                        text-white
                        transition
                        hover:bg-[#0D304D]
                        active:scale-[0.99]
                      "
                    >
                      Simular
                    </button>
                  </div>
                </TwoColumnGrid>
              </section>
            </div>
          </aside>

          {/* RIGHT COLUMN */}

          <section
            className="
              min-w-0
              bg-white
            "
          >
            {/* RESULTS HEADER */}

            <div
              className="
                flex
                min-h-[91px]
                items-center
                justify-between
                border-b
                border-[#E5EBEF]
                px-7
                py-5
              "
            >
              <div>
                <h2
                  className="
                    text-[19px]
                    font-bold
                    text-[#17364D]
                  "
                >
                  Resultados da simulação
                </h2>

                <p
                  className="
                    mt-1
                    text-[13px]
                    font-medium
                    text-[#6A7F90]
                  "
                >
                  {scenarioName}
                </p>
              </div>

              <div
                className={`
                  rounded-md
                  px-3
                  py-1.5
                  text-[12px]
                  font-bold

                  ${
                    !viabilityAvailable
                      ? "bg-[#F1F4F6] text-[#6A7F90]"
                      : isViable
                      ? "bg-[#E3F4ED] text-[#087F68]"
                      : "bg-[#FCE8E6] text-[#B73D35]"
                  }
                `}
              >
                {!viabilityAvailable
                  ? "Indeterminado"
                  : isViable
                  ? "Viável"
                  : "Não viável"}
              </div>
            </div>

            {/* RESULTS */}

            <div
              className="
                px-7
                py-6
              "
            >
              {/* RETURN */}

              <section>
                <div
                  className="
                    mb-3
                    flex
                    items-center
                    justify-between
                  "
                >
                  <h3
                    className="
                      text-[16px]
                      font-bold
                      text-[#17364D]
                    "
                  >
                    Retorno e viabilidade
                  </h3>
                </div>

                <ResultsTable
                  projectPaybackMonth={
                    simulationResult
                      .project
                      .paybackMonth
                  }
                  equityPaybackMonth={
                    simulationResult
                      .equity
                      .paybackMonth
                  }
                  projectNpv={
                    simulationResult
                      .project
                      .npv
                  }
                  equityNpv={
                    simulationResult
                      .equity
                      .npv
                  }
                  projectIrr={
                    simulationResult
                      .project
                      .irrAnnual
                  }
                  equityIrr={
                    simulationResult
                      .equity
                      .irrAnnual
                  }
                />
              </section>

              {/* OPERATION */}

              <section
                className="
                  mt-10
                "
              >
                <div
                  className="
                    mb-3
                    flex
                    items-center
                    justify-between
                  "
                >
                  <h3
                    className="
                      text-[16px]
                      font-bold
                      text-[#17364D]
                    "
                  >
                    Operação e liquidez
                  </h3>
                </div>

                <OperationsLiquidityTable
                  breakEvenMonthlySales={
                    simulationResult
                      .breakEvenMonthlySales
                  }
                  firstOperatingProfitMonth={
                    simulationResult
                      .firstOperatingProfitMonth
                  }
                  firstPositiveCashFlowMonth={
                    simulationResult
                      .firstPositiveEquityCashFlowMonth
                  }
                  firstAdditionalInjectionMonth={
                    simulationResult
                      .financing
                      .firstAdditionalInjectionMonth
                  }
                  additionalEquityInjections={
                    simulationResult
                      .financing
                      .operatingEquityInjections
                  }
                  totalInterestPaid={
                    simulationResult
                      .financing
                      .totalInterestPaid
                  }
                />
              </section>

              {/* PROJECT EVOLUTION */}

              <section
                className="
                  mt-10
                "
              >
                <div
                  className="
                    mb-3
                    flex
                    items-center
                    justify-between
                  "
                >
                  <h3
                    className="
                      text-[16px]
                      font-bold
                      text-[#17364D]
                    "
                  >
                    Evolução do projeto
                  </h3>
                </div>

                <ProjectEvolutionChart
                  data={
                    chartData
                  }
                />
              </section>
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}