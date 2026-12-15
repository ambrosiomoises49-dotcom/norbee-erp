"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";

import Link from "next/link";

import {
  useSearchParams,
} from "next/navigation";

import {
  Edit3,
  Loader2,
  Save,
  Target,
  TrendingDown,
  TrendingUp,
  WalletCards,
  X,
} from "lucide-react";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

/*
 * ============================================================
 * TYPES
 * ============================================================
 */

type Metric =
  | "sales"
  | "costs"
  | "profit";

type GoalType =
  | "monthly"
  | "annual";

type MonthlyScope =
  | "all"
  | "specific";

type MonthlyGoal = {
  type: "monthly";
  year: number;
  scope: MonthlyScope;
  month: number;
  value: number;
};

type AnnualGoal = {
  type: "annual";
  year: number;
  value: number;
};

type BusinessGoal =
  | MonthlyGoal
  | AnnualGoal;

type Goals = {
  sales: BusinessGoal;
  costs: BusinessGoal;
  profit: BusinessGoal;
};

type ProfitRow = {
  month: number;
  monthName: string;
  label: string;

  totalSales: number;

  merchandiseCost: number;
  grossProfit: number;

  transport: number;
  salaries: number;
  otherCosts: number;

  netProfit: number;
  margin: number;
};

type ProfitApiResponse = {
  rows?: ProfitRow[];
  message?: string;
};

type CurrencyResponse = {
  currency?: string;
};

type ChartPoint = {
  month: string;
  monthNumber: number;
  value: number;
};

type SalesSpecificView =
  | "month"
  | "days";

type DailySalePoint = {
  day: number;
  value: number;
};

type SpecificMonthSalesResponse = {
  year: number;
  month: number;
  daysInMonth: number;
  salesCount: number;
  total: number;
  days: DailySalePoint[];
  message?: string;
};

type CostMonthPoint = {
  month: number;
  label: string;
  value: number;
  cantinaValue: number;
  generalValue: number;
  count: number;
};

type CostsApiResponse = {
  application?: {
    id: string;
    name: string;
    code: string;
  };
  cantina?: {
    id: string;
    name: string;
    code: string;
  } | null;
  isGeneral?: boolean;
  year: number;
  annualTotal: number;
  annualCantinaTotal: number;
  annualGeneralTotal: number;
  costCount?: number;
  months: CostMonthPoint[];
  message?: string;
};

type StoredGoal = {
  type: GoalType;
  year: number;
  scope: MonthlyScope | null;
  month: number | null;
  value: number;
};

type GoalsApiResponse = {
  cantina?: {
    id: string;
    name: string;
    code: string;
  };
  goals?: Record<Metric, StoredGoal | null>;
  message?: string;
};

type SaveGoalApiResponse = {
  success?: boolean;
  goal?: StoredGoal & {
    metric: Metric;
  };
  message?: string;
};

/*
 * ============================================================
 * CONSTANTS
 * ============================================================
 */

const MONTHS = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

const FULL_MONTHS = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

const CURRENT_YEAR =
  new Date().getFullYear();

const CURRENT_MONTH =
  new Date().getMonth() + 1;

const VIOLET =
  "#7C3AED";

const DEFAULT_GOALS: Goals = {
  sales: {
    type: "monthly",
    year: CURRENT_YEAR,
    scope: "all",
    month: CURRENT_MONTH,
    value: 0,
  },

  costs: {
    type: "monthly",
    year: CURRENT_YEAR,
    scope: "all",
    month: CURRENT_MONTH,
    value: 0,
  },

  profit: {
    type: "monthly",
    year: CURRENT_YEAR,
    scope: "all",
    month: CURRENT_MONTH,
    value: 0,
  },
};

const METRICS: Metric[] = [
  "sales",
  "costs",
  "profit",
];

function normalizeStoredGoal(
  goal: StoredGoal | null | undefined
): BusinessGoal | null {
  if (!goal) {
    return null;
  }

  const year =
    Number(goal.year);

  const value =
    Math.max(
      0,
      Number(
        goal.value || 0
      )
    );

  if (
    goal.type ===
    "annual"
  ) {
    return {
      type: "annual",
      year,
      value,
    };
  }

  const scope: MonthlyScope =
    goal.scope ===
    "specific"
      ? "specific"
      : "all";

  const parsedMonth =
    Number(
      goal.month
    );

  const month =
    Number.isInteger(
      parsedMonth
    ) &&
    parsedMonth >= 1 &&
    parsedMonth <= 12
      ? parsedMonth
      : CURRENT_MONTH;

  return {
    type: "monthly",
    year,
    scope,
    month,
    value,
  };
}

/*
 * ============================================================
 * MAIN
 * ============================================================
 */

function GoalsWorkspace() {
  const searchParams =
    useSearchParams();

  const cantinaId =
    searchParams.get(
      "cantinaId"
    ) || "";

  const today =
    new Date();

  const [
    selectedMetric,
    setSelectedMetric,
  ] =
    useState<Metric>(
      "sales"
    );

  const [
    rows,
    setRows,
  ] =
    useState<
      ProfitRow[]
    >([]);

  const [
    currency,
    setCurrency,
  ] =
    useState("AOA");

  const [
    goals,
    setGoals,
  ] =
    useState<Goals>(
      DEFAULT_GOALS
    );

  const [
    draftGoals,
    setDraftGoals,
  ] =
    useState<Goals>(
      DEFAULT_GOALS
    );

  const [
    editing,
    setEditing,
  ] =
    useState(false);

  const [
    loading,
    setLoading,
  ] =
    useState(true);

  const [
    goalsLoading,
    setGoalsLoading,
  ] =
    useState(true);

  const [
    error,
    setError,
  ] =
    useState("");

  const [
    salesSpecificView,
    setSalesSpecificView,
  ] =
    useState<SalesSpecificView>(
      "month"
    );

  const [
    specificMonthSales,
    setSpecificMonthSales,
  ] =
    useState<SpecificMonthSalesResponse | null>(
      null
    );

  const [
    specificMonthLoading,
    setSpecificMonthLoading,
  ] =
    useState(false);

  const [
    costsSummary,
    setCostsSummary,
  ] =
    useState<CostsApiResponse | null>(
      null
    );

  /*
   * ==========================================================
   * ACTIVE GOAL
   * ==========================================================
   */

  const activeGoal =
    goals[
      selectedMetric
    ];

  const activeYear =
    activeGoal.year;

  /*
   * ==========================================================
   * STORAGE
   * ==========================================================
   */

  const storageKey =
    useMemo(
      () =>
        `millenor-goals:${cantinaId}`,
      [
        cantinaId,
      ]
    );

  /*
   * ==========================================================
   * LOAD ERP DATA
   * ==========================================================
   */

  const loadData =
    useCallback(
      async () => {
        if (!cantinaId) {
          setLoading(
            false
          );

          setError(
            "Nenhuma cantina foi selecionada."
          );

          return;
        }

        setLoading(
          true
        );

        setError("");

        try {
          const query =
            new URLSearchParams();

          query.set(
            "year",
            String(
              activeYear
            )
          );

          query.set(
            "cantinaId",
            cantinaId
          );

          /*
           * ======================================================
           * CUSTOS
           *
           * A métrica Custos deixa de usar /api/lucros.
           *
           * Agora usa exclusivamente:
           *
           * /api/conseil-gestion/metas/costs
           *
           * Esta API considera apenas categorias ONE_TIME.
           *
           * A API devolve separadamente:
           * - custos ONE_TIME da cantina selecionada;
           * - custos ONE_TIME gerais da empresa (cantinaId = null).
           * ======================================================
           */
          if (
            selectedMetric ===
            "costs"
          ) {
            const [
              costsResponse,
              currencyResponse,
            ] =
              await Promise.all([
                fetch(
                  `/api/conseil-gestion/metas/costs?${query.toString()}`,
                  {
                    cache:
                      "no-store",
                  }
                ),

                fetch(
                  "/api/company/currency",
                  {
                    cache:
                      "no-store",
                  }
                ),
              ]);

            const costsJson =
              (await costsResponse.json()) as CostsApiResponse;

            if (
              !costsResponse.ok
            ) {
              setCostsSummary(
                null
              );

              setError(
                costsJson.message ||
                  "Erro ao carregar os custos."
              );

              return;
            }

            setCostsSummary({
              ...costsJson,

              annualTotal:
                Number(
                  costsJson.annualTotal ||
                    0
                ),

              annualCantinaTotal:
                Number(
                  costsJson.annualCantinaTotal ||
                    0
                ),

              annualGeneralTotal:
                Number(
                  costsJson.annualGeneralTotal ||
                    0
                ),

              months:
                Array.isArray(
                  costsJson.months
                )
                  ? costsJson.months.map(
                      (
                        item
                      ) => ({
                        ...item,

                        value:
                          Number(
                            item.value ||
                              0
                          ),

                        cantinaValue:
                          Number(
                            item.cantinaValue ||
                              0
                          ),

                        generalValue:
                          Number(
                            item.generalValue ||
                              0
                          ),

                        count:
                          Number(
                            item.count ||
                              0
                          ),
                      })
                    )
                  : [],
            });

            if (
              currencyResponse.ok
            ) {
              const currencyJson =
                (await currencyResponse.json()) as CurrencyResponse;

              if (
                currencyJson.currency
              ) {
                setCurrency(
                  currencyJson.currency
                );
              }
            }

            return;
          }

          /*
           * ======================================================
           * VENDAS E LUCRO
           *
           * Mantêm a fonte atual /api/lucros.
           * ======================================================
           */

          const [
            profitResponse,
            currencyResponse,
          ] =
            await Promise.all([
              fetch(
                `/api/lucros?${query.toString()}`,
                {
                  cache:
                    "no-store",
                }
              ),

              fetch(
                "/api/company/currency",
                {
                  cache:
                    "no-store",
                }
              ),
            ]);

          const profitJson =
            (await profitResponse.json()) as ProfitApiResponse;

          if (
            !profitResponse.ok
          ) {
            setError(
              profitJson.message ||
                "Erro ao carregar os dados."
            );

            return;
          }

          setRows(
            Array.isArray(
              profitJson.rows
            )
              ? profitJson.rows
              : []
          );

          if (
            currencyResponse.ok
          ) {
            const currencyJson =
              (await currencyResponse.json()) as CurrencyResponse;

            if (
              currencyJson.currency
            ) {
              setCurrency(
                currencyJson.currency
              );
            }
          }
        } catch {
          setError(
            selectedMetric ===
              "costs"
              ? "Não foi possível carregar os custos."
              : "Não foi possível carregar os dados de metas."
          );
        } finally {
          setLoading(
            false
          );
        }
      },
      [
        cantinaId,
        activeYear,
        selectedMetric,
      ]
    );

  useEffect(() => {
    const timeout =
      window.setTimeout(
        () => {
          void loadData();
        },
        0
      );

    return () =>
      window.clearTimeout(
        timeout
      );
  }, [
    loadData,
  ]);

  /*
   * ==========================================================
   * LOAD SAVED GOALS
   * ==========================================================
   *
   * Fonte principal: PostgreSQL / Supabase através da API.
   *
   * O localStorage é usado apenas uma vez como migração
   * das metas antigas que existiam antes desta versão.
   */

  const loadSavedGoals =
    useCallback(
      async () => {
        if (!cantinaId) {
          setGoalsLoading(
            false
          );

          return;
        }

        setGoalsLoading(
          true
        );

        try {
          const response =
            await fetch(
              `/api/conseil-gestion/metas?cantinaId=${encodeURIComponent(
                cantinaId
              )}`,
              {
                cache:
                  "no-store",
              }
            );

          const json =
            (await response.json()) as GoalsApiResponse;

          if (!response.ok) {
            throw new Error(
              json.message ||
                "Erro ao carregar as metas."
            );
          }

          let localGoals:
            | Goals
            | null = null;

          try {
            const saved =
              window.localStorage.getItem(
                storageKey
              );

            if (saved) {
              localGoals =
                JSON.parse(
                  saved
                ) as Goals;
            }
          } catch {
            localGoals =
              null;
          }

          const merged: Goals = {
            ...DEFAULT_GOALS,
          };

          const metricsToMigrate:
            Metric[] = [];

          for (
            const metric
            of METRICS
          ) {
            const serverGoal =
              normalizeStoredGoal(
                json.goals?.[
                  metric
                ]
              );

            if (serverGoal) {
              merged[metric] =
                serverGoal;

              continue;
            }

            const localGoal =
              localGoals?.[
                metric
              ];

            if (localGoal) {
              merged[metric] =
                localGoal;

              metricsToMigrate.push(
                metric
              );
            }
          }

          setGoals(
            merged
          );

          setDraftGoals(
            merged
          );

          /*
           * Migração automática das antigas metas locais.
           *
           * Só enviamos para a BD os indicadores que ainda
           * não existem no servidor. Nunca substituímos uma
           * meta que já esteja guardada na BD por uma cópia
           * antiga do navegador.
           */
          if (
            localGoals &&
            metricsToMigrate.length >
              0
          ) {
            const results =
              await Promise.all(
                metricsToMigrate.map(
                  async (
                    metric
                  ) => {
                    const migrateResponse =
                      await fetch(
                        "/api/conseil-gestion/metas",
                        {
                          method:
                            "PUT",

                          headers: {
                            "Content-Type":
                              "application/json",
                          },

                          body:
                            JSON.stringify({
                              cantinaId,
                              metric,
                              goal:
                                localGoals?.[
                                  metric
                                ],
                            }),
                        }
                      );

                    return migrateResponse.ok;
                  }
                )
              );

            if (
              results.every(
                Boolean
              )
            ) {
              window.localStorage.removeItem(
                storageKey
              );
            } else {
              setError(
                "As metas locais foram carregadas, mas algumas ainda não foram sincronizadas com a base de dados."
              );
            }
          } else if (
            localGoals
          ) {
            /*
             * Já existem metas no servidor.
             * A cópia antiga local deixa de ser necessária.
             */
            window.localStorage.removeItem(
              storageKey
            );
          }
        } catch (
          error
        ) {
          console.error(
            error
          );

          /*
           * Se a API falhar, ainda tentamos usar a cópia
           * local antiga para não esconder dados do utilizador.
           */
          try {
            const saved =
              window.localStorage.getItem(
                storageKey
              );

            if (saved) {
              const parsed =
                JSON.parse(
                  saved
                ) as Goals;

              setGoals(
                parsed
              );

              setDraftGoals(
                parsed
              );
            }
          } catch {
            // mantém defaults
          }

          setError(
            error instanceof Error
              ? error.message
              : "Não foi possível carregar as metas guardadas."
          );
        } finally {
          setGoalsLoading(
            false
          );
        }
      },
      [
        cantinaId,
        storageKey,
      ]
    );

  useEffect(() => {
    const timeout =
      window.setTimeout(
        () => {
          void loadSavedGoals();
        },
        0
      );

    return () =>
      window.clearTimeout(
        timeout
      );
  }, [
    loadSavedGoals,
  ]);

  /*
   * ==========================================================
   * SPECIFIC MONTH SALES
   * ==========================================================
   */

  const loadSpecificMonthSales =
    useCallback(
      async () => {
        const salesGoal =
          goals.sales;

        if (
          selectedMetric !==
            "sales" ||
          salesGoal.type !==
            "monthly" ||
          salesGoal.scope !==
            "specific" ||
          !cantinaId
        ) {
          setSpecificMonthSales(
            null
          );

          return;
        }

        setSpecificMonthLoading(
          true
        );

        try {
          const query =
            new URLSearchParams({
              cantinaId,

              year:
                String(
                  salesGoal.year
                ),

              month:
                String(
                  salesGoal.month
                ),
            });

          const response =
            await fetch(
              `/api/conseil-gestion/metas/sales?${query.toString()}`,
              {
                cache:
                  "no-store",
              }
            );

          const json =
            (await response.json()) as SpecificMonthSalesResponse;

          if (!response.ok) {
            throw new Error(
              json.message ||
                "Erro ao carregar as vendas do mês."
            );
          }

          setSpecificMonthSales(
            json
          );
        } catch (
          error
        ) {
          console.error(
            error
          );

          setSpecificMonthSales(
            null
          );
        } finally {
          setSpecificMonthLoading(
            false
          );
        }
      },
      [
        cantinaId,
        goals.sales,
        selectedMetric,
      ]
    );

  useEffect(() => {
    const timeout =
      window.setTimeout(
        () => {
          void loadSpecificMonthSales();
        },
        0
      );

    return () =>
      window.clearTimeout(
        timeout
      );
  }, [
    loadSpecificMonthSales,
  ]);

  /*
   * ==========================================================
   * SAVE
   * ==========================================================
   */

  async function saveGoal() {
    const current =
      draftGoals[
        selectedMetric
      ];

    const normalized: BusinessGoal =
      current.type ===
      "annual"
        ? {
            type:
              "annual",

            year:
              current.year,

            value:
              Math.max(
                0,
                Number(
                  current.value ||
                    0
                )
              ),
          }
        : {
            type:
              "monthly",

            year:
              current.year,

            scope:
              current.scope,

            month:
              current.month,

            value:
              Math.max(
                0,
                Number(
                  current.value ||
                    0
                )
              ),
          };

    try {
      const response =
        await fetch(
          "/api/conseil-gestion/metas",
          {
            method:
              "PUT",

            headers: {
              "Content-Type":
                "application/json",
            },

            body:
              JSON.stringify({
                cantinaId,
                metric:
                  selectedMetric,
                goal:
                  normalized,
              }),
          }
        );

      const json =
        (await response.json()) as SaveGoalApiResponse;

      if (!response.ok) {
        throw new Error(
          json.message ||
            "Não foi possível guardar a meta."
        );
      }

      const updated: Goals = {
        ...goals,

        [selectedMetric]:
          normalized,
      };

      setGoals(
        updated
      );

      setDraftGoals(
        updated
      );

      /*
       * A partir deste momento a BD é a única fonte
       * persistente. Eliminamos qualquer cópia antiga
       * do navegador para evitar dados desatualizados.
       */
      window.localStorage.removeItem(
        storageKey
      );

      setError(
        ""
      );

      setEditing(
        false
      );
    } catch (
      error
    ) {
      console.error(
        error
      );

      setError(
        error instanceof Error
          ? error.message
          : "Não foi possível guardar a meta."
      );
    }
  }

  /*
   * ==========================================================
   * METRIC DATA
   * ==========================================================
   */

  function valueForRow(
    row: ProfitRow,
    metric: Metric
  ) {
    if (
      metric ===
      "sales"
    ) {
      return row.totalSales;
    }

    if (
      metric ===
      "costs"
    ) {
      return 0;
    }

    return row.netProfit;
  }

  const annualValue =
    useMemo(
      () => {
        if (
          selectedMetric ===
          "costs"
        ) {
          return Number(
            costsSummary
              ?.annualTotal ||
              0
          );
        }

        return rows.reduce(
          (
            total,
            row
          ) =>
            total +
            valueForRow(
              row,
              selectedMetric
            ),
          0
        );
      },
      [
        rows,
        selectedMetric,
        costsSummary,
      ]
    );

  /*
   * ==========================================================
   * MONTHLY / CURRENT
   * ==========================================================
   */

  const selectedMonth =
    activeGoal.type ===
      "monthly" &&
    activeGoal.scope ===
      "specific"
      ? activeGoal.month
      : CURRENT_MONTH;

  const selectedRow =
    rows.find(
      (row) =>
        row.month ===
        selectedMonth
    );

  const selectedCostMonth =
    costsSummary?.months.find(
      (item) =>
        item.month ===
        selectedMonth
    );

  const selectedValue =
    selectedMetric ===
      "costs"
      ? Number(
          selectedCostMonth
            ?.value ||
            0
        )
      : selectedRow
      ? valueForRow(
          selectedRow,
          selectedMetric
        )
      : 0;

  /*
   * ==========================================================
   * CHART
   * ==========================================================
   */

  const isSpecificSalesMonth =
    selectedMetric ===
      "sales" &&
    activeGoal.type ===
      "monthly" &&
    activeGoal.scope ===
      "specific";

  const chartData =
    useMemo<
      ChartPoint[]
    >(() => {
      /*
       * CUSTOS:
       * dados reais vindos da API de custos ONE_TIME.
       */
      if (
        selectedMetric ===
        "costs"
      ) {
        if (
          activeGoal.type ===
            "monthly" &&
          activeGoal.scope ===
            "specific"
        ) {
          const costMonth =
            costsSummary?.months.find(
              (
                item
              ) =>
                item.month ===
                activeGoal.month
            );

          return [
            {
              month:
                FULL_MONTHS[
                  activeGoal.month -
                    1
                ],

              monthNumber:
                activeGoal.month,

              value:
                Number(
                  costMonth
                    ?.value ||
                    0
                ),
            },
          ];
        }

        return MONTHS.map(
          (
            month,
            index
          ) => {
            const costMonth =
              costsSummary?.months.find(
                (
                  item
                ) =>
                  item.month ===
                  index + 1
              );

            return {
              month,

              monthNumber:
                index + 1,

              value:
                Number(
                  costMonth
                    ?.value ||
                    0
                ),
            };
          }
        );
      }

      /*
       * VENDAS:
       * mês específico pode usar a API diária já existente.
       */
      if (
        isSpecificSalesMonth &&
        activeGoal.type ===
          "monthly"
      ) {
        return [
          {
            month:
              FULL_MONTHS[
                activeGoal.month -
                  1
              ],

            monthNumber:
              activeGoal.month,

            value:
              specificMonthSales
                ?.total ||
              0,
          },
        ];
      }

      /*
       * LUCRO ou outra métrica mensal específica.
       */
      if (
        activeGoal.type ===
          "monthly" &&
        activeGoal.scope ===
          "specific"
      ) {
        const row =
          rows.find(
            (item) =>
              item.month ===
              activeGoal.month
          );

        return [
          {
            month:
              FULL_MONTHS[
                activeGoal.month -
                  1
              ],

            monthNumber:
              activeGoal.month,

            value:
              row
                ? valueForRow(
                    row,
                    selectedMetric
                  )
                : 0,
          },
        ];
      }

      return MONTHS.map(
        (
          month,
          index
        ) => {
          const row =
            rows.find(
              (item) =>
                item.month ===
                index + 1
            );

          return {
            month,

            monthNumber:
              index + 1,

            value:
              row
                ? valueForRow(
                    row,
                    selectedMetric
                  )
                : 0,
          };
        }
      );
    }, [
      rows,
      selectedMetric,
      activeGoal,
      isSpecificSalesMonth,
      specificMonthSales,
      costsSummary,
    ]);

  /*
   * ==========================================================
   * CURRENT VALUE + GOAL
   * ==========================================================
   */

  const goalValue =
    activeGoal.value;

  const currentValue =
    activeGoal.type ===
    "annual"
      ? annualValue

      : isSpecificSalesMonth
      ? specificMonthSales
          ?.total ||
        0

      : selectedValue;

  const dailySalesGoal =
    useMemo(
      () => {
        if (
          !isSpecificSalesMonth ||
          activeGoal.type !==
            "monthly" ||
          activeGoal.value <=
            0
        ) {
          return 0;
        }

        const days =
          specificMonthSales
            ?.daysInMonth ||
          new Date(
            activeGoal.year,
            activeGoal.month,
            0
          ).getDate();

        return (
          activeGoal.value /
          days
        );
      },
      [
        isSpecificSalesMonth,
        activeGoal,
        specificMonthSales,
      ]
    );

  const visibleDailySales =
    useMemo(
      () => {
        if (
          !specificMonthSales ||
          !isSpecificSalesMonth
        ) {
          return [];
        }

        const salesGoal =
          goals.sales;

        if (
          salesGoal.type !==
          "monthly"
        ) {
          return [];
        }

        const isCurrentMonth =
          salesGoal.year ===
            today.getFullYear() &&
          salesGoal.month ===
            today.getMonth() +
              1;

        if (
          isCurrentMonth
        ) {
          return specificMonthSales.days.filter(
            (item) =>
              item.day <=
              today.getDate()
          );
        }

        return specificMonthSales.days;
      },
      [
        specificMonthSales,
        isSpecificSalesMonth,
        goals.sales,
        today,
      ]
    );

  /*
   * ==========================================================
   * PROGRESS
   * ==========================================================
   */

  const percentage =
    goalValue >
    0
      ? (
          currentValue /
          goalValue
        ) *
        100
      : 0;

  const missing =
    Math.max(
      0,
      goalValue -
        currentValue
    );

  const excess =
    Math.max(
      0,
      currentValue -
        goalValue
    );

  /*
   * ==========================================================
   * DAILY
   * ==========================================================
   */

  const daysInMonth =
    new Date(
      activeGoal.year,
      selectedMonth,
      0
    ).getDate();

  const isCurrentPeriod =
    activeGoal.type ===
      "monthly" &&
    activeGoal.year ===
      today.getFullYear() &&
    selectedMonth ===
      today.getMonth() + 1;

  const elapsedDays =
    isCurrentPeriod
      ? today.getDate()
      : daysInMonth;

  const remainingDays =
    isCurrentPeriod
      ? Math.max(
          0,
          daysInMonth -
            elapsedDays
        )
      : 0;

  const dailyAverage =
    activeGoal.type ===
      "monthly" &&
    elapsedDays >
      0
      ? currentValue /
        elapsedDays
      : 0;

  const dailyGoal =
    activeGoal.type ===
      "monthly" &&
    goalValue >
      0
      ? goalValue /
        daysInMonth
      : 0;

  const dailyRequired =
    selectedMetric !==
      "costs" &&
    activeGoal.type ===
      "monthly" &&
    remainingDays >
      0
      ? missing /
        remainingDays
      : 0;

  /*
   * ==========================================================
   * TITLE
   * ==========================================================
   */

  const metricName =
    selectedMetric ===
    "sales"
      ? "Vendas"
      : selectedMetric ===
        "costs"
      ? "Custos"
      : "Lucro";

  /*
   * ==========================================================
   * RENDER
   * ==========================================================
   */

  return (
    <main
      className="
        mx-auto
        w-full
        max-w-[1450px]
        px-5
        pb-6
        text-[#17364D]
      "
    >
      <header
        className="
          flex
          min-h-[58px]
          items-center
          gap-3
          border-b
          border-[#DCE4EB]
          py-2
        "
      >
        <div
          className="
            flex
            h-9
            w-9
            items-center
            justify-center
            rounded-lg
            bg-[#E1EBFC]
            text-[#2455A0]
          "
        >
          <Target
            size={19}
          />
        </div>

        <h1
          className="
            text-[17px]
            font-bold
          "
        >
          Metas e desempenho
        </h1>

        <div
          className="
            ml-auto
            flex
            items-center
            gap-2
          "
        >
          <span
            className="
              rounded-lg
              border
              border-[#D5DFE7]
              bg-white
              px-3
              py-2
              text-[12px]
              font-semibold
            "
          >
            {activeYear}
          </span>

          <Link
            href="/conseil-gestion"
            className="
              flex
              h-9
              w-9
              items-center
              justify-center
              rounded-lg
              text-red-600
              hover:bg-red-50
            "
          >
            <X
              size={21}
              strokeWidth={
                2.4
              }
            />
          </Link>
        </div>
      </header>

      {error && (
        <div
          className="
            mt-3
            rounded-lg
            border
            border-red-100
            bg-red-50
            px-4
            py-3
            text-sm
            text-red-700
          "
        >
          {error}
        </div>
      )}

      {loading ||
      goalsLoading ? (
        <div
          className="
            mt-4
            flex
            min-h-[300px]
            items-center
            justify-center
          "
        >
          <Loader2
            size={22}
            className="
              animate-spin
              text-[#2455A0]
            "
          />
        </div>
      ) : (
        <>
          {/* METRICS */}

          <div
            className="
              mt-4
              flex
              items-center
              justify-between
              gap-3
            "
          >
            <div
              className="
                flex
                items-center
                gap-2
              "
            >
              <MetricButton
                active={
                  selectedMetric ===
                  "sales"
                }
                onClick={() =>
                  setSelectedMetric(
                    "sales"
                  )
                }
                icon={
                  <WalletCards
                    size={16}
                  />
                }
              >
                Vendas
              </MetricButton>

              <MetricButton
                active={
                  selectedMetric ===
                  "costs"
                }
                onClick={() =>
                  setSelectedMetric(
                    "costs"
                  )
                }
                icon={
                  <TrendingDown
                    size={16}
                  />
                }
              >
                Custos
              </MetricButton>

              <MetricButton
                active={
                  selectedMetric ===
                  "profit"
                }
                onClick={() =>
                  setSelectedMetric(
                    "profit"
                  )
                }
                icon={
                  <TrendingUp
                    size={16}
                  />
                }
              >
                Lucro
              </MetricButton>
            </div>

            <button
              type="button"
              onClick={() => {
                setDraftGoals(
                  goals
                );

                setEditing(
                  true
                );
              }}
              className="
                inline-flex
                h-9
                items-center
                gap-2
                rounded-lg
                border
                border-[#C7D4DE]
                bg-white
                px-3
                text-[12px]
                font-semibold
                hover:bg-[#F6F9FB]
              "
            >
              <Edit3
                size={15}
              />

              Definir meta de{" "}
              {metricName.toLowerCase()}
            </button>
          </div>

          {/* ANNUAL */}

          {activeGoal.type ===
          "annual" ? (
            <>
              <AnnualPanel
                metric={
                  selectedMetric
                }
                year={
                  activeGoal.year
                }
                current={
                  annualValue
                }
                goal={
                  goalValue
                }
                data={
                  chartData
                }
                costData={
                  costsSummary?.months || []
                }
                currency={
                  currency
                }
              />
            </>
          ) : (
            <>
              {/* MONTHLY CHART */}

              <section
                className="
                  mt-3
                  overflow-hidden
                  rounded-xl
                  border
                  border-[#DCE4EB]
                  bg-white
                "
              >
                <div
                  className="
                    flex
                    flex-wrap
                    items-center
                    justify-between
                    gap-3
                    border-b
                    border-[#E4EBF0]
                    px-5
                    py-3
                  "
                >
                  <div>
                    <h2
                      className="
                        text-[15px]
                        font-bold
                      "
                    >
                      {metricName}{" "}
                      {activeGoal.scope ===
                      "specific"
                        ? `— ${
                            FULL_MONTHS[
                              activeGoal.month -
                                1
                            ]
                          }`
                        : "— todos os meses"}
                    </h2>

                    <p
                      className="
                        mt-0.5
                        text-[11px]
                        text-[#7A8FA0]
                      "
                    >
                      {isSpecificSalesMonth &&
                      salesSpecificView ===
                        "days"
                        ? "Meta média diária: "
                        : "Meta: "}

                      <strong
                        className="
                          text-[#7C3AED]
                        "
                      >
                        {goalValue >
                        0
                          ? formatMoney(
                              isSpecificSalesMonth &&
                                salesSpecificView ===
                                  "days"
                                ? dailySalesGoal
                                : goalValue,
                              currency
                            )
                          : "Não definida"}
                      </strong>
                    </p>
                  </div>

                  <div
                    className="
                      flex
                      items-center
                      gap-3
                    "
                  >
                    {isSpecificSalesMonth && (
                      <div
                        className="
                          flex
                          items-center
                          rounded-lg
                          border
                          border-[#D2DCE4]
                          bg-[#F4F7F9]
                          p-1
                        "
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setSalesSpecificView(
                              "month"
                            )
                          }
                          className={`
                            h-7
                            rounded-md
                            px-3
                            text-[11px]
                            font-semibold
                            transition

                            ${
                              salesSpecificView ===
                              "month"
                                ? "bg-white text-[#17364D] shadow-sm"
                                : "text-[#708597]"
                            }
                          `}
                        >
                          Mês
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setSalesSpecificView(
                              "days"
                            )
                          }
                          className={`
                            h-7
                            rounded-md
                            px-3
                            text-[11px]
                            font-semibold
                            transition

                            ${
                              salesSpecificView ===
                              "days"
                                ? "bg-white text-[#17364D] shadow-sm"
                                : "text-[#708597]"
                            }
                          `}
                        >
                          Dias
                        </button>
                      </div>
                    )}

                    {activeGoal.scope ===
                      "specific" && (
                      <p
                        className="
                          text-[17px]
                          font-bold
                        "
                      >
                        {formatMoney(
                          currentValue,
                          currency
                        )}
                      </p>
                    )}
                  </div>
                </div>

                {specificMonthLoading &&
                isSpecificSalesMonth ? (
                  <div
                    className="
                      flex
                      h-[315px]
                      items-center
                      justify-center
                    "
                  >
                    <Loader2
                      size={20}
                      className="
                        animate-spin
                        text-[#7C3AED]
                      "
                    />
                  </div>
                ) : isSpecificSalesMonth &&
                  salesSpecificView ===
                    "days" ? (
                  <DailySalesChart
                    data={
                      visibleDailySales
                    }
                    dailyGoal={
                      dailySalesGoal
                    }
                    currency={
                      currency
                    }
                  />
                ) : (
                  <MonthlyGoalChart
                    data={
                      chartData
                    }
                    costData={
                      costsSummary?.months || []
                    }
                    goal={
                      goalValue
                    }
                    metric={
                      selectedMetric
                    }
                    currency={
                      currency
                    }
                    specific={
                      activeGoal.scope ===
                      "specific"
                    }
                  />
                )}
              </section>

              {/* DETAILS */}

              <section
                className="
                  mt-3
                  grid
                  grid-cols-1
                  gap-2
                  sm:grid-cols-2
                  xl:grid-cols-4
                "
              >
                <InfoCard
                  title={
                    selectedMetric ===
                    "costs"
                      ? "Limite"
                      : "Meta"
                  }
                  value={
                    goalValue >
                    0
                      ? formatMoney(
                          goalValue,
                          currency
                        )
                      : "—"
                  }
                  tone="violet"
                />

                <InfoCard
                  title={
                    selectedMetric ===
                    "costs"
                      ? "Custos atuais"
                      : "Realizado"
                  }
                  value={formatMoney(
                    currentValue,
                    currency
                  )}
                />

                <InfoCard
                  title={
                    selectedMetric ===
                    "costs"
                      ? excess >
                        0
                        ? "Excesso"
                        : "Ainda disponível"
                      : "Falta atingir"
                  }
                  value={formatMoney(
                    selectedMetric ===
                      "costs"
                      ? excess >
                        0
                        ? excess
                        : missing
                      : missing,
                    currency
                  )}
                  tone={
                    selectedMetric ===
                      "costs" &&
                    excess >
                      0
                      ? "red"
                      : "default"
                  }
                />

                <InfoCard
                  title={
                    selectedMetric ===
                    "costs"
                      ? "% do limite"
                      : "% da meta"
                  }
                  value={
                    goalValue >
                    0
                      ? `${percentage.toFixed(
                          1
                        )}%`
                      : "—"
                  }
                  tone={getPerformanceTone(
                    currentValue,
                    goalValue,
                    selectedMetric
                  )}
                />
              </section>

              {/* DAILY */}

              <section
                className="
                  mt-2
                  overflow-hidden
                  rounded-xl
                  border
                  border-[#D7E0E7]
                  bg-white
                "
              >
                <div
                  className="
                    border-b
                    border-[#E7EDF2]
                    px-4
                    py-2.5
                  "
                >
                  <h3
                    className="
                      text-[12px]
                      font-bold
                      text-[#17364D]
                    "
                  >
                    Ritmo do período
                  </h3>
                </div>

                <div
                  className="
                    grid
                    grid-cols-2
                    divide-x
                    divide-y
                    divide-[#E7EDF2]
                    md:grid-cols-4
                    md:divide-y-0
                  "
                >
                  <RhythmItem
                    label="Média diária atual"
                    value={formatMoney(
                      dailyAverage,
                      currency
                    )}
                  />

                  <RhythmItem
                    label={
                      selectedMetric ===
                      "costs"
                        ? "Limite médio diário"
                        : "Média diária da meta"
                    }
                    value={
                      dailyGoal >
                      0
                        ? formatMoney(
                            dailyGoal,
                            currency
                          )
                        : "—"
                    }
                  />

                  {selectedMetric !==
                    "costs" ? (
                    <RhythmItem
                      label="Necessário por dia"
                      value={
                        remainingDays >
                          0
                          ? formatMoney(
                              dailyRequired,
                              currency
                            )
                          : "—"
                      }
                    />
                  ) : (
                    <RhythmItem
                      label="Ainda disponível"
                      value={formatMoney(
                        missing,
                        currency
                      )}
                    />
                  )}

                  <RhythmItem
                    label="Dias restantes"
                    value={String(
                      remainingDays
                    )}
                  />
                </div>
              </section>
            </>
          )}
        </>
      )}

      {editing && (
        <MetricGoalModal
          metric={
            selectedMetric
          }
          goals={
            draftGoals
          }
          setGoals={
            setDraftGoals
          }
          currency={
            currency
          }
          onCancel={() =>
            setEditing(
              false
            )
          }
          onSave={
            saveGoal
          }
        />
      )}
    </main>
  );
}

/*
 * ============================================================
 * MODAL ROUTER
 * ============================================================
 */

function MetricGoalModal({
  metric,
  goals,
  setGoals,
  currency,
  onCancel,
  onSave,
}: {
  metric: Metric;

  goals: Goals;

  setGoals:
    Dispatch<
      SetStateAction<Goals>
    >;

  currency: string;

  onCancel:
    () => void;

  onSave:
    () => void;
}) {
  if (
    metric ===
    "sales"
  ) {
    return (
      <SalesGoalModal
        goal={
          goals.sales
        }
        setGoal={(
          goal
        ) =>
          setGoals(
            (
              current
            ) => ({
              ...current,

              sales:
                goal,
            })
          )
        }
        currency={
          currency
        }
        onCancel={
          onCancel
        }
        onSave={
          onSave
        }
      />
    );
  }

  if (
    metric ===
    "costs"
  ) {
    return (
      <CostsGoalModal
        goal={
          goals.costs
        }
        setGoal={(
          goal
        ) =>
          setGoals(
            (
              current
            ) => ({
              ...current,

              costs:
                goal,
            })
          )
        }
        currency={
          currency
        }
        onCancel={
          onCancel
        }
        onSave={
          onSave
        }
      />
    );
  }

  return (
    <ProfitGoalModal
      goal={
        goals.profit
      }
      setGoal={(
        goal
      ) =>
        setGoals(
          (
            current
          ) => ({
            ...current,

            profit:
              goal,
          })
        )
      }
      currency={
        currency
      }
      onCancel={
        onCancel
      }
      onSave={
        onSave
      }
    />
  );
}

/*
 * ============================================================
 * SALES FORM
 * ============================================================
 */

function SalesGoalModal({
  goal,
  setGoal,
  currency,
  onCancel,
  onSave,
}: GoalModalProps) {
  return (
    <GoalModalShell
      title="Definir meta de vendas"
      subtitle="Configure exclusivamente o objetivo de vendas."
      onCancel={
        onCancel
      }
      onSave={
        onSave
      }
    >
      <GoalFormFields
        goal={
          goal
        }
        setGoal={
          setGoal
        }
        currency={
          currency
        }
        monthlyLabel="Meta mensal de vendas"
        annualLabel="Meta anual de vendas"
        monthlyOption="Venda mensal"
        annualOption="Venda anual"
      />
    </GoalModalShell>
  );
}

/*
 * ============================================================
 * COSTS FORM
 * ============================================================
 */

function CostsGoalModal({
  goal,
  setGoal,
  currency,
  onCancel,
  onSave,
}: GoalModalProps) {
  return (
    <GoalModalShell
      title="Definir limite de custos"
      subtitle="O objetivo é manter os custos abaixo do limite definido."
      onCancel={
        onCancel
      }
      onSave={
        onSave
      }
    >
      <GoalFormFields
        goal={
          goal
        }
        setGoal={
          setGoal
        }
        currency={
          currency
        }
        monthlyLabel="Limite mensal de custos"
        annualLabel="Limite anual de custos"
        monthlyOption="Limite mensal"
        annualOption="Limite anual"
      />
    </GoalModalShell>
  );
}

/*
 * ============================================================
 * PROFIT FORM
 * ============================================================
 */

function ProfitGoalModal({
  goal,
  setGoal,
  currency,
  onCancel,
  onSave,
}: GoalModalProps) {
  return (
    <GoalModalShell
      title="Definir meta de lucro"
      subtitle="Configure exclusivamente o objetivo de lucro líquido."
      onCancel={
        onCancel
      }
      onSave={
        onSave
      }
    >
      <GoalFormFields
        goal={
          goal
        }
        setGoal={
          setGoal
        }
        currency={
          currency
        }
        monthlyLabel="Meta mensal de lucro líquido"
        annualLabel="Meta anual de lucro líquido"
        monthlyOption="Lucro mensal"
        annualOption="Lucro anual"
      />
    </GoalModalShell>
  );
}

/*
 * ============================================================
 * FORM FIELDS
 * ============================================================
 */

type GoalModalProps = {
  goal:
    BusinessGoal;

  setGoal:
    (
      goal:
        BusinessGoal
    ) => void;

  currency:
    string;

  onCancel:
    () => void;

  onSave:
    () => void;
};

function GoalFormFields({
  goal,
  setGoal,
  currency,
  monthlyLabel,
  annualLabel,
  monthlyOption,
  annualOption,
}: {
  goal:
    BusinessGoal;

  setGoal:
    (
      goal:
        BusinessGoal
    ) => void;

  currency:
    string;

  monthlyLabel:
    string;

  annualLabel:
    string;

  monthlyOption:
    string;

  annualOption:
    string;
}) {
  function changeType(
    type:
      GoalType
  ) {
    if (
      type ===
      "annual"
    ) {
      setGoal({
        type:
          "annual",

        year:
          goal.year,

        value:
          goal.value,
      });

      return;
    }

    setGoal({
      type:
        "monthly",

      year:
        goal.year,

      scope:
        "all",

      month:
        CURRENT_MONTH,

      value:
        goal.value,
    });
  }

  return (
    <>
      {/* TYPE */}

      <FormField
        label="Tipo de meta"
      >
        <select
          value={
            goal.type
          }
          onChange={(
            event
          ) =>
            changeType(
              event.target
                .value as GoalType
            )
          }
          className={inputClass}
        >
          <option value="monthly">
            {monthlyOption}
          </option>

          <option value="annual">
            {annualOption}
          </option>
        </select>
      </FormField>

      {/* YEAR */}

      <FormField
        label="Ano"
      >
        <select
          value={
            goal.year
          }
          onChange={(
            event
          ) => {
            const year =
              Number(
                event.target
                  .value
              );

            setGoal({
              ...goal,
              year,
            });
          }}
          className={inputClass}
        >
          {[
            CURRENT_YEAR -
              1,

            CURRENT_YEAR,

            CURRENT_YEAR +
              1,

            CURRENT_YEAR +
              2,

            CURRENT_YEAR +
              3,
          ].map(
            (
              year
            ) => (
              <option
                key={
                  year
                }
                value={
                  year
                }
              >
                {year}
              </option>
            )
          )}
        </select>
      </FormField>

      {/* MONTHLY ONLY */}

      {goal.type ===
        "monthly" && (
        <>
          <div>
            <p
              className="
                mb-2
                text-[11px]
                font-semibold
                text-[#536A7C]
              "
            >
              Aplicar a
            </p>

            <div
              className="
                flex
                flex-wrap
                gap-3
              "
            >
              <RadioChoice
                checked={
                  goal.scope ===
                  "all"
                }
                onChange={() =>
                  setGoal({
                    ...goal,
                    scope:
                      "all",
                  })
                }
                label="Todos os meses"
              />

              <RadioChoice
                checked={
                  goal.scope ===
                  "specific"
                }
                onChange={() =>
                  setGoal({
                    ...goal,
                    scope:
                      "specific",
                  })
                }
                label="Apenas um mês"
              />
            </div>
          </div>

          {goal.scope ===
            "specific" && (
            <FormField
              label="Mês"
            >
              <select
                value={
                  goal.month
                }
                onChange={(
                  event
                ) =>
                  setGoal({
                    ...goal,

                    month:
                      Number(
                        event
                          .target
                          .value
                      ),
                  })
                }
                className={
                  inputClass
                }
              >
                {FULL_MONTHS.map(
                  (
                    month,
                    index
                  ) => (
                    <option
                      key={
                        month
                      }
                      value={
                        index +
                        1
                      }
                    >
                      {
                        month
                      }
                    </option>
                  )
                )}
              </select>
            </FormField>
          )}
        </>
      )}

      {/* VALUE */}

      <FormField
        label={
          goal.type ===
          "monthly"
            ? monthlyLabel
            : annualLabel
        }
      >
        <MoneyInput
          value={
            goal.value
          }
          currency={
            currency
          }
          onChange={(
            value
          ) =>
            setGoal({
              ...goal,
              value,
            })
          }
        />
      </FormField>
    </>
  );
}

/*
 * ============================================================
 * MODAL SHELL
 * ============================================================
 */

function GoalModalShell({
  title,
  subtitle,
  children,
  onCancel,
  onSave,
}: {
  title:
    string;

  subtitle:
    string;

  children:
    ReactNode;

  onCancel:
    () => void;

  onSave:
    () => void;
}) {
  return (
    <div
      className="
        fixed
        inset-0
        z-50
        flex
        items-center
        justify-center
        bg-black/25
        p-4
      "
    >
      <div
        className="
          w-full
          max-w-[520px]
          rounded-2xl
          border
          border-[#D8E1E8]
          bg-white
          shadow-[0_20px_60px_rgba(20,45,65,0.20)]
        "
      >
        <div
          className="
            flex
            items-start
            justify-between
            gap-4
            border-b
            border-[#E4EBF0]
            px-5
            py-4
          "
        >
          <div>
            <h2
              className="
                text-[16px]
                font-bold
              "
            >
              {title}
            </h2>

            <p
              className="
                mt-1
                text-[11px]
                text-[#7A8FA0]
              "
            >
              {subtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={
              onCancel
            }
            className="
              text-red-600
            "
          >
            <X
              size={20}
            />
          </button>
        </div>

        <div
          className="
            space-y-4
            px-5
            py-5
          "
        >
          {children}
        </div>

        <div
          className="
            flex
            justify-end
            gap-2
            border-t
            border-[#E4EBF0]
            px-5
            py-4
          "
        >
          <button
            type="button"
            onClick={
              onCancel
            }
            className="
              h-9
              rounded-lg
              border
              border-[#CCD7DF]
              px-4
              text-[12px]
              font-semibold
            "
          >
            Cancelar
          </button>

          <button
            type="button"
            onClick={
              onSave
            }
            className="
              inline-flex
              h-9
              items-center
              gap-2
              rounded-lg
              bg-[#123A5C]
              px-4
              text-[12px]
              font-semibold
              text-white
            "
          >
            <Save
              size={15}
            />

            Guardar meta
          </button>
        </div>
      </div>
    </div>
  );
}

/*
 * ============================================================
 * MONTHLY GOAL CHART
 * ============================================================
 */

function MonthlyGoalChart({
  data,
  costData,
  goal,
  metric,
  currency,
  specific,
}: {
  data: ChartPoint[];
  costData: CostMonthPoint[];
  goal: number;
  metric: Metric;
  currency: string;
  specific: boolean;
}) {
  const groupedCostData =
    metric === "costs"
      ? data.map((point) => {
          const source =
            costData.find(
              (item) =>
                item.month ===
                point.monthNumber
            );

          const cantinaValue =
            Number(
              source?.cantinaValue ||
                0
            );

          const generalValue =
            Number(
              source?.generalValue ||
                0
            );

          return {
            month:
              point.month,

            monthNumber:
              point.monthNumber,

            value:
              cantinaValue +
              generalValue,

            cantinaValue,

            generalValue,
          };
        })
      : [];

  return (
    <div
      className="
        overflow-x-auto
        px-3
        py-4
      "
    >
      {metric === "costs" && (
        <div
          className="
            mb-2
            flex
            items-center
            justify-end
            gap-5
            pr-4
            text-[11px]
            font-semibold
            text-[#536A7C]
          "
        >
          <span
            className="
              inline-flex
              items-center
              gap-2
            "
          >
            <span
              className="
                h-2.5
                w-2.5
                rounded-sm
                bg-[#2455A0]
              "
            />
            Cantina
          </span>

          <span
            className="
              inline-flex
              items-center
              gap-2
            "
          >
            <span
              className="
                h-2.5
                w-2.5
                rounded-sm
                bg-[#B67519]
              "
            />
            Geral da empresa
          </span>
        </div>
      )}

      <BarChart
        width={
          specific
            ? 700
            : 1180
        }
        height={315}
        data={
          metric === "costs"
            ? groupedCostData
            : data
        }
        margin={{
          top: 32,
          right: 45,
          left: 35,
          bottom: 5,
        }}
      >
        <CartesianGrid
          strokeDasharray="3 3"
          stroke="#D7E0E7"
        />

        <XAxis
          dataKey="month"
          tick={{
            fontSize: 12,
            fill: "#536A7C",
          }}
        />

        <YAxis
          tick={{
            fontSize: 11,
            fill: "#60788B",
          }}
          tickFormatter={
            compactNumber
          }
        />

        <Tooltip
          formatter={(
            value
          ) =>
            formatMoney(
              Number(
                value
              ),
              currency
            )
          }
        />

        {goal > 0 && (
          <ReferenceLine
            y={goal}
            stroke={
              VIOLET
            }
            strokeWidth={
              4
            }
            ifOverflow="extendDomain"
            label={{
              value: `META ${compactMoney(
                goal,
                currency
              )}`,

              position:
                "insideTopRight",

              fill:
                VIOLET,

              fontSize:
                12,

              fontWeight:
                800,
            }}
          />
        )}

        {metric === "costs" ? (
          <>
            <Bar
              dataKey="cantinaValue"
              name="Cantina"
              fill="#2455A0"
              radius={[
                4,
                4,
                0,
                0,
              ]}
              maxBarSize={
                specific
                  ? 72
                  : 30
              }
            />

            <Bar
              dataKey="generalValue"
              name="Geral da empresa"
              fill="#B67519"
              radius={[
                4,
                4,
                0,
                0,
              ]}
              maxBarSize={
                specific
                  ? 72
                  : 30
              }
            />
          </>
        ) : (
          <Bar
            dataKey="value"
            radius={[
              4,
              4,
              0,
              0,
            ]}
            maxBarSize={
              specific
                ? 105
                : 46
            }
          >
            {data.map(
              (
                point
              ) => (
                <Cell
                  key={
                    point.monthNumber
                  }
                  fill={getBarColor(
                    point.value,
                    goal,
                    metric
                  )}
                />
              )
            )}
          </Bar>
        )}
      </BarChart>
    </div>
  );
}

/*
 * ============================================================
 * DAILY SALES CHART
 * ============================================================
 */

function DailySalesChart({
  data,
  dailyGoal,
  currency,
}: {
  data: DailySalePoint[];
  dailyGoal: number;
  currency: string;
}) {
  const chartWidth =
    Math.max(
      900,
      data.length * 38
    );

  return (
    <div
      className="
        overflow-x-auto
        px-3
        py-4
      "
    >
      <BarChart
        width={
          chartWidth
        }
        height={315}
        data={
          data
        }
        margin={{
          top: 32,
          right: 45,
          left: 35,
          bottom: 5,
        }}
      >
        <CartesianGrid
          strokeDasharray="3 3"
          stroke="#D7E0E7"
        />

        <XAxis
          dataKey="day"
          tick={{
            fontSize: 11,
            fill: "#536A7C",
          }}
          tickFormatter={(
            day
          ) =>
            String(
              day
            )
          }
        />

        <YAxis
          tick={{
            fontSize: 11,
            fill: "#60788B",
          }}
          tickFormatter={
            compactNumber
          }
        />

        <Tooltip
          labelFormatter={(
            day
          ) =>
            `Dia ${day}`
          }
          formatter={(
            value
          ) =>
            formatMoney(
              Number(
                value
              ),
              currency
            )
          }
        />

        {dailyGoal >
          0 && (
          <ReferenceLine
            y={
              dailyGoal
            }
            stroke={
              VIOLET
            }
            strokeWidth={
              4
            }
            ifOverflow="extendDomain"
            label={{
              value: `META/DIA ${compactMoney(
                dailyGoal,
                currency
              )}`,

              position:
                "insideTopRight",

              fill:
                VIOLET,

              fontSize:
                12,

              fontWeight:
                800,
            }}
          />
        )}

        <Bar
          dataKey="value"
          radius={[
            3,
            3,
            0,
            0,
          ]}
          maxBarSize={
            26
          }
        >
          {data.map(
            (
              point
            ) => (
              <Cell
                key={
                  point.day
                }
                fill={
                  dailyGoal <=
                  0
                    ? "#94A3B8"

                    : point.value >=
                      dailyGoal
                    ? "#16A36D"

                    : "#D84A42"
                }
              />
            )
          )}
        </Bar>
      </BarChart>
    </div>
  );
}

/*
 * ============================================================
 * ANNUAL PANEL
 * ============================================================
 */

function AnnualPanel({
  metric,
  year,
  current,
  goal,
  data,
  costData,
  currency,
}: {
  metric: Metric;
  year: number;
  current: number;
  goal: number;
  data: ChartPoint[];
  costData: CostMonthPoint[];
  currency: string;
}) {
  const percentage =
    goal > 0
      ? (
          current /
          goal
        ) * 100
      : 0;

  const missing =
    Math.max(
      0,
      goal -
        current
    );

  const excess =
    Math.max(
      0,
      current -
        goal
    );

  const tone =
    getPerformanceTone(
      current,
      goal,
      metric
    );

  const color =
    tone === "green"
      ? "#16A34A"
      : tone === "orange"
      ? "#F59E0B"
      : tone === "red"
      ? "#DC2626"
      : "#94A3B8";

  const groupedCostData =
    metric === "costs"
      ? MONTHS.map(
          (
            month,
            index
          ) => {
            const source =
              costData.find(
                (item) =>
                  item.month ===
                  index + 1
              );

            const cantinaValue =
              Number(
                source?.cantinaValue ||
                  0
              );

            const generalValue =
              Number(
                source?.generalValue ||
                  0
              );

            return {
              month,

              monthNumber:
                index + 1,

              value:
                cantinaValue +
                generalValue,

              cantinaValue,

              generalValue,
            };
          }
        )
      : [];

  return (
    <>
      <section
        className="
          mt-3
          rounded-xl
          border
          border-[#DCE4EB]
          bg-white
          p-5
        "
      >
        <div
          className="
            flex
            flex-wrap
            items-start
            justify-between
            gap-4
          "
        >
          <div>
            <p
              className="
                text-[11px]
                font-semibold
                text-[#60788B]
              "
            >
              {metric ===
              "costs"
                ? `Limite anual ${year}`
                : `Meta anual ${year}`}
            </p>

            <p
              className="
                mt-1
                text-[24px]
                font-black
                text-[#17364D]
              "
            >
              {goal > 0
                ? formatMoney(
                    goal,
                    currency
                  )
                : "—"}
            </p>
          </div>

          <div
            className="
              text-right
            "
          >
            <p
              className="
                text-[11px]
                font-semibold
                text-[#60788B]
              "
            >
              {metric ===
              "costs"
                ? "Consumido"
                : "Realizado"}
            </p>

            <p
              className="
                mt-1
                text-[20px]
                font-bold
              "
            >
              {formatMoney(
                current,
                currency
              )}
            </p>
          </div>
        </div>

        <div
          className="
            mt-6
            h-5
            overflow-hidden
            rounded-full
            bg-[#E9EEF2]
          "
        >
          <div
            className="
              h-full
              rounded-full
            "
            style={{
              width: `${Math.min(
                100,
                percentage
              )}%`,

              backgroundColor:
                color,
            }}
          />
        </div>

        <div
          className="
            mt-2
            flex
            justify-between
            text-[11px]
          "
        >
          <span>
            {percentage.toFixed(
              1
            )}
            %
          </span>

          <span>
            {metric ===
            "costs"
              ? excess >
                0
                ? `Excesso ${formatMoney(
                    excess,
                    currency
                  )}`
                : `Disponível ${formatMoney(
                    missing,
                    currency
                  )}`
              : `Falta ${formatMoney(
                  missing,
                  currency
                )}`}
          </span>
        </div>
      </section>

      <section
        className="
          mt-3
          overflow-hidden
          rounded-xl
          border
          border-[#DCE4EB]
          bg-white
          p-4
        "
      >
        <div
          className="
            mb-3
            flex
            flex-wrap
            items-center
            justify-between
            gap-3
          "
        >
          <h3
            className="
              text-[13px]
              font-bold
            "
          >
            Evolução mensal
          </h3>

          {metric === "costs" && (
            <div
              className="
                flex
                items-center
                gap-5
                text-[11px]
                font-semibold
                text-[#536A7C]
              "
            >
              <span
                className="
                  inline-flex
                  items-center
                  gap-2
                "
              >
                <span
                  className="
                    h-2.5
                    w-2.5
                    rounded-sm
                    bg-[#2455A0]
                  "
                />
                Cantina
              </span>

              <span
                className="
                  inline-flex
                  items-center
                  gap-2
                "
              >
                <span
                  className="
                    h-2.5
                    w-2.5
                    rounded-sm
                    bg-[#B67519]
                  "
                />
                Geral da empresa
              </span>
            </div>
          )}
        </div>

        <div
          className="
            overflow-x-auto
          "
        >
          <BarChart
            width={1180}
            height={250}
            data={
              metric === "costs"
                ? groupedCostData
                : data
            }
          >
            <CartesianGrid
              strokeDasharray="3 3"
              stroke="#D7E0E7"
            />

            <XAxis
              dataKey="month"
            />

            <YAxis
              tickFormatter={
                compactNumber
              }
            />

            <Tooltip
              formatter={(
                value
              ) =>
                formatMoney(
                  Number(
                    value
                  ),
                  currency
                )
              }
            />

            {goal > 0 && (
              <ReferenceLine
                y={goal}
                stroke={
                  VIOLET
                }
                strokeWidth={4}
                ifOverflow="extendDomain"
              />
            )}

            {metric === "costs" ? (
              <>
                <Bar
                  dataKey="cantinaValue"
                  name="Cantina"
                  fill="#2455A0"
                  radius={[
                    4,
                    4,
                    0,
                    0,
                  ]}
                  maxBarSize={30}
                />

                <Bar
                  dataKey="generalValue"
                  name="Geral da empresa"
                  fill="#B67519"
                  radius={[
                    4,
                    4,
                    0,
                    0,
                  ]}
                  maxBarSize={30}
                />
              </>
            ) : (
              <Bar
                dataKey="value"
                fill="#2455A0"
                radius={[
                  4,
                  4,
                  0,
                  0,
                ]}
                maxBarSize={
                  46
                }
              />
            )}
          </BarChart>
        </div>
      </section>
    </>
  );
}

/*
 * ============================================================
 * SMALL COMPONENTS
 * ============================================================
 */

const inputClass =
  "h-10 w-full rounded-lg border border-[#C7D4DE] bg-white " +
  "px-3 text-[13px] font-semibold text-[#17364D] outline-none " +
  "focus:border-[#7C3AED] focus:ring-1 focus:ring-[#7C3AED]/15";

function FormField({
  label,
  children,
}: {
  label:
    string;

  children:
    ReactNode;
}) {
  return (
    <label
      className="
        block
      "
    >
      <span
        className="
          mb-1.5
          block
          text-[11px]
          font-semibold
          text-[#536A7C]
        "
      >
        {label}
      </span>

      {children}
    </label>
  );
}

function RadioChoice({
  checked,
  onChange,
  label,
}: {
  checked:
    boolean;

  onChange:
    () => void;

  label:
    string;
}) {
  return (
    <label
      className="
        flex
        cursor-pointer
        items-center
        gap-2
        rounded-lg
        border
        border-[#D7E0E7]
        px-3
        py-2
        text-[12px]
      "
    >
      <input
        type="radio"
        checked={
          checked
        }
        onChange={
          onChange
        }
        className="
          accent-[#7C3AED]
        "
      />

      {label}
    </label>
  );
}

function MoneyInput({
  value,
  currency,
  onChange,
}: {
  value:
    number;

  currency:
    string;

  onChange:
    (
      value: number
    ) => void;
}) {
  return (
    <div
      className="
        flex
        h-10
        overflow-hidden
        rounded-lg
        border
        border-[#C7D4DE]
      "
    >
      <input
        type="number"
        min={0}
        value={
          value
        }
        onChange={(
          event
        ) =>
          onChange(
            Math.max(
              0,
              Number(
                event.target
                  .value ||
                  0
              )
            )
          )
        }
        className="
          min-w-0
          flex-1
          px-3
          text-[13px]
          font-semibold
          outline-none
        "
      />

      <span
        className="
          flex
          items-center
          border-l
          border-[#D7E0E7]
          bg-[#F7F9FB]
          px-3
          text-[11px]
          font-semibold
        "
      >
        {currencyLabel(
          currency
        )}
      </span>
    </div>
  );
}

function MetricButton({
  active,
  onClick,
  icon,
  children,
}: {
  active:
    boolean;

  onClick:
    () => void;

  icon:
    ReactNode;

  children:
    ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={
        onClick
      }
      className={`
        inline-flex
        h-9
        items-center
        gap-2
        rounded-lg
        border
        px-3
        text-[12px]
        font-semibold

        ${
          active
            ? "border-[#2455A0] bg-[#EAF1FC] text-[#2455A0]"
            : "border-[#D2DCE4] bg-white text-[#60778B]"
        }
      `}
    >
      {icon}

      {children}
    </button>
  );
}

function InfoCard({
  title,
  value,
  tone = "default",
}: {
  title:
    string;

  value:
    string;

  tone?:
    | "default"
    | "green"
    | "orange"
    | "red"
    | "violet";
}) {
  const toneClass = {
    default:
      "text-[#17364D]",

    green:
      "text-[#087F68]",

    orange:
      "text-[#B67519]",

    red:
      "text-[#D83E34]",

    violet:
      "text-[#7C3AED]",
  }[tone];

  return (
    <div
      className="
        flex
        min-h-[78px]
        flex-col
        justify-center
        rounded-xl
        border
        border-[#D7E0E7]
        bg-white
        px-4
        py-3
      "
    >
      <p
        className="
          text-[10px]
          font-medium
          text-[#718697]
        "
      >
        {title}
      </p>

      <p
        className={`
          mt-1.5
          truncate
          text-[16px]
          font-bold
          leading-none
          tabular-nums
          ${toneClass}
        `}
      >
        {value}
      </p>
    </div>
  );
}

function RhythmItem({
  label,
  value,
}: {
  label:
    string;

  value:
    string;
}) {
  return (
    <div
      className="
        min-w-0
        px-4
        py-3
      "
    >
      <p
        className="
          truncate
          text-[10px]
          text-[#718697]
        "
      >
        {label}
      </p>

      <p
        className="
          mt-1
          truncate
          text-[14px]
          font-bold
          tabular-nums
          text-[#17364D]
        "
      >
        {value}
      </p>
    </div>
  );
}

/*
 * ============================================================
 * COLORS
 * ============================================================
 */

function getBarColor(
  value: number,
  goal: number,
  metric: Metric
): string {
  if (
    goal <=
    0
  ) {
    return "#94A3B8";
  }

  if (
    metric ===
    "costs"
  ) {
    return value <=
      goal
      ? "#16A36D"
      : "#D84A42";
  }

  const ratio =
    value /
    goal;

  if (
    ratio <
    0.5
  ) {
    return "#D84A42";
  }

  if (
    ratio <
    0.8
  ) {
    return "#E39A28";
  }

  return "#16A36D";
}

function getPerformanceTone(
  value: number,
  goal: number,
  metric: Metric
):
  | "default"
  | "green"
  | "orange"
  | "red" {
  if (
    goal <=
    0
  ) {
    return "default";
  }

  if (
    metric ===
    "costs"
  ) {
    return value <=
      goal
      ? "green"
      : "red";
  }

  const ratio =
    value /
    goal;

  if (
    ratio <
    0.5
  ) {
    return "red";
  }

  if (
    ratio <
    0.8
  ) {
    return "orange";
  }

  return "green";
}

/*
 * ============================================================
 * FORMAT
 * ============================================================
 */

function currencyLabel(
  currency: string
): string {
  return currency ===
    "AOA"
    ? "Kz"
    : currency;
}

function formatMoney(
  value: number,
  currency: string
): string {
  const amount =
    Number(
      value || 0
    );

  if (
    currency ===
    "AOA"
  ) {
    return `${new Intl.NumberFormat(
      "pt-PT",
      {
        maximumFractionDigits:
          0,
      }
    ).format(
      amount
    )} Kz`;
  }

  try {
    return new Intl.NumberFormat(
      "pt-PT",
      {
        style:
          "currency",

        currency,

        maximumFractionDigits:
          0,
      }
    ).format(
      amount
    );
  } catch {
    return `${new Intl.NumberFormat(
      "pt-PT",
      {
        maximumFractionDigits:
          0,
      }
    ).format(
      amount
    )} ${currencyLabel(
      currency
    )}`;
  }
}

function compactMoney(
  value: number,
  currency: string
): string {
  return `${compactNumber(
    value
  )} ${currencyLabel(
    currency
  )}`;
}

function compactNumber(
  value: number
): string {
  const abs =
    Math.abs(
      value
    );

  if (
    abs >=
    1_000_000
  ) {
    return `${(
      value /
      1_000_000
    ).toFixed(1)}M`;
  }

  if (
    abs >=
    1_000
  ) {
    return `${(
      value /
      1_000
    ).toFixed(0)}k`;
  }

  return String(
    Math.round(
      value
    )
  );
}

/*
 * ============================================================
 * PAGE
 * ============================================================
 */

export default function GoalsPage() {
  return (
    <Suspense
      fallback={
        <div
          className="
            p-8
            text-sm
            text-[#7890A3]
          "
        >
          A carregar...
        </div>
      }
    >
      <GoalsWorkspace />
    </Suspense>
  );
}