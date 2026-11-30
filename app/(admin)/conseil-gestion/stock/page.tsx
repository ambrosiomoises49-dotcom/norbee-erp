"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import Link from "next/link";

import {
  useSearchParams,
} from "next/navigation";

import {
  Boxes,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Search,
  X,
} from "lucide-react";

/*
 * ============================================================
 * CONFIG
 * ============================================================
 */

const PAGE_SIZE = 17;

const MIN_DAYS = 1;
const MAX_DAYS = 365;

const DEFAULT_FORECAST_HORIZON = 30;
const DEFAULT_LEAD_TIME = 5;
const DEFAULT_REVIEW_DAYS = 7;
const DEFAULT_SERVICE_LEVEL = 0.95;
const DEFAULT_PACK_SIZE = 1;

/*
 * ============================================================
 * TYPES
 * ============================================================
 */

type Cantina = {
  id: string;
  name: string;
  code: string;
};

type Forecast = {
  productId: string;
  cantinaId: string;
  horizonDays: number;

  expectedDemand: number;
  lowerBound: number;
  upperBound: number;

  averageDailyDemand: number;
};

type Inventory = {
  averageDailyDemand: number;

  demandDuringLeadTime: number;

  reorderPoint: number;

  safetyStock: number;

  targetStock: number;

  recommendedQuantity: number;

  estimatedCost: number;

  stockoutRiskBeforeDelivery: number;
};

type AnalysisRow = {
  product: {
    id: string;
    name: string;
    internalCode: string;
    unit: string;

    purchasePrice: number;
    salePrice: number;
  };

  currentStock: number;

  averageUnitCost: number;

  pendingQuantity: number;

  averageDailyDemand: number;

  autonomyDays: number | null;

  forecast: Forecast;

  inventory: Inventory;
};

type Analysis = {
  cantina: Cantina;

  parameters: {
    forecastHorizonDays: number;

    leadTimeDays: number;

    reviewDays: number;

    serviceLevel: number;

    packSize: number;
  };

  rows: AnalysisRow[];
};

type StockApiResponse = {
  cantinas?: Cantina[];

  analysis?: Analysis | null;

  message?: string;
};

type CalculatedRow =
  AnalysisRow & {
    calculatedReplenishment: number;
  };

type SortMode =
  | "default"
  | "lowAutonomy";

/*
 * ============================================================
 * MAIN
 * ============================================================
 */

function StockWorkspace() {
  const params =
    useSearchParams();

  const cantinaId =
    params.get(
      "cantinaId"
    ) || "";

  const [
    targetDays,
    setTargetDays,
  ] =
    useState(14);

  const [
    page,
    setPage,
  ] =
    useState(1);

  const [
    data,
    setData,
  ] =
    useState<Analysis | null>(
      null
    );

  const [
    loading,
    setLoading,
  ] =
    useState(true);

  const [
    error,
    setError,
  ] =
    useState("");

  const [
    search,
    setSearch,
  ] =
    useState("");

  const [
    sortMode,
    setSortMode,
  ] =
    useState<SortMode>(
      "default"
    );

  /*
   * ==========================================================
   * LOAD ANALYSIS
   * ==========================================================
   */

  const loadAnalysis =
    useCallback(
      async () => {
        if (!cantinaId) {
          setError(
            "Nenhuma cantina foi selecionada."
          );

          setLoading(false);

          return;
        }

        setLoading(true);
        setError("");

        try {
          const query =
            new URLSearchParams({
              cantinaId,

              forecastHorizonDays:
                String(
                  DEFAULT_FORECAST_HORIZON
                ),

              leadTimeDays:
                String(
                  DEFAULT_LEAD_TIME
                ),

              reviewDays:
                String(
                  DEFAULT_REVIEW_DAYS
                ),

              serviceLevel:
                String(
                  DEFAULT_SERVICE_LEVEL
                ),

              packSize:
                String(
                  DEFAULT_PACK_SIZE
                ),
            });

          const response =
            await fetch(
              `/api/conseil-gestion/stock?${query.toString()}`,
              {
                cache:
                  "no-store",
              }
            );

          const json =
            (await response.json()) as StockApiResponse;

          if (!response.ok) {
            setError(
              json.message ||
                "Erro ao carregar a análise."
            );

            return;
          }

          if (
            !json.analysis
          ) {
            setError(
              "Nenhuma análise disponível."
            );

            return;
          }

          setData(
            json.analysis
          );

          setPage(1);
        } catch {
          setError(
            "Não foi possível carregar a análise de stock."
          );
        } finally {
          setLoading(false);
        }
      },
      [
        cantinaId,
      ]
    );

  /*
   * ==========================================================
   * AUTOMATIC LOAD
   * ==========================================================
   */

  useEffect(() => {
    const timeout =
      window.setTimeout(
        () => {
          void loadAnalysis();
        },
        0
      );

    return () => {
      window.clearTimeout(
        timeout
      );
    };
  }, [
    loadAnalysis,
  ]);

  /*
   * ==========================================================
   * DATA
   * ==========================================================
   */

  const rows =
    useMemo(
      () =>
        data?.rows ??
        [],
      [
        data,
      ]
    );

  /*
   * ==========================================================
   * REPLENISHMENT
   * ==========================================================
   */

  const calculatedRows =
    useMemo(
      () =>
        rows.map(
          (row) => {
            const desiredStock =
              row.averageDailyDemand *
              targetDays;

            const replenish =
              Math.max(
                0,
                Math.ceil(
                  desiredStock -
                    row.currentStock -
                    row.pendingQuantity
                )
              );

            return {
              ...row,

              calculatedReplenishment:
                replenish,
            };
          }
        ),
      [
        rows,
        targetDays,
      ]
    );

  /*
   * ==========================================================
   * SEARCH + SORT
   * ==========================================================
   */

  const filteredRows =
    useMemo(
      () => {
        const query =
          search
            .trim()
            .toLowerCase();

        let result =
          calculatedRows.filter(
            (row) => {
              if (!query) {
                return true;
              }

              return (
                row.product.name
                  .toLowerCase()
                  .includes(
                    query
                  ) ||
                row.product.internalCode
                  .toLowerCase()
                  .includes(
                    query
                  )
              );
            }
          );

        if (
          sortMode ===
          "lowAutonomy"
        ) {
          result =
            [...result].sort(
              (
                a,
                b
              ) => {
                const autonomyA =
                  a.autonomyDays ??
                  Number.POSITIVE_INFINITY;

                const autonomyB =
                  b.autonomyDays ??
                  Number.POSITIVE_INFINITY;

                return (
                  autonomyA -
                  autonomyB
                );
              }
            );
        }

        return result;
      },
      [
        calculatedRows,
        search,
        sortMode,
      ]
    );

  /*
   * ==========================================================
   * PAGINATION
   * ==========================================================
   */

  const totalPages =
    Math.max(
      1,
      Math.ceil(
        filteredRows.length /
          PAGE_SIZE
      )
    );

  const visibleRows =
    useMemo(
      () =>
        filteredRows.slice(
          (page - 1) *
            PAGE_SIZE,

          page *
            PAGE_SIZE
        ),
      [
        filteredRows,
        page,
      ]
    );

  /*
   * Ao pesquisar ou mudar a ordenação,
   * voltar à página 1.
   */

  useEffect(() => {
    const timeout =
      window.setTimeout(
        () => {
          setPage(1);
        },
        0
      );

    return () => {
      window.clearTimeout(
        timeout
      );
    };
  }, [
    search,
    sortMode,
  ]);

  /*
   * ==========================================================
   * KEEP PAGE VALID
   * ==========================================================
   */

  useEffect(() => {
    if (
      page <=
      totalPages
    ) {
      return;
    }

    const timeout =
      window.setTimeout(
        () => {
          setPage(
            totalPages
          );
        },
        0
      );

    return () => {
      window.clearTimeout(
        timeout
      );
    };
  }, [
    page,
    totalPages,
  ]);

  /*
   * ==========================================================
   * AUTONOMY
   * ==========================================================
   */

  function changeTargetDays(
    value: string
  ) {
    if (
      value.trim() ===
      ""
    ) {
      return;
    }

    const number =
      Number(value);

    if (
      !Number.isFinite(
        number
      )
    ) {
      return;
    }

    const normalized =
      Math.min(
        MAX_DAYS,
        Math.max(
          MIN_DAYS,
          Math.trunc(
            number
          )
        )
      );

    setTargetDays(
      normalized
    );
  }

  /*
   * ==========================================================
   * NO CANTINA
   * ==========================================================
   */

  if (!cantinaId) {
    return (
      <main
        className="
          mx-auto
          w-full
          max-w-[1450px]
          px-4
          pb-5
          text-[#17364D]
          md:px-6
        "
      >
        <Header
          cantinaName=""
          cantinaCode=""
          targetDays={
            targetDays
          }
          onTargetDaysChange={
            changeTargetDays
          }
          search={
            search
          }
          onSearchChange={
            setSearch
          }
          sortMode={
            sortMode
          }
          onSortModeChange={
            setSortMode
          }
          showControls={
            false
          }
        />

        <div
          className="
            mt-4
            rounded-xl
            border
            border-[#DCE4EB]
            bg-white
            p-6
          "
        >
          <h2
            className="
              text-[14px]
              font-semibold
            "
          >
            Nenhuma cantina selecionada
          </h2>

          <p
            className="
              mt-2
              text-[12px]
              text-[#718699]
            "
          >
            Volte ao Millenor e escolha a cantina que pretende analisar.
          </p>

          <Link
            href="/conseil-gestion"
            className="
              mt-4
              inline-block
              text-[12px]
              font-semibold
              text-[#087F68]
            "
          >
            Escolher cantina
          </Link>
        </div>
      </main>
    );
  }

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
        px-4
        pb-5
        text-[#17364D]
        md:px-6
      "
    >
      <Header
        cantinaName={
          data?.cantina.name ||
          ""
        }
        cantinaCode={
          data?.cantina.code ||
          ""
        }
        targetDays={
          targetDays
        }
        onTargetDaysChange={
          changeTargetDays
        }
        search={
          search
        }
        onSearchChange={
          setSearch
        }
        sortMode={
          sortMode
        }
        onSortModeChange={
          setSortMode
        }
        showControls={
          Boolean(data)
        }
      />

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
            text-[12px]
            font-medium
            text-red-700
          "
        >
          {error}
        </div>
      )}

      {loading ? (
        <div
          className="
            mt-3
            flex
            min-h-[220px]
            items-center
            justify-center
            rounded-xl
            border
            border-[#DCE4EB]
            bg-white
          "
        >
          <div
            className="
              flex
              items-center
              gap-2
              text-sm
              text-[#708598]
            "
          >
            <Loader2
              size={19}
              className="animate-spin text-[#087F68]"
            />

            A analisar stock...
          </div>
        </div>
      ) : data ? (
        <div
          className="
            mt-3
            overflow-hidden
            rounded-xl
            border
            border-[#D6E0E8]
            bg-white
          "
        >
          <StockTable
            rows={
              visibleRows
            }
            targetDays={
              targetDays
            }
          />

          <Pagination
            page={
              page
            }
            totalPages={
              totalPages
            }
            totalItems={
              filteredRows.length
            }
            onPageChange={
              setPage
            }
          />
        </div>
      ) : null}
    </main>
  );
}

/*
 * ============================================================
 * HEADER
 * ============================================================
 */

function Header({
  cantinaName,
  cantinaCode,
  targetDays,
  onTargetDaysChange,
  search,
  onSearchChange,
  sortMode,
  onSortModeChange,
  showControls,
}: {
  cantinaName: string;

  cantinaCode: string;

  targetDays: number;

  onTargetDaysChange: (
    value: string
  ) => void;

  search: string;

  onSearchChange: (
    value: string
  ) => void;

  sortMode:
    SortMode;

  onSortModeChange: (
    value: SortMode
  ) => void;

  showControls: boolean;
}) {
  return (
    <header
      className="
        flex
        min-h-[60px]
        flex-wrap
        items-center
        gap-3
        border-b
        border-[#DCE4EB]
        py-2
      "
    >
      {/* LEFT */}

      <div
        className="
          flex
          min-w-0
          items-center
          gap-3
        "
      >
        <div
          className="
            flex
            h-9
            w-9
            shrink-0
            items-center
            justify-center
            rounded-lg
            bg-[#DDF3EB]
            text-[#087F68]
          "
        >
          <Boxes
            size={19}
          />
        </div>

        <div
          className="
            min-w-0
          "
        >
          <h1
            className="
              truncate
              text-[17px]
              font-bold
              tracking-tight
              text-[#17364D]
            "
          >
            Stock e compras
          </h1>
        </div>
      </div>

      {/* CANTINA */}

      {cantinaName && (
        <div
          className="
            hidden
            min-w-0
            border-l
            border-[#DCE4EB]
            pl-4
            lg:block
          "
        >
          <p
            className="
              truncate
              text-[12px]
              font-semibold
              text-[#17364D]
            "
          >
            {cantinaName}
          </p>

          <p
            className="
              mt-0.5
              text-[10px]
              text-[#7B90A0]
            "
          >
            Código:{" "}
            {cantinaCode ||
              "—"}
          </p>
        </div>
      )}

      {/* RIGHT */}

      <div
        className="
          ml-auto
          flex
          flex-wrap
          items-center
          justify-end
          gap-2
        "
      >
        {showControls && (
          <>
            {/* SEARCH */}

            <div
              className="
                relative
                hidden
                xl:block
              "
            >
              <Search
                size={14}
                className="
                  absolute
                  left-3
                  top-1/2
                  -translate-y-1/2
                  text-[#8396A5]
                "
              />

              <input
                type="text"
                value={
                  search
                }
                onChange={(
                  event
                ) =>
                  onSearchChange(
                    event.target
                      .value
                  )
                }
                placeholder="Pesquisar produto..."
                className="
                  h-9
                  w-[210px]
                  rounded-md
                  border
                  border-[#AFC0CD]
                  bg-white
                  pl-8
                  pr-3
                  text-[12px]
                  text-[#17364D]
                  outline-none
                  placeholder:text-[#9AABB8]
                  focus:border-[#087F68]
                  focus:ring-1
                  focus:ring-[#087F68]/20
                "
              />
            </div>

            {/* SORT */}

            <select
              value={
                sortMode
              }
              onChange={(
                event
              ) =>
                onSortModeChange(
                  event.target
                    .value as SortMode
                )
              }
              className="
                h-9
                rounded-md
                border
                border-[#AFC0CD]
                bg-white
                px-3
                text-[12px]
                font-medium
                text-[#17364D]
                outline-none
                focus:border-[#087F68]
                focus:ring-1
                focus:ring-[#087F68]/20
              "
            >
              <option value="default">
                Ordem normal
              </option>

              <option value="lowAutonomy">
                Baixa autonomia primeiro
              </option>
            </select>

            {/* AUTONOMY */}

            <label
              className="
                flex
                h-9
                items-center
                gap-2
                whitespace-nowrap
                rounded-md
                border
                border-[#087F68]
                bg-[#F0FAF6]
                px-3
                text-[12px]
                font-semibold
                text-[#087F68]
              "
            >
              <span>
                Autonomia desejada
              </span>

              <input
                type="number"
                inputMode="numeric"
                min={
                  MIN_DAYS
                }
                max={
                  MAX_DAYS
                }
                step={1}
                value={
                  targetDays
                }
                onChange={(
                  event
                ) =>
                  onTargetDaysChange(
                    event.target
                      .value
                  )
                }
                aria-label="Autonomia desejada em dias"
                className="
                  h-7
                  w-[54px]
                  rounded
                  border
                  border-[#94CAB8]
                  bg-white
                  px-1.5
                  text-center
                  text-[12px]
                  font-bold
                  tabular-nums
                  text-[#087F68]
                  outline-none
                  focus:border-[#087F68]
                "
              />

              <span>
                dias
              </span>
            </label>
          </>
        )}

        {/* CLOSE */}

        <Link
  href="/conseil-gestion"
  aria-label="Fechar"
  title="Fechar"
  className="
    flex
    h-9
    w-9
    shrink-0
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
    size={21}
    strokeWidth={2.4}
  />
</Link>
      </div>

      {/* MOBILE SEARCH */}

      {showControls && (
        <div
          className="
            relative
            w-full
            xl:hidden
          "
        >
          <Search
            size={14}
            className="
              absolute
              left-3
              top-1/2
              -translate-y-1/2
              text-[#8396A5]
            "
          />

          <input
            type="text"
            value={
              search
            }
            onChange={(
              event
            ) =>
              onSearchChange(
                event.target
                  .value
              )
            }
            placeholder="Pesquisar produto..."
            className="
              h-9
              w-full
              rounded-md
              border
              border-[#AFC0CD]
              bg-white
              pl-8
              pr-3
              text-[12px]
              text-[#17364D]
              outline-none
              placeholder:text-[#9AABB8]
              focus:border-[#087F68]
              focus:ring-1
              focus:ring-[#087F68]/20
            "
          />
        </div>
      )}
    </header>
  );
}

/*
 * ============================================================
 * TABLE
 * ============================================================
 */

function StockTable({
  rows,
  targetDays,
}: {
  rows:
    CalculatedRow[];

  targetDays:
    number;
}) {
  return (
    <div
      className="
        min-w-0
        overflow-x-auto
      "
    >
      <table
        className="
          w-full
          min-w-[820px]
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
                w-[27%]
                border-b
                border-r
                border-[#365B78]
                px-3
                py-2
              "
            >
              Produto
            </th>

            <th
              className="
                w-[14%]
                border-b
                border-r
                border-[#365B78]
                px-3
                py-2
              "
            >
              Stock
            </th>

            <th
              className="
                w-[18%]
                border-b
                border-r
                border-[#365B78]
                px-3
                py-2
              "
            >
              Consumo/dia
            </th>

            <th
              className="
                w-[17%]
                border-b
                border-r
                border-[#365B78]
                px-3
                py-2
              "
            >
              Autonomia
            </th>


            <th
              className="
                w-[12%]
                border-b
                border-[#365B78]
                px-3
                py-2
              "
            >
              Repor
            </th>
          </tr>
        </thead>

        <tbody>
          {rows.length ===
          0 ? (
            <tr>
              <td
                colSpan={6}
                className="
                  px-4
                  py-8
                  text-[12px]
                  text-[#718699]
                "
              >
                Nenhum produto encontrado.
              </td>
            </tr>
          ) : (
            rows.map(
              (row) => {
                const meetsTarget =
                  row.autonomyDays !==
                    null &&
                  row.autonomyDays >=
                    targetDays;

                return (
                  <tr
                    key={
                      row.product.id
                    }
                    className="
                      text-[12px]
                      transition-colors
                      hover:bg-[#F8FAFC]
                    "
                  >
                    {/* PRODUTO */}

                    <td
                      className="
                        border-b
                        border-r
                        border-[#DCE4EB]
                        px-3
                        py-1.5
                        text-left
                      "
                    >
                      <p
                        className="
                          truncate
                          font-semibold
                          text-[#17364D]
                        "
                      >
                        {
                          row.product
                            .name
                        }
                      </p>
                    </td>

                    {/* STOCK */}

                    <td
                      className="
                        border-b
                        border-r
                        border-[#DCE4EB]
                        px-3
                        py-1.5
                        tabular-nums
                      "
                    >
                      <span
                        className={
                          row.currentStock ===
                          0
                            ? "font-bold text-[#B73D35]"
                            : "font-medium text-[#17364D]"
                        }
                      >
                        {formatNumber(
                          row.currentStock
                        )}
                      </span>
                    </td>

                    {/* CONSUMO/DIA */}

                    <td
                      className="
                        border-b
                        border-r
                        border-[#DCE4EB]
                        px-3
                        py-1.5
                        font-medium
                        tabular-nums
                        text-[#17364D]
                      "
                    >
                      {formatNumber(
                        row.averageDailyDemand
                      )}
                    </td>

                    {/* AUTONOMIA */}

                    <td
                      className="
                        border-b
                        border-r
                        border-[#DCE4EB]
                        px-3
                        py-1.5
                      "
                    >
                      {row.autonomyDays ===
                      null ? (
                        <span
                          className="
                            text-[#73899B]
                          "
                        >
                          —
                        </span>
                      ) : (
                        <span
                          className={`
                            inline-block
                            rounded-md
                            px-2
                            py-0.5
                            font-semibold
                            tabular-nums

                            ${
                              meetsTarget
                                ? "bg-[#E3F4ED] text-[#087F68]"
                                : "bg-[#FCE8E6] text-[#B73D35]"
                            }
                          `}
                        >
                          {formatNumber(
                            row.autonomyDays
                          )}{" "}
                          dias
                        </span>
                      )}
                    </td>

                    {/* PENDENTE */}


                    {/* REPOR */}

                    <td
                      className="
                        border-b
                        border-[#DCE4EB]
                        px-3
                        py-1.5
                        font-bold
                        tabular-nums
                        text-[#123A5C]
                      "
                    >
                      {formatNumber(
                        row.calculatedReplenishment
                      )}
                    </td>
                  </tr>
                );
              }
            )
          )}
        </tbody>
      </table>
    </div>
  );
}

/*
 * ============================================================
 * PAGINATION
 * ============================================================
 */

function Pagination({
  page,
  totalPages,
  totalItems,
  onPageChange,
}: {
  page: number;

  totalPages: number;

  totalItems: number;

  onPageChange: (
    page: number
  ) => void;
}) {
  const first =
    totalItems === 0
      ? 0
      : (page - 1) *
          PAGE_SIZE +
        1;

  const last =
    Math.min(
      page *
        PAGE_SIZE,

      totalItems
    );

  return (
    <div
      className="
        flex
        flex-wrap
        items-center
        justify-between
        gap-2
        border-t
        border-[#DCE4EB]
        bg-white
        px-4
        py-2.5
      "
    >
      <p
        className="
          text-[11px]
          text-[#667D90]
        "
      >
        {first}–{last} de{" "}
        {totalItems} produtos
      </p>

      <div
        className="
          flex
          items-center
          gap-2
        "
      >
        <span
          className="
            mr-1
            text-[11px]
            text-[#667D90]
          "
        >
          Página {page} de{" "}
          {totalPages}
        </span>

        <button
          type="button"
          onClick={() =>
            onPageChange(
              Math.max(
                1,
                page - 1
              )
            )
          }
          disabled={
            page === 1
          }
          className="
            inline-flex
            h-8
            items-center
            gap-1
            rounded-lg
            border
            border-[#C6D3DE]
            px-3
            text-[12px]
            font-medium
            text-[#123A5C]
            transition
            hover:bg-[#F2F6F9]
            disabled:cursor-not-allowed
            disabled:opacity-40
          "
        >
          <ChevronLeft
            size={15}
          />

          Anterior
        </button>

        <button
          type="button"
          onClick={() =>
            onPageChange(
              Math.min(
                totalPages,
                page + 1
              )
            )
          }
          disabled={
            page ===
            totalPages
          }
          className="
            inline-flex
            h-8
            items-center
            gap-1
            rounded-lg
            border
            border-[#C6D3DE]
            px-3
            text-[12px]
            font-medium
            text-[#123A5C]
            transition
            hover:bg-[#F2F6F9]
            disabled:cursor-not-allowed
            disabled:opacity-40
          "
        >
          Seguinte

          <ChevronRight
            size={15}
          />
        </button>
      </div>
    </div>
  );
}

/*
 * ============================================================
 * FORMAT
 * ============================================================
 */

function formatNumber(
  value: number
): string {
  if (
    !Number.isFinite(
      value
    )
  ) {
    return "0";
  }

  return new Intl.NumberFormat(
    "pt-PT",
    {
      maximumFractionDigits:
        1,
    }
  ).format(
    value
  );
}

/*
 * ============================================================
 * PAGE
 * ============================================================
 */

export default function StockPage() {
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
      <StockWorkspace />
    </Suspense>
  );
}