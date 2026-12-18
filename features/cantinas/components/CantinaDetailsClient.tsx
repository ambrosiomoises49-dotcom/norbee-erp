"use client";
import { buildMonthlyReportPdf } from "@/lib/monthlyReportPdf";
import { useI18n } from "@/lib/i18n";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Store,
  Users,
  Loader2,
  Wallet,
  ShoppingCart,
  Boxes,
  Download,
  PackageCheck,
  TrendingUp,
  FileText,
  CalendarDays,
  Layers,
  X,
  PackageSearch,
  ReceiptText,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

type SaleItem = {
  id: string;
  quantity: number;
  unitCost?: string;
  totalPrice?: string;
  grossProfit?: string;

  product?: {
    id: string;
    name: string;
  };
};

type Sale = {
  id: string;
  saleNumber: string;
  subtotal: string;
  taxAmount?: string;
  totalAmount: string;
  paymentMethod: string;
  createdAt: string;
  items?: SaleItem[];
};

type Cost = {
  id: string;
  amount: string;
  description: string | null;
  costDate: string;
};

type Employee = {
  id: string;
  fullName: string;
  role: string;
  salary: string;
  status: string;
};

type StockLine = {
  id: string;
  quantity: number;
  productId: string;
  lastSaleAt?: string | null;
  lastStockInAt?: string | null;
  inactivitySince?: string | null;

  daysWithoutSale?: number;
  isDeadStock?: boolean;

  product?: {
    name: string;
    internalCode: string;
  };
};

type StockMovement = {
  id: string;
  type:
    | "PURCHASE_IN"
    | "TRANSFER_OUT"
    | "TRANSFER_IN"
    | "SALE_OUT"
    | "ADJUSTMENT_IN"
    | "ADJUSTMENT_OUT"
    | "LOSS"
    | "RETURN";
  quantity: number;
  reason: string | null;
  referenceId: string | null;
  createdAt: string;
  product?: {
    name: string;
    internalCode: string;
  };
  user?: {
    name: string;
    identifier: string;
  } | null;
  productId: string;
};

type CantinaDetails = {
  id: string;
  code: string;
  name: string;
  location: string | null;
  status: "ACTIVE" | "INACTIVE";
  openingCash: string;
  availableMachines: string | null;
  user?: {
    identifier: string;
    status: string;
    lastLoginAt: string | null;
  } | null;
  sales?: Sale[];
  costs?: Cost[];
  employees?: Employee[];
  cantinaStocks?: StockLine[];
  stockMovements?: StockMovement[];
  _count?: {
    sales: number;
    employees: number;
    costs: number;
    cantinaStocks: number;
  };
};

type ViewMode = "overview" | "daily" | "monthly" | "report";
type TopProductsSort =
  | "balanced"
  | "quantity"
  | "profit";

type TopProductRow = {
  productId: string;
  name: string;
  quantity: number;
  total: number;
  profit: number;
  margin: number;
  score: number;
};

type DestinationCantina = {
  id: string;
  name: string;
  code: string;
  status: "ACTIVE" | "INACTIVE";
};

const REPORT_ITEMS_PER_PAGE = 4;
const MONTH_ITEMS_PER_PAGE = 6;
const STOCK_TX_PER_PAGE = 7;
const STOCK_PRODUCTS_PER_PAGE = 10;
const TOP_PRODUCTS_PER_PAGE = 25;
const TOP_PRODUCTS_LIMIT = 100;

export default function CantinaDetailsClient({ id }: { id: string }) {
  const router = useRouter();
  const { t, lang } = useI18n();

  

  const [cantina, setCantina] = useState<CantinaDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [currency, setCurrency] = useState("EUR");
  const [viewMode, setViewMode] = useState<ViewMode>("overview");
  const [stockTransactionsOpen, setStockTransactionsOpen] = useState(false);
  const [stockProductsOpen, setStockProductsOpen] = useState(false);
  const [stockProductsPage, setStockProductsPage] = useState(1);
  const [deadStockOpen, setDeadStockOpen] = useState(false);
  const [topProductsOpen, setTopProductsOpen] =
  useState(false);

  const [topProductsPage, setTopProductsPage] =
  useState(1);

  const [topProductsSort, setTopProductsSort] =
  useState<TopProductsSort>("balanced");

  const [dailyPage, setDailyPage] = useState<1 | 2>(1);
  const [reportStart, setReportStart] = useState("");
  const [reportEnd, setReportEnd] = useState("");
  const [reportPage, setReportPage] = useState(1);
  const [monthlyPage, setMonthlyPage] = useState(1);
  const [stockTxPage, setStockTxPage] = useState(1);
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const [selectedYear, setSelectedYear] = useState(
  new Date().getFullYear()
);
const [stockCloseMonth, setStockCloseMonth] = useState(
  new Date().getMonth()
);

const [stockCloseYear, setStockCloseYear] = useState(
  new Date().getFullYear()
);
const [selectedTicketMonth, setSelectedTicketMonth] = useState<{
  monthIndex: number;
  monthName: string;
} | null>(null);
const [deadStockTransferMode, setDeadStockTransferMode] = useState(false);

const [destinationCantinas, setDestinationCantinas] = useState<
  DestinationCantina[]
>([]);

const [destinationId, setDestinationId] = useState("");

const [selectedDeadStock, setSelectedDeadStock] = useState<
  Record<string, number>
>({});

const [transferLoading, setTransferLoading] = useState(false);
const [transferError, setTransferError] = useState("");


  async function loadCompanyCurrency() {
  try {
    const res = await fetch("/api/company/currency", {
      cache: "no-store",
    });

    const data = await res.json();

    if (res.ok && data.currency) {
      setCurrency(data.currency);
    }
  } catch {
    // mantém moeda padrão se falhar
  }
}


  async function loadCantina() {
    setLoading(true);

    try {
      const res = await fetch(`/api/cantinas/${id}`);
      const data = await res.json();

      if (res.ok) {
        setCantina(data.cantina);
      }
    } finally {
      setLoading(false);
    }
  }
  async function openDeadStockTransferMode() {
  setTransferError("");
  setSelectedDeadStock({});
  setDestinationId("");

  try {
    const res = await fetch("/api/cantinas", {
      cache: "no-store",
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(
        data.message || "Não foi possível carregar as cantinas."
      );
    }

    const destinations = (data.cantinas || []).filter(
      (item: DestinationCantina) =>
        item.status === "ACTIVE" && item.id !== id
    );

    setDestinationCantinas(destinations);

    if (destinations.length > 0) {
      setDestinationId(destinations[0].id);
    }

    if (destinations.length === 0) {
      setTransferError("Não existem outras cantinas ativas para receber o stock.");
    }

    setDeadStockTransferMode(true);
  } catch (error) {
    setTransferError(
      error instanceof Error
        ? error.message
        : "Erro ao carregar as cantinas."
    );

    setDeadStockTransferMode(true);
  }
}

async function submitDeadStockTransfer() {
  const selectedItems = deadStock
    .filter((line) => selectedDeadStock[line.productId] !== undefined)
    .map((line) => ({
      productId: line.productId,
      quantity: selectedDeadStock[line.productId],
      available: Number(line.quantity || 0),
    }));

  if (selectedItems.length === 0) {
    setTransferError("Seleciona pelo menos um produto.");
    return;
  }

  if (!destinationId) {
    setTransferError("Seleciona uma cantina de destino.");
    return;
  }

  const invalidItem = selectedItems.find(
    (item) =>
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > item.available
  );

  if (invalidItem) {
    setTransferError(
      "Verifica as quantidades: devem ser inteiras e não podem ultrapassar o stock disponível."
    );
    return;
  }

  setTransferLoading(true);
  setTransferError("");

  try {
    const res = await fetch(
      "/api/stock/transfers-between-cantinas",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sourceId: id,
          destinationId,
          notes: "Transferência de stock parado.",
          items: selectedItems.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
          })),
        }),
      }
    );

    const data = await res.json();

    if (!res.ok) {
      throw new Error(
        data.message || "Não foi possível realizar a transferência."
      );
    }

    setDeadStockTransferMode(false);
    setSelectedDeadStock({});
    setDestinationId("");
    setTransferError("");

    await loadCantina();
  } catch (error) {
    setTransferError(
      error instanceof Error
        ? error.message
        : "Erro ao realizar a transferência."
    );
  } finally {
    setTransferLoading(false);
  }
}

 useEffect(() => {
  const timeout = setTimeout(() => {
    void loadCantina();
    void loadCompanyCurrency();
  }, 0);

  return () => clearTimeout(timeout);
}, []);

  function locale() {
    if (lang === "fr") return "fr-FR";
    if (lang === "en") return "en-GB";
    return "pt-PT";
  }

  function formatMoney(value: string | number) {
  const amount = Number(value || 0);

  const locale =
    lang === "fr" ? "fr-FR" : lang === "en" ? "en-GB" : "pt-PT";

  if (currency === "AOA") {
    return `${new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Number.isFinite(amount) ? amount : 0)} Kz`;
  }

  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

  const sales = cantina?.sales || [];
  const costs = cantina?.costs || [];
  const employees = cantina?.employees || [];
  const stocks = cantina?.cantinaStocks || [];
  const deadStock = stocks
  .filter(
    (stock) =>
      Number(stock.quantity || 0) > 0 &&
      stock.isDeadStock === true
  )
  .sort(
    (a, b) =>
      Number(b.daysWithoutSale || 0) -
      Number(a.daysWithoutSale || 0)
  );
  const stockWithTransfers = useMemo(() => {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  return stocks.map((line) => {
    const productTransfers = (cantina?.stockMovements || []).filter(
      (movement) =>
        movement.type === "TRANSFER_IN" &&
        movement.productId === line.productId
    );

    const totalTransferred = productTransfers.reduce(
      (sum, movement) => sum + Number(movement.quantity || 0),
      0
    );

    const transferredThisMonth = productTransfers
      .filter((movement) => {
        const movementDate = new Date(movement.createdAt);

        return (
          movementDate.getFullYear() === currentYear &&
          movementDate.getMonth() === currentMonth
        );
      })
      .reduce(
        (sum, movement) => sum + Number(movement.quantity || 0),
        0
      );

    return {
      ...line,
      totalTransferred,
      transferredThisMonth,
      remainingQuantity: Number(line.quantity || 0),
    };
  });
}, [cantina, stocks]);

const stockProductsTotalPages = Math.max(
  1,
  Math.ceil(
    stockWithTransfers.length / STOCK_PRODUCTS_PER_PAGE
  )
);

const paginatedStockProducts = stockWithTransfers.slice(
  (stockProductsPage - 1) * STOCK_PRODUCTS_PER_PAGE,
  stockProductsPage * STOCK_PRODUCTS_PER_PAGE
);
  

  const totalSales = sales.reduce(
    (sum, sale) => sum + Number(sale.totalAmount || 0),
    0
  );

  const totalCosts = costs.reduce(
    (sum, cost) => sum + Number(cost.amount || 0),
    0
  );

  const estimatedProfit = totalSales - totalCosts;

  const topProducts = useMemo(() => {
    const map = new Map<
      string,
      { name: string; quantity: number; total: number }
    >();

    sales.forEach((sale) => {
      sale.items?.forEach((item) => {
        const name = item.product?.name || t("unknownProduct");
        const current = map.get(name) || { name, quantity: 0, total: 0 };

        current.quantity += item.quantity || 0;
        current.total += Number(item.totalPrice || 0);

        map.set(name, current);
      });
    });

    return Array.from(map.values())
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);
  }, [sales, lang]);

  const rankedTopProducts = useMemo(() => {
  const map = new Map<
    string,
    {
      productId: string;
      name: string;
      quantity: number;
      total: number;
      profit: number;
    }
  >();

  sales.forEach((sale) => {
    const saleSubtotal = Number(
      sale.subtotal || 0
    );

    const saleTotal = Number(
      sale.totalAmount || 0
    );

    const taxAmount = Number(
      sale.taxAmount || 0
    );

    /*
     * Receita real dos produtos depois do desconto.
     *
     * Exemplo:
     * subtotal = 2 000
     * total = 1 500
     *
     * factor = 0.75
     *
     * Cada item recebe proporcionalmente
     * 75% da sua receita bruta.
     */
    const netProductTotal =
      Math.max(0, saleTotal - taxAmount);

    const revenueFactor =
      saleSubtotal > 0
        ? Math.max(
            0,
            Math.min(
              1,
              netProductTotal / saleSubtotal
            )
          )
        : 1;

    sale.items?.forEach((item) => {
      const productId =
        item.product?.id ||
        item.id;

      const name =
        item.product?.name ||
        t("unknownProduct");

      const quantity =
        Number(item.quantity || 0);

      const grossRevenue =
        Number(item.totalPrice || 0);

      /*
       * Receita efetiva do item depois
       * do desconto proporcional.
       */
      const revenue =
        grossRevenue * revenueFactor;

      /*
       * Custo FIFO efetivamente usado
       * naquela venda.
       */
      const fifoCost =
        Number(item.unitCost || 0) *
        quantity;

      const profit =
        revenue - fifoCost;

      const current =
        map.get(productId) || {
          productId,
          name,
          quantity: 0,
          total: 0,
          profit: 0,
        };

      current.quantity += quantity;
      current.total += revenue;
      current.profit += profit;

      map.set(productId, current);
    });
  });

  const rows = Array.from(
    map.values()
  );

  const maxQuantity = Math.max(
    0,
    ...rows.map(
      (row) => row.quantity
    )
  );

  const maxProfit = Math.max(
    0,
    ...rows.map(
      (row) =>
        Math.max(0, row.profit)
    )
  );

  const ranked: TopProductRow[] =
    rows.map((row) => {
      const quantityScore =
        maxQuantity > 0
          ? row.quantity /
            maxQuantity
          : 0;

      const profitScore =
        maxProfit > 0
          ? Math.max(
              0,
              row.profit
            ) / maxProfit
          : 0;

      /*
       * Ranking equilibrado:
       *
       * 50% quantidade
       * 50% lucro
       */
      const score =
        quantityScore * 0.5 +
        profitScore * 0.5;

      const margin =
        row.total > 0
          ? (row.profit /
              row.total) *
            100
          : 0;

      return {
        ...row,
        margin,
        score,
      };
    });

  ranked.sort((a, b) => {
    if (
      topProductsSort === "quantity"
    ) {
      return (
        b.quantity - a.quantity ||
        b.profit - a.profit
      );
    }

    if (
      topProductsSort === "profit"
    ) {
      return (
        b.profit - a.profit ||
        b.quantity - a.quantity
      );
    }

    /*
     * Equilíbrio quantidade + lucro.
     */
    return (
      b.score - a.score ||
      b.profit - a.profit ||
      b.quantity - a.quantity
    );
  });

  return ranked.slice(
    0,
    TOP_PRODUCTS_LIMIT
  );
}, [
  sales,
  topProductsSort,
  lang,
]);
const topProductsTotalPages =
  Math.max(
    1,
    Math.ceil(
      rankedTopProducts.length /
        TOP_PRODUCTS_PER_PAGE
    )
  );

const paginatedTopProducts =
  rankedTopProducts.slice(
    (topProductsPage - 1) *
      TOP_PRODUCTS_PER_PAGE,

    topProductsPage *
      TOP_PRODUCTS_PER_PAGE
  );

  const reportSales = useMemo(() => {
    if (!reportStart || !reportEnd) return [];

    return sales.filter((sale) => {
      const saleDay = sale.createdAt.slice(0, 10);
      return saleDay >= reportStart && saleDay <= reportEnd;
    });
  }, [sales, reportStart, reportEnd]);

  const reportTotalPages = Math.max(
    1,
    Math.ceil(reportSales.length / REPORT_ITEMS_PER_PAGE)
  );

  const paginatedReportSales = reportSales.slice(
    (reportPage - 1) * REPORT_ITEMS_PER_PAGE,
    reportPage * REPORT_ITEMS_PER_PAGE
  );

  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth();
  const availableYears = useMemo(() => {
  const years = Array.from(
    new Set(
      sales.map((sale) =>
        new Date(sale.createdAt).getFullYear()
      )
    )
  );

  if (!years.includes(currentYear)) {
    years.push(currentYear);
  }

  return years.sort((a, b) => b - a);
}, [sales, currentYear]);
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const visibleDays = dailyPage === 1 ? days.slice(0, 16) : days.slice(16);

const monthlyRows = Array.from({ length: 12 }, (_, index) => {
  // Vendas exclusivamente do mês e ANO selecionado
  const monthSales = sales.filter((sale) => {
    const saleDate = new Date(sale.createdAt);

    return (
      saleDate.getFullYear() === selectedYear &&
      saleDate.getMonth() === index
    );
  });

  /*
   * TOTAL VENDIDO NO MÊS
   */
  const total = monthSales.reduce(
    (sum, sale) =>
      sum + Number(sale.totalAmount || 0),
    0
  );

  /*
   * AGRUPAMENTO DIÁRIO
   */
  const dailyTotals = new Map<number, number>();

  monthSales.forEach((sale) => {
    const saleDate = new Date(sale.createdAt);
    const day = saleDate.getDate();

    dailyTotals.set(
      day,
      (dailyTotals.get(day) || 0) +
        Number(sale.totalAmount || 0)
    );
  });

  const dailyValues = Array.from(
    dailyTotals.values()
  );

  /*
   * MELHOR DIA
   */
  const max =
    dailyValues.length > 0
      ? Math.max(...dailyValues)
      : 0;

  /*
   * PIOR DIA COM VENDAS
   */
  const min =
    dailyValues.length > 0
      ? Math.min(...dailyValues)
      : 0;

  /*
   * MÉDIA DIÁRIA
   */
  const average =
    dailyValues.length > 0
      ? total / dailyValues.length
      : 0;

  /*
   * TICKET MÉDIO
   *
   * Total faturado / número de vendas
   */
  const ticket =
    monthSales.length > 0
      ? total / monthSales.length
      : 0;

  /*
   * MÊS ANTERIOR
   */
  let previousYear = selectedYear;
  let previousMonth = index - 1;

  if (previousMonth < 0) {
    previousMonth = 11;
    previousYear = selectedYear - 1;
  }

  const previousMonthSales = sales.filter(
    (sale) => {
      const saleDate = new Date(
        sale.createdAt
      );

      return (
        saleDate.getFullYear() ===
          previousYear &&
        saleDate.getMonth() ===
          previousMonth
      );
    }
  );

  const previousMonthTotal =
    previousMonthSales.reduce(
      (sum, sale) =>
        sum +
        Number(sale.totalAmount || 0),
      0
    );

  /*
   * CRESCIMENTO
   */
  let growth = 0;

  if (previousMonthTotal > 0) {
    growth =
      ((total - previousMonthTotal) /
        previousMonthTotal) *
      100;
  }

  return {
    monthIndex: index,

    month: new Date(
      selectedYear,
      index
    ).toLocaleString(locale(), {
      month: "long",
    }),

    total,
    max,
    min,
    average,

    salesCount:
      monthSales.length,

    ticket,

    growth:
      Number(growth.toFixed(2)),
  };
});

  const monthlyTotalPages = Math.max(
    1,
    Math.ceil(monthlyRows.length / MONTH_ITEMS_PER_PAGE)
  );

  const paginatedMonthlyRows = monthlyRows.slice(
    (monthlyPage - 1) * MONTH_ITEMS_PER_PAGE,
    monthlyPage * MONTH_ITEMS_PER_PAGE
  );
const ticketDistribution = useMemo(() => {
  if (!selectedTicketMonth) {
    return [];
  }

  const monthSales = sales.filter((sale) => {
    const saleDate = new Date(sale.createdAt);

    return (
      saleDate.getFullYear() === selectedYear &&
      saleDate.getMonth() ===
        selectedTicketMonth.monthIndex
    );
  });

  const totalTickets = monthSales.length;

  const ranges = [
    {
      name: `< 1.000 ${currency === "AOA" ? "Kz" : currency}`,
      count: 0,
      color: "#EF4444",
    },
    {
      name: `1.000 – 2.500 ${currency === "AOA" ? "Kz" : currency}`,
      count: 0,
      color: "#F59E0B",
    },
    {
      name: `2.500 – 5.000 ${currency === "AOA" ? "Kz" : currency}`,
      count: 0,
      color: "#3B82F6",
    },
    {
      name: `> 5.000 ${currency === "AOA" ? "Kz" : currency}`,
      count: 0,
      color: "#16A34A",
    },
  ];

  monthSales.forEach((sale) => {
    const value = Number(
      sale.totalAmount || 0
    );

    if (value < 1000) {
      ranges[0].count++;
    } else if (value < 2500) {
      ranges[1].count++;
    } else if (value <= 5000) {
      ranges[2].count++;
    } else {
      ranges[3].count++;
    }
  });

  return ranges.map((range) => ({
    ...range,

    percentage:
      totalTickets > 0
        ? (range.count / totalTickets) * 100
        : 0,
  }));
}, [
  sales,
  selectedTicketMonth,
  selectedYear,
  currency,
]);
  const stockTransactions = useMemo(() => {
    return (cantina?.stockMovements || []).map((movement) => {
      const date = new Date(movement.createdAt);

      return {
        id: movement.id,
        date: date.toISOString().slice(0, 10),
        hour: date.toLocaleTimeString(locale(), {
          hour: "2-digit",
          minute: "2-digit",
        }),
        product: movement.product?.name || t("unknownProduct"),
        code: movement.product?.internalCode || "-",
        type: movement.type,
        quantity: movement.quantity,
        reason: movement.reason || "-",
        user: movement.user?.name || movement.user?.identifier || "-",
      };
    });
  }, [cantina, lang]);

  const stockTxTotalPages = Math.max(
    1,
    Math.ceil(stockTransactions.length / STOCK_TX_PER_PAGE)
  );

  const paginatedStockTransactions = stockTransactions.slice(
    (stockTxPage - 1) * STOCK_TX_PER_PAGE,
    stockTxPage * STOCK_TX_PER_PAGE
  );

  function isStockIn(type: string) {
    return ["PURCHASE_IN", "TRANSFER_IN", "ADJUSTMENT_IN", "RETURN"].includes(
      type
    );
  }

  function getMovementLabel(type: string) {
    return isStockIn(type) ? t("stockIn") : t("stockOut");
  }
  function getStockMonthlyCloseRows(
  year: number,
  month: number
) {
  if (!cantina) return [];

  const movements = cantina.stockMovements || [];

  return stocks
    .map((stock) => {
      const productId = stock.productId;

      // ======================================================
      // TOTAL TRANSFERIDO NO MÊS ESCOLHIDO
      // ======================================================

      const transferredInMonth = movements
        .filter((movement) => {
          if (
            movement.type !== "TRANSFER_IN" ||
            movement.productId !== productId
          ) {
            return false;
          }

          const movementDate = new Date(
            movement.createdAt
          );

          return (
            movementDate.getFullYear() === year &&
            movementDate.getMonth() === month
          );
        })
        .reduce(
          (sum, movement) =>
            sum + Number(movement.quantity || 0),
          0
        );

      // ======================================================
      // STOCK QUE EXISTIA NO FINAL DO MÊS
      // ======================================================
      //
      // Começamos pelo stock atual.
      // Depois desfazemos todos os movimentos feitos
      // depois do mês escolhido.
      // ======================================================

      let remainingAtMonthEnd = Number(
        stock.quantity || 0
      );

      movements
        .filter(
          (movement) =>
            movement.productId === productId
        )
        .forEach((movement) => {
          const movementDate = new Date(
            movement.createdAt
          );

          const isAfterSelectedMonth =
            movementDate.getFullYear() > year ||
            (
              movementDate.getFullYear() === year &&
              movementDate.getMonth() > month
            );

          if (!isAfterSelectedMonth) {
            return;
          }

          const quantity = Number(
            movement.quantity || 0
          );

          // Se depois daquele mês entrou stock,
          // retiramos essa entrada para voltar no tempo.
          if (
            [
              "PURCHASE_IN",
              "TRANSFER_IN",
              "ADJUSTMENT_IN",
              "RETURN",
            ].includes(movement.type)
          ) {
            remainingAtMonthEnd -= quantity;
          }

          // Se depois daquele mês saiu stock,
          // devolvemos essa saída para voltar no tempo.
          if (
            [
              "TRANSFER_OUT",
              "SALE_OUT",
              "ADJUSTMENT_OUT",
              "LOSS",
            ].includes(movement.type)
          ) {
            remainingAtMonthEnd += quantity;
          }
        });

      return {
        productId,
        productName:
          stock.product?.name ||
          t("unknownProduct"),
        transferredInMonth,
        remainingAtMonthEnd,
      };
    })
    .filter(
      (row) =>
        row.transferredInMonth > 0 ||
        row.remainingAtMonthEnd > 0
    )
    .sort((a, b) =>
      a.productName.localeCompare(
        b.productName
      )
    );
}


function downloadStockMonthlyClose() {
  if (!cantina) return;

  const rows = getStockMonthlyCloseRows(
    stockCloseYear,
    stockCloseMonth
  );

  const monthName = new Date(
    stockCloseYear,
    stockCloseMonth,
    1
  ).toLocaleString(locale(), {
    month: "long",
  });

  const now = new Date();

  const isCurrentMonth =
    now.getFullYear() === stockCloseYear &&
    now.getMonth() === stockCloseMonth;

  const doc = new jsPDF(
    "landscape",
    "mm",
    "a4"
  );

  doc.setFontSize(18);

  doc.text(
    `${
      isCurrentMonth
        ? "Fecho provisório de stock"
        : "Fecho mensal de stock"
    } - ${cantina.name}`,
    14,
    16
  );

  doc.setFontSize(10);

  doc.text(
    `${t("cantina")}: ${cantina.name} (${cantina.code})`,
    14,
    25
  );

  doc.text(
    `${t("location")}: ${
      cantina.location || "-"
    }`,
    14,
    31
  );

  doc.text(
    `${t("month")}: ${monthName} ${stockCloseYear}`,
    14,
    37
  );

  if (isCurrentMonth) {
    doc.text(
      "Documento provisório: o mês ainda está em curso.",
      14,
      43
    );
  }

  autoTable(doc, {
    startY: isCurrentMonth ? 50 : 46,

    head: [
      [
        t("product"),
        `Transferido em ${monthName}`,
        `Restante no fim de ${monthName}`,
      ],
    ],

    body: rows.map((row) => [
      row.productName,
      String(row.transferredInMonth),
      String(row.remainingAtMonthEnd),
    ]),

    styles: {
      fontSize: 9,
      cellPadding: 3,
    },

    headStyles: {
      fillColor: [18, 58, 92],
      textColor: 255,
    },

    columnStyles: {
      1: {
        halign: "right",
      },
      2: {
        halign: "right",
      },
    },
  });

  doc.save(
    `fecho-stock-${cantina.code}-${monthName}-${stockCloseYear}.pdf`
      .toLowerCase()
      .replaceAll(" ", "-")
  );
}
   function downloadMonthlyReport(month: string) {
    const monthIndex = monthlyRows.findIndex((row) => row.month === month);

    if (monthIndex === -1 || !cantina) return;

    const doc = buildMonthlyReportPdf({
      cantina: {
        name: cantina.name,
        code: cantina.code,
        location: cantina.location,
      },
      sales,
      costs,
      employees,
      deadStock,
      year: selectedYear,
      monthIndex,
      currency,
      locale: locale(),
    });

    doc.save(
      `relatorio-${cantina.code}-${month}-${selectedYear}.pdf`
        .toLowerCase()
        .replaceAll(" ", "-")
    );
  }
  if (loading) {
    return (
      <div className="bg-white rounded-[20px] p-8 shadow-sm">
        {t("loadingCantinaDetails")}
      </div>
    );
  }

  if (!cantina) {
    return (
      <div className="bg-white rounded-[20px] p-8 shadow-sm">
        {t("cantinaNotFound")}
      </div>
    );
  }return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <button
          onClick={() => router.push("/cantinas")}
          className="flex items-center gap-2 text-sm text-slate-600 hover:text-[#123A5C]"
        >
          <ArrowLeft size={17} />
          {t("backToCantinas")}
        </button>

        <div className="flex flex-wrap gap-2">
          <ActionButton
            active={viewMode === "overview"}
            onClick={() => setViewMode("overview")}
            title={t("overview")}
            icon={<Store size={15} />}
          />
          <ActionButton
            active={viewMode === "daily"}
            onClick={() => setViewMode("daily")}
            title={t("dailyTracking")}
            icon={<CalendarDays size={15} />}
          />
          <ActionButton
            active={viewMode === "monthly"}
            onClick={() => setViewMode("monthly")}
            title={t("monthlyTracking")}
            icon={<FileText size={15} />}
          />
          <ActionButton
            active={viewMode === "report"}
            onClick={() => setViewMode("report")}
            title={t("report")}
            icon={<ReceiptText size={15} />}
          />
        </div>
      </div>

      <div className="bg-white rounded-[20px] p-4 shadow-sm flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-[16px] bg-[#123A5C]/10 flex items-center justify-center">
            <Store className="text-[#123A5C]" size={26} />
          </div>

          <div>
            <h1 className="text-xl font-bold text-slate-800">{cantina.name}</h1>
            <p className="text-xs text-slate-500">
              {t("code")} {cantina.code} ·{" "}
              {cantina.location || t("noLocation")}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {t("identifier")}: {cantina.user?.identifier || "-"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setStockTransactionsOpen(true)}
            className="inline-flex items-center gap-2 rounded-[14px] bg-[#123A5C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B2540]"
          >
            <Layers size={15} />
            {t("stockTransactions")}
          </button>

          <span
            className={`px-3 py-2 rounded-full text-xs font-semibold ${
              cantina.status === "ACTIVE"
                ? "bg-green-50 text-green-700"
                : "bg-red-50 text-red-600"
            }`}
          >
            {cantina.status === "ACTIVE" ? t("active") : t("inactive")}
          </span>
        </div>
      </div>

      {viewMode === "overview" && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2">
            <SmallCard
              icon={<ShoppingCart size={20} />}
              title={t("sales")}
              value={cantina._count?.sales || 0}
            />
            <SmallCard
              icon={<Users size={20} />}
              title={t("hr")}
              value={cantina._count?.employees || 0}
            />
            <SmallCard
              icon={<Wallet size={20} />}
              title={t("costs")}
              value={cantina._count?.costs || 0}
            />
            <button
                type="button"
                onClick={() => {
                  setStockProductsPage(1);
                  setStockProductsOpen(true);
                }}
                className="text-left"
              >
                <SmallCard
                  icon={<Boxes size={20} />}
                  title={t("stock")}
                  value={cantina._count?.cantinaStocks || 0}
                />
          </button>
            <SmallCard
              icon={<TrendingUp size={20} />}
              title={t("totalSold")}
              value={formatMoney(totalSales)}
            />
            <SmallCard
              icon={<PackageCheck size={20} />}
              title={t("estimatedProfit")}
              value={formatMoney(estimatedProfit)}
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            <CompactPanel
                  title={t("top5Products")}
                  icon={<TrendingUp size={16} />}
                  onTitleClick={() => {
                    setTopProductsPage(1);
                    setTopProductsSort("balanced");
                    setTopProductsOpen(true);
                  }}
                >
              {topProducts.length === 0 ? (
                <Empty
                  icon={<PackageSearch size={34} />}
                  text={t("noProductSoldYet")}
                />
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="text-slate-500">
                    <tr>
                      <th className="py-2">{t("product")}</th>
                      <th>{t("qty")}</th>
                      <th>{t("total")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {topProducts.map((product) => (
                      <tr key={product.name}>
                        <td className="py-2 font-medium">{product.name}</td>
                        <td>{product.quantity}</td>
                        <td>{formatMoney(product.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CompactPanel>

            <div className="bg-white rounded-[18px] p-4 shadow-sm min-h-[165px]">
  <div className="flex items-center justify-between gap-3 mb-3">
    <button
      type="button"
      onClick={() => setDeadStockOpen(true)}
      className="flex items-center gap-2 group"
    >
      <div className="text-red-600">
        <Boxes size={16} />
      </div>

      <h2 className="text-sm font-bold text-red-600 group-hover:underline">
        {t("deadStock")}
      </h2>
    </button>

    {deadStock.length > 0 && (
      <span className="inline-flex min-w-[28px] h-7 items-center justify-center rounded-full bg-red-50 px-2 text-xs font-black text-red-600">
        {deadStock.length}
      </span>
    )}
  </div>

  {deadStock.length === 0 ? (
    <div className="rounded-[16px] bg-green-50 p-5 text-center text-green-700 flex flex-col items-center gap-2 text-sm">
      <PackageCheck size={30} />

      <p>
        {t("noDeadStock")}
      </p>
    </div>
  ) : (
    <table className="w-full text-left text-xs">
      <thead className="text-slate-500">
        <tr>
          <th className="py-2">
            {t("product")}
          </th>

          <th>
            {t("qty")}
          </th>

          <th className="text-right">
            {t("daysWithoutSale")}
          </th>
        </tr>
      </thead>

      <tbody className="divide-y">
        {deadStock.slice(0, 5).map((line) => (
          <tr key={line.id}>
            <td className="py-2 font-medium">
              {line.product?.name ||
                t("unknownProduct")}
            </td>

            <td>
              {line.quantity}
            </td>

            <td className="text-right font-bold text-red-600">
              {line.daysWithoutSale || 0}{" "}
              {t("days")}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )}
</div>

            <CompactPanel title={t("costs")} icon={<Wallet size={16} />}>
              {costs.length === 0 ? (
                <Empty icon={<Wallet size={34} />} text={t("noCostRecorded")} />
              ) : (
                <table className="w-full text-left text-xs">
                  <tbody className="divide-y">
                    {costs.slice(0, 5).map((cost) => (
                      <tr key={cost.id}>
                        <td className="py-2">{cost.description || t("cost")}</td>
                        <td>{cost.costDate.slice(0, 10)}</td>
                        <td className="font-semibold">{formatMoney(cost.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CompactPanel>

            <CompactPanel title={t("hr")} icon={<Users size={16} />}>
              {employees.length === 0 ? (
                <Empty
                  icon={<Users size={34} />}
                  text={t("noEmployeeLinked")}
                />
              ) : (
                <table className="w-full text-left text-xs">
                  <tbody className="divide-y">
                    {employees.slice(0, 5).map((employee) => (
                      <tr key={employee.id}>
                        <td className="py-2 font-medium">{employee.fullName}</td>
                        <td>{employee.role}</td>
                        <td>{formatMoney(employee.salary)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CompactPanel>
          </div>
        </>
      )}

      {viewMode === "report" && (
        <FullPanel
          title={t("salesReportByInterval")}
          icon={<ReceiptText size={18} />}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
            <div>
              <label className="text-xs text-slate-500">
                {t("startDate")}
              </label>
              <input
                type="date"
                value={reportStart}
                onChange={(e) => {
                  setReportStart(e.target.value);
                  setReportPage(1);
                }}
                className="mt-1 w-full border rounded-[14px] px-4 py-3 text-sm"
              />
            </div>

            <div>
              <label className="text-xs text-slate-500">
                {t("endDate")}
              </label>
              <input
                type="date"
                value={reportEnd}
                onChange={(e) => {
                  setReportEnd(e.target.value);
                  setReportPage(1);
                }}
                className="mt-1 w-full border rounded-[14px] px-4 py-3 text-sm"
              />
            </div>
          </div>

          {reportSales.length === 0 ? (
            <Empty
              icon={<ReceiptText size={42} />}
              text={t("noSaleFoundInPeriod")}
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-[18px] border">
                <table className="w-full min-w-[800px] text-left text-sm">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-4 py-3">{t("hour")}</th>
                      <th className="px-4 py-3">{t("saleNumber")}</th>
                      <th className="px-4 py-3">{t("method")}</th>
                      <th className="px-4 py-3">{t("total")}</th>
                      <th className="px-4 py-3">{t("items")}</th>
                      <th className="px-4 py-3">{t("details")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {paginatedReportSales.map((sale) => (
                      <tr key={sale.id}>
                        <td className="px-4 py-3">
                          {new Date(sale.createdAt).toLocaleTimeString(locale())}
                        </td>
                        <td className="px-4 py-3">{sale.saleNumber}</td>
                        <td className="px-4 py-3">{sale.paymentMethod}</td>
                        <td className="px-4 py-3 font-semibold">
                          {formatMoney(sale.totalAmount)}
                        </td>
                        <td className="px-4 py-3">{sale.items?.length || 0}</td>
                        <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setSelectedSale(sale)}
                          className="rounded-xl bg-[#123A5C] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0B2540]"
                        >
                          {t("view")}
                        </button>
                      </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <Pagination
                page={reportPage}
                totalPages={reportTotalPages}
                t={t}
                onPrev={() => setReportPage((p) => Math.max(1, p - 1))}
                onNext={() =>
                  setReportPage((p) => Math.min(reportTotalPages, p + 1))
                }
              />
            </>
          )}
        </FullPanel>
      )}

      {viewMode === "daily" && (
        <FullPanel
          title={`${t("dailyTracking")} — ${new Date().toLocaleString(locale(), {
            month: "long",
          })}`}
          icon={<CalendarDays size={18} />}
        >
          <div className="flex gap-2 mb-4">
            <button
              onClick={() => setDailyPage(1)}
              className={`px-4 py-2 rounded-xl text-sm ${
                dailyPage === 1 ? "bg-[#123A5C] text-white" : "bg-slate-100"
              }`}
            >
              {t("days")} 1–16
            </button>
            <button
              onClick={() => setDailyPage(2)}
              className={`px-4 py-2 rounded-xl text-sm ${
                dailyPage === 2 ? "bg-[#123A5C] text-white" : "bg-slate-100"
              }`}
            >
              {t("days")} 17–{daysInMonth}
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
            {visibleDays.map((day) => {
              const daySales = sales.filter((sale) => {
              const saleDate = new Date(sale.createdAt);

                return (
                  saleDate.getFullYear() === currentYear &&
                  saleDate.getMonth() === currentMonth &&
                  saleDate.getDate() === day
                );
              });
              const total = daySales.reduce(
                (sum, sale) => sum + Number(sale.totalAmount || 0),
                0
              );

              return (
                <div
                  key={day}
                  className="border rounded-[18px] p-3 hover:border-[#123A5C]"
                >
                  <p className="font-bold text-slate-800">
                    {t("day")} {day}
                  </p>
                  <p className="text-xs text-slate-500">
                    {daySales.length} {t("sales")}
                  </p>
                  <p className="text-sm font-semibold mt-2">
                    {formatMoney(total)}
                  </p>
                </div>
              );
            })}
          </div>
        </FullPanel>
      )}

      {viewMode === "monthly" && (
        <FullPanel
          title={`${t("monthlyTracking")} — ${selectedYear}`}
          icon={<FileText size={18} />}
        >
        <div className="flex justify-end mb-4">
  <select
    value={selectedYear}
    onChange={(e) => {
      setSelectedYear(Number(e.target.value));
      setMonthlyPage(1);
    }}
    className="rounded-[12px] border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-[#123A5C] outline-none focus:border-[#123A5C]"
  >
    {availableYears.map((year) => (
      <option
        key={year}
        value={year}
      >
        {year}
      </option>
    ))}
  </select>
</div>
          <div className="overflow-x-auto rounded-[18px] border">
            <table className="w-full min-w-[900px] text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-4 py-3">{t("month")}</th>
                  <th className="px-4 py-3">{t("total")}</th>
                  <th className="px-4 py-3">{t("max")}</th>
                  <th className="px-4 py-3">{t("min")}</th>
                  <th className="px-4 py-3">{t("average")}</th>
                  <th className="px-4 py-3">{t("numberOfSales")}</th>
                  <th className="px-4 py-3">{t("ticket")}</th>
                  <th className="px-4 py-3">{t("growth")}</th>
                  <th className="px-4 py-3">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {paginatedMonthlyRows.map((row) => (
                  <tr key={row.month}>
                    <td className="px-4 py-2 font-semibold capitalize">
                      {row.month}
                    </td>
                    <td className="px-4 py-2">{formatMoney(row.total)}</td>
                    <td className="px-4 py-2">{formatMoney(row.max)}</td>
                    <td className="px-4 py-2">{formatMoney(row.min)}</td>
                    <td className="px-4 py-2">{formatMoney(row.average)}</td>
                    <td className="px-4 py-2">{row.salesCount}</td>
                    <td className="px-4 py-2">
                      {row.salesCount > 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedTicketMonth({
                              monthIndex: row.monthIndex,
                              monthName: row.month,
                            })
                          }
                          className="font-bold text-[#123A5C] hover:underline"
                          title={t("viewTicketDistribution")}
                        >
                          {formatMoney(row.ticket)}
                        </button>
                      ) : (
                        formatMoney(0)
                      )}
                    </td>

                    <td
                        className={`px-4 py-2 font-semibold ${
                        row.growth > 0
                       ? "text-green-600"
                        : row.growth < 0
                        ? "text-red-600"
                          : "text-slate-500"
                      }`}
                    >
                      {row.growth > 0 ? "+" : ""}
                      {row.growth.toFixed(2)}%
                    </td>
                    <td className="px-4 py-2">
                      <button
                        onClick={() => downloadMonthlyReport(row.month)}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#123A5C] text-white"
                      >
                        <Download size={14} />
                        PDF
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Pagination
            page={monthlyPage}
            totalPages={monthlyTotalPages}
            t={t}
            onPrev={() => setMonthlyPage((p) => Math.max(1, p - 1))}
            onNext={() =>
              setMonthlyPage((p) => Math.min(monthlyTotalPages, p + 1))
            }
          />
        </FullPanel>
      )}
      {topProductsOpen && (
  <div className="fixed left-[200px] top-[110px] right-0 bottom-0 z-40 bg-[#F4F7FA] p-5 overflow-hidden">
    <div className="h-full bg-white rounded-[24px] shadow-xl flex flex-col overflow-hidden">

      {/* CABEÇALHO */}
      <div className="flex flex-col gap-4 px-6 py-4 border-b border-slate-100 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp
              size={22}
              className="text-[#123A5C]"
            />

            <h2 className="text-2xl font-bold text-slate-800">
              {t("top100Products")}
            </h2>
          </div>

          <p className="text-sm text-slate-500 mt-1">
            {cantina.name} — {cantina.code}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTopProductsSort(
                "balanced"
              );
              setTopProductsPage(1);
            }}
            className={`rounded-[12px] px-4 py-2 text-sm font-semibold border ${
              topProductsSort ===
              "balanced"
                ? "bg-[#123A5C] text-white border-[#123A5C]"
                : "bg-white text-slate-600 border-slate-200 hover:border-[#123A5C]"
            }`}
          >
            {t("balancedRanking")}
          </button>

          <button
            type="button"
            onClick={() => {
              setTopProductsSort(
                "quantity"
              );
              setTopProductsPage(1);
            }}
            className={`rounded-[12px] px-4 py-2 text-sm font-semibold border ${
              topProductsSort ===
              "quantity"
                ? "bg-[#123A5C] text-white border-[#123A5C]"
                : "bg-white text-slate-600 border-slate-200 hover:border-[#123A5C]"
            }`}
          >
            {t("mostSold")}
          </button>

          <button
            type="button"
            onClick={() => {
              setTopProductsSort(
                "profit"
              );
              setTopProductsPage(1);
            }}
            className={`rounded-[12px] px-4 py-2 text-sm font-semibold border ${
              topProductsSort ===
              "profit"
                ? "bg-[#123A5C] text-white border-[#123A5C]"
                : "bg-white text-slate-600 border-slate-200 hover:border-[#123A5C]"
            }`}
          >
            {t("highestProfit")}
          </button>

          <button
            type="button"
            onClick={() =>
              setTopProductsOpen(false)
            }
            className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 hover:text-slate-800"
          >
            <X size={24} />
          </button>
        </div>
      </div>

    

      {/* CONTEÚDO */}
      <div className="flex-1 p-6 overflow-auto">
        {rankedTopProducts.length ===
        0 ? (
          <Empty
            icon={
              <PackageSearch
                size={46}
              />
            }
            text={t(
              "noProductSoldYet"
            )}
          />
        ) : (
          <>
            <div className="overflow-x-auto rounded-[18px] border">
              <table className="w-full min-w-[1000px] text-sm text-center">
                <thead className="bg-slate-50 text-slate-500 sticky top-0">
                  <tr>
                    <th className="px-5 py-4 text-center">
                      #
                    </th>

                    <th className="px-5 py-4 text-center">
                      {t("product")}
                    </th>

                    <th className="px-5 py-4 text-center">
                      {t("qty")}
                    </th>

                    <th className="px-5 py-4 text-center">
                      {t("total")}
                    </th>

                    <th className="px-5 py-4 text-center">
                      {t("margin")}
                    </th>

                    <th className="px-5 py-4 text-center">
                      {t("profit")}
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {paginatedTopProducts.map(
                    (product, index) => {
                      const position =
                        (topProductsPage -
                          1) *
                          TOP_PRODUCTS_PER_PAGE +
                        index +
                        1;

                      return (
                        <tr
                          key={
                            product.productId
                          }
                          className="hover:bg-slate-50"
                        >
                          <td className="px-5 py-4 font-black text-[#123A5C]">
                            {position}
                          </td>

                          <td className="px-5 py-4 font-semibold text-slate-800">
                            {
                              product.name
                            }
                          </td>

                          <td className="px-5 py-4 font-bold">
                            {
                              product.quantity
                            }
                          </td>

                          <td className="px-5 py-4">
                            {formatMoney(
                              product.total
                            )}
                          </td>

                          <td
                            className={`px-5 py-4 font-bold ${
                              product.margin <
                              0
                                ? "text-red-600"
                                : "text-[#123A5C]"
                            }`}
                          >
                            {product.margin.toFixed(
                              1
                            )}
                            %
                          </td>

                          <td
                            className={`px-5 py-4 font-black ${
                              product.profit <
                              0
                                ? "text-red-600"
                                : "text-green-700"
                            }`}
                          >
                            {formatMoney(
                              product.profit
                            )}
                          </td>
                        </tr>
                      );
                    }
                  )}
                </tbody>
              </table>
            </div>

            <Pagination
              page={topProductsPage}
              totalPages={
                topProductsTotalPages
              }
              t={t}
              onPrev={() =>
                setTopProductsPage(
                  (p) =>
                    Math.max(
                      1,
                      p - 1
                    )
                )
              }
              onNext={() =>
                setTopProductsPage(
                  (p) =>
                    Math.min(
                      topProductsTotalPages,
                      p + 1
                    )
                )
              }
            />
          </>
        )}
      </div>
    </div>
  </div>
)}

{deadStockOpen && (
  <div className="fixed left-[200px] top-[110px] right-0 bottom-0 z-40 bg-[#F4F7FA] p-5 overflow-hidden">
    <div className="h-full bg-white rounded-xl border border-[#D6E0E8] shadow-lg flex flex-col overflow-hidden text-[#17364D]">

      {/* CABEÇALHO */}
      <div className="shrink-0 flex items-center justify-between gap-3 px-6 py-3 border-b border-[#DCE4EB]">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FCE8E6] text-[#B73D35]">
            <Boxes size={19} />
          </div>

          <h2 className="truncate text-[17px] font-bold tracking-tight text-[#17364D]">
            {t("deadStock")}
          </h2>

          <div className="hidden min-w-0 border-l border-[#DCE4EB] pl-4 md:block">
            <p className="truncate text-[12px] font-semibold text-[#17364D]">
              {cantina.name}
            </p>

            <p className="mt-0.5 text-[10px] text-[#7B90A0]">
              Código: {cantina.code || "—"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">

          {!deadStockTransferMode && deadStock.length > 0 && (
            <button
              type="button"
              onClick={openDeadStockTransferMode}
              style={{ backgroundColor: "#087F68", color: "#FFFFFF" }}
              className="inline-flex h-9 shrink-0 items-center gap-2 rounded-md px-4 text-[12px] font-semibold transition hover:brightness-90"
            >
              <Boxes size={15} />
              Transferir
            </button>
          )}

          <button
            type="button"
            aria-label="Fechar"
            title="Fechar"
            onClick={() => {
              setDeadStockOpen(false);
              setDeadStockTransferMode(false);
              setSelectedDeadStock({});
              setTransferError("");
            }}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-red-600 transition hover:bg-red-50 hover:text-red-700"
          >
            <X size={21} strokeWidth={2.4} />
          </button>

        </div>
      </div>

      {/* CONTEÚDO (zona com scroll) */}
      <div className="flex-1 min-h-0 p-6 overflow-auto">

        {deadStock.length === 0 ? (
          <Empty
            icon={<PackageCheck size={46} />}
            text={t("noDeadStock")}
          />
        ) : (
          <>
            {/* MODO NORMAL */}
            {!deadStockTransferMode && (
              <>
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-[12px] font-medium text-[#667D90]">
                    <span className="font-bold text-[#17364D]">
                      {deadStock.length}
                    </span>{" "}
                    {deadStock.length === 1
                      ? t("product")
                      : t("products")}
                  </p>

                  <span className="rounded-md bg-[#FCE8E6] px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[#B73D35]">
                    ≥ 40 {t("days")}
                  </span>
                </div>

                <div className="overflow-x-auto rounded-xl border border-[#D6E0E8]">
                  <table className="w-full min-w-[750px] table-fixed border-collapse text-center">
                    <thead className="bg-[#123A5C] text-[11px] uppercase tracking-wide text-white">
                      <tr>
                        <th className="w-[32%] border-b border-r border-[#365B78] px-3 py-2 text-left">
                          {t("product")}
                        </th>

                        <th className="w-[16%] border-b border-r border-[#365B78] px-3 py-2">
                          {t("code")}
                        </th>

                        <th className="w-[12%] border-b border-r border-[#365B78] px-3 py-2">
                          {t("qty")}
                        </th>

                        <th className="w-[20%] border-b border-r border-[#365B78] px-3 py-2">
                          {t("daysWithoutSale")}
                        </th>

                        <th className="w-[20%] border-b border-[#365B78] px-3 py-2">
                          {t("lastSale")}
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {deadStock.map((line) => (
                        <tr
                          key={line.id}
                          className="text-[12px] transition-colors hover:bg-[#F8FAFC]"
                        >
                          <td className="border-b border-r border-[#DCE4EB] px-3 py-2 text-left">
                            <p className="truncate font-semibold text-[#17364D]">
                              {line.product?.name || "-"}
                            </p>
                          </td>

                          <td className="border-b border-r border-[#DCE4EB] px-3 py-2 text-[#667D90]">
                            {line.product?.internalCode || "-"}
                          </td>

                          <td className="border-b border-r border-[#DCE4EB] px-3 py-2 font-bold tabular-nums text-[#17364D]">
                            {line.quantity}
                          </td>

                          <td className="border-b border-r border-[#DCE4EB] px-3 py-2">
                            <span className="inline-block rounded-md bg-[#FCE8E6] px-2 py-0.5 font-semibold tabular-nums text-[#B73D35]">
                              {line.daysWithoutSale || 0} {t("days")}
                            </span>
                          </td>

                          <td className="border-b border-[#DCE4EB] px-3 py-2 tabular-nums text-[#667D90]">
                            {line.lastSaleAt
                              ? new Date(
                                  line.lastSaleAt
                                ).toLocaleDateString(
                                  locale()
                                )
                              : t("neverSold")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {/* MODO DE TRANSFERÊNCIA */}
            {deadStockTransferMode && (
              <>

                {/* DESTINO */}
                <div className="mb-4 max-w-md">
                  <label className="mb-1.5 block text-[12px] font-semibold text-[#17364D]">
                    Cantina de destino
                  </label>

                  <select
                    value={destinationId}
                    onChange={(e) => setDestinationId(e.target.value)}
                    disabled={destinationCantinas.length === 0}
                    className="h-9 w-full rounded-md border border-[#AFC0CD] bg-white px-3 text-[12px] font-medium text-[#17364D] outline-none focus:border-[#087F68] focus:ring-1 focus:ring-[#087F68]/20 disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    <option value="">
                      Selecionar cantina
                    </option>

                    {destinationCantinas.map((destination) => (
                      <option
                        key={destination.id}
                        value={destination.id}
                      >
                        {destination.name} — {destination.code}
                      </option>
                    ))}
                  </select>
                </div>

                {/* PRODUTOS */}
                <div className="overflow-x-auto rounded-xl border border-[#D6E0E8]">
                  <table className="w-full min-w-[850px] table-fixed border-collapse text-center">
                    <thead className="bg-[#123A5C] text-[11px] uppercase tracking-wide text-white">
                      <tr>
                        <th className="w-[10%] border-b border-r border-[#365B78] px-3 py-2">
                          Selecionar
                        </th>

                        <th className="w-[30%] border-b border-r border-[#365B78] px-3 py-2 text-left">
                          {t("product")}
                        </th>

                        <th className="w-[15%] border-b border-r border-[#365B78] px-3 py-2">
                          {t("code")}
                        </th>

                        <th className="w-[15%] border-b border-r border-[#365B78] px-3 py-2">
                          Stock parado
                        </th>

                        <th className="w-[30%] border-b border-[#365B78] px-3 py-2">
                          Quantidade a transferir
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {deadStock.map((line) => {
                        const isSelected =
                          selectedDeadStock[line.productId] !== undefined;

                        return (
                          <tr
                            key={line.id}
                            className={`text-[12px] transition-colors ${
                              isSelected
                                ? "bg-[#F0FAF6]"
                                : "hover:bg-[#F8FAFC]"
                            }`}
                          >
                            <td className="border-b border-r border-[#DCE4EB] px-3 py-2">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={(e) => {
                                  setSelectedDeadStock((previous) => {
                                    const updated = { ...previous };

                                    if (e.target.checked) {
                                      updated[line.productId] = 1;
                                    } else {
                                      delete updated[line.productId];
                                    }

                                    return updated;
                                  });
                                }}
                                className="h-4 w-4 cursor-pointer align-middle accent-[#087F68]"
                              />
                            </td>

                            <td className="border-b border-r border-[#DCE4EB] px-3 py-2 text-left">
                              <p className="truncate font-semibold text-[#17364D]">
                                {line.product?.name || "-"}
                              </p>
                            </td>

                            <td className="border-b border-r border-[#DCE4EB] px-3 py-2 text-[#667D90]">
                              {line.product?.internalCode || "-"}
                            </td>

                            <td className="border-b border-r border-[#DCE4EB] px-3 py-2 font-bold tabular-nums text-[#17364D]">
                              {line.quantity}
                            </td>

                            <td className="border-b border-[#DCE4EB] px-3 py-2">
                              {/* Largura total fixa (input + "/ qtd") para todas as linhas ficarem iguais */}
                              <div className="mx-auto flex w-[150px] items-center gap-2">
                                <input
                                  type="number"
                                  min={1}
                                  max={Number(line.quantity)}
                                  step={1}
                                  disabled={!isSelected}
                                  value={
                                    isSelected
                                      ? selectedDeadStock[line.productId]
                                      : ""
                                  }
                                  onChange={(e) => {
                                    const value =
                                      e.target.value === ""
                                        ? 0
                                        : Number(e.target.value);

                                    setSelectedDeadStock((previous) => ({
                                      ...previous,
                                      [line.productId]: value,
                                    }));
                                  }}
                                  className="h-8 w-[88px] shrink-0 rounded-md border border-[#94CAB8] bg-white px-2 text-center text-[12px] font-bold tabular-nums text-[#087F68] outline-none focus:border-[#087F68] focus:ring-1 focus:ring-[#087F68]/20 disabled:border-[#DCE4EB] disabled:bg-slate-100 disabled:font-medium disabled:text-slate-400"
                                />

                                <span className="w-[48px] shrink-0 truncate text-left text-[11px] tabular-nums text-[#7B90A0]">
                                  / {line.quantity}
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}
      </div>

      {/* RODAPÉ FIXO (fora do scroll): RESUMO + ERRO + BOTÕES */}
      {deadStock.length > 0 && deadStockTransferMode && (
        <div className="shrink-0 border-t border-[#DCE4EB] bg-white px-6 py-3">

          {/* ERRO */}
          {transferError && (
            <div className="mb-3 rounded-lg border border-red-100 bg-red-50 px-4 py-2.5 text-[12px] font-medium text-red-700">
              {transferError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">

            {/* RESUMO */}
            <div className="flex items-center gap-3">
              <div className="rounded-lg border border-[#DCE4EB] bg-[#F8FAFC] px-4 py-1.5">
                <p className="text-[10px] text-[#7B90A0]">
                  Produtos selecionados
                </p>

                <p className="text-[15px] font-bold tabular-nums text-[#17364D]">
                  {
                    Object.keys(selectedDeadStock).length
                  }
                </p>
              </div>

              <div className="rounded-lg border border-[#DCE4EB] bg-[#F8FAFC] px-4 py-1.5">
                <p className="text-[10px] text-[#7B90A0]">
                  Quantidade total
                </p>

                <p className="text-[15px] font-bold tabular-nums text-[#17364D]">
                  {Object.values(selectedDeadStock).reduce(
                    (total, quantity) => total + Number(quantity || 0),
                    0
                  )}
                </p>
              </div>
            </div>

            {/* BOTÕES */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={transferLoading}
                onClick={() => {
                  setDeadStockTransferMode(false);
                  setSelectedDeadStock({});
                  setTransferError("");
                }}
                className="h-9 rounded-md border border-[#C6D3DE] bg-white px-4 text-[12px] font-medium text-[#123A5C] transition hover:bg-[#F2F6F9] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Cancelar
              </button>

              <button
                type="button"
                onClick={submitDeadStockTransfer}
                disabled={
                  transferLoading ||
                  Object.keys(selectedDeadStock).length === 0 ||
                  !destinationId
                }
                style={{ backgroundColor: "#087F68", color: "#FFFFFF" }}
                className="inline-flex h-9 shrink-0 items-center gap-2 rounded-md px-5 text-[12px] font-semibold transition hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:brightness-100"
              >
                {transferLoading ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    A transferir...
                  </>
                ) : (
                  <>
                    <Boxes size={15} />
                    Confirmar transferência
                  </>
                )}
              </button>
            </div>

          </div>
        </div>
      )}
    </div>
  </div>
)}

      {stockProductsOpen && (
  <div className="fixed left-[200px] top-[110px] right-0 bottom-0 z-40 bg-[#F4F7FA] p-5 overflow-hidden">
    <div className="h-full bg-white rounded-[24px] shadow-xl flex flex-col overflow-hidden">

      <div className="flex flex-col gap-4 px-6 py-4 border-b border-slate-100 xl:flex-row xl:items-center xl:justify-between">

  <div>
    <h2 className="text-2xl font-bold text-slate-800">
      {t("cantinaStock")}
    </h2>

    <p className="text-sm text-slate-500 mt-1">
      {cantina.name} — {cantina.code}
    </p>
  </div>

  <div className="flex flex-wrap items-center gap-2">

    <select
      value={stockCloseMonth}
      onChange={(e) =>
        setStockCloseMonth(
          Number(e.target.value)
        )
      }
      className="rounded-[12px] border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-[#123A5C]"
    >
      {Array.from(
        { length: 12 },
        (_, index) => (
          <option
            key={index}
            value={index}
          >
            {new Date(
              stockCloseYear,
              index,
              1
            ).toLocaleString(
              locale(),
              {
                month: "long",
              }
            )}
          </option>
        )
      )}
    </select>

    <select
      value={stockCloseYear}
      onChange={(e) =>
        setStockCloseYear(
          Number(e.target.value)
        )
      }
      className="rounded-[12px] border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-[#123A5C]"
    >
      {Array.from(
        { length: 6 },
        (_, index) =>
          new Date().getFullYear() -
          index
      ).map((year) => (
        <option
          key={year}
          value={year}
        >
          {year}
        </option>
      ))}
    </select>

    <button
      type="button"
      onClick={downloadStockMonthlyClose}
      className="inline-flex items-center gap-2 rounded-[12px] bg-[#123A5C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B2540]"
    >
      <Download size={16} />
      Baixar fecho
    </button>

    <button
      type="button"
      onClick={() =>
        setStockProductsOpen(false)
      }
      className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 hover:text-slate-800"
    >
      <X size={24} />
    </button>

  </div>
</div>

      <div className="flex-1 p-6 overflow-auto">
        {stockWithTransfers.length === 0 ? (
          <Empty
            icon={<Boxes size={46} />}
            text={t("noStockProduct")}
          />
        ) : (
          <>
            <div className="overflow-x-auto rounded-[18px] border">
              <table className="w-full min-w-[850px] text-left text-sm">

                <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="px-5 py-4">
                        {t("product")}
                      </th>

                      <th className="px-5 py-4 text-right">
                        {t("totalTransferred")}
                      </th>

                      <th className="px-5 py-4 text-right">
                        {t("transferredThisMonth")}
                      </th>

                      <th className="px-5 py-4 text-right">
                        {t("remainingQuantity")}
                      </th>

                      <th className="px-5 py-4 text-right">
                        {t("daysWithoutSale")}
                      </th>
                    </tr>
                  </thead>

                <tbody className="divide-y divide-slate-100">
                  {paginatedStockProducts.map((line) => (
                    <tr
                      key={line.id}
                      className="hover:bg-slate-50"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">

                          <div className="w-9 h-9 rounded-[12px] bg-[#123A5C]/10 flex items-center justify-center">
                            <Boxes
                              size={17}
                              className="text-[#123A5C]"
                            />
                          </div>

                          <span className="font-semibold text-slate-800">
                            {line.product?.name ||
                              t("unknownProduct")}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <span className="font-bold text-[#123A5C]">
                          {line.totalTransferred}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right">
                        <span className="inline-flex min-w-[70px] justify-center rounded-full bg-blue-50 px-3 py-1.5 text-sm font-bold text-blue-700">
                          {line.transferredThisMonth}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right">
                        <span
                          className={`inline-flex min-w-[70px] justify-center rounded-full px-3 py-1.5 text-sm font-bold ${
                            line.remainingQuantity > 0
                              ? "bg-green-50 text-green-700"
                              : "bg-red-50 text-red-600"
                          }`}
                        >
                          {line.remainingQuantity}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right">
                        {line.remainingQuantity <= 0 ? (
                          <span className="text-slate-400">
                            -
                          </span>
                        ) : (
                          <span
                            className={`inline-flex min-w-[85px] justify-center rounded-full px-3 py-1.5 text-sm font-bold ${
                              Number(line.daysWithoutSale || 0) >= 40
                                ? "bg-red-50 text-red-700"
                                : Number(line.daysWithoutSale || 0) >= 30
                                ? "bg-amber-50 text-amber-700"
                                : "bg-slate-50 text-slate-600"
                            }`}
                          >
                            {Number(line.daysWithoutSale || 0)}{" "}
                            {t("days")}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>

              </table>
            </div>

            <Pagination
              page={stockProductsPage}
              totalPages={stockProductsTotalPages}
              t={t}
              onPrev={() =>
                setStockProductsPage((page) =>
                  Math.max(1, page - 1)
                )
              }
              onNext={() =>
                setStockProductsPage((page) =>
                  Math.min(
                    stockProductsTotalPages,
                    page + 1
                  )
                )
              }
            />
          </>
        )}
      </div>
    </div>
  </div>
)}
{selectedTicketMonth && (
  <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-6">
    <div className="bg-white rounded-[24px] shadow-xl w-full max-w-2xl p-6">
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-800">
            {t("ticketDistribution")}
          </h2>

          <p className="text-sm text-slate-500 mt-1 capitalize">
            {selectedTicketMonth.monthName} — {selectedYear}
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setSelectedTicketMonth(null)
          }
          className="p-2 rounded-xl hover:bg-slate-100"
        >
          <X size={22} />
        </button>
      </div>

      {ticketDistribution.reduce(
        (sum, range) => sum + range.count,
        0
      ) === 0 ? (
        <div className="py-16 text-center text-slate-500">
          {t("noSales")}
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-[1fr_260px] gap-6 items-center">
          {/* GRÁFICO CIRCULAR */}
          <div className="h-[300px]">
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <PieChart>
                <Pie
                  data={ticketDistribution}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={70}
                  outerRadius={110}
                  paddingAngle={3}
                >
                  {ticketDistribution.map(
                    (entry) => (
                      <Cell
                        key={entry.name}
                        fill={entry.color}
                      />
                    )
                  )}
                </Pie>

                <Tooltip
                  formatter={(
                    value,
                    _name,
                    props
                  ) => {
                    const payload =
                      props.payload as {
                        percentage: number;
                      };

                    return [
                      `${Number(value)} ${t("sales")} (${payload.percentage.toFixed(1)}%)`,
                      t("tickets"),
                    ];
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          {/* LEGENDA */}
          <div className="space-y-3">
            {ticketDistribution.map(
              (range) => (
                <div
                  key={range.name}
                  className="flex items-center justify-between gap-4 rounded-[14px] border p-3"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{
                        backgroundColor:
                          range.color,
                      }}
                    />

                    <div>
                      <p className="text-xs font-semibold text-slate-700">
                        {range.name}
                      </p>

                      <p className="text-[11px] text-slate-500">
                        {range.count}{" "}
                        {t("sales")}
                      </p>
                    </div>
                  </div>

                  <span className="font-black text-slate-800">
                    {range.percentage.toFixed(
                      1
                    )}
                    %
                  </span>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  </div>
)}
{selectedSale && (
  <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-6">
    <div className="bg-white rounded-[24px] shadow-xl w-full max-w-4xl p-6 overflow-auto max-h-[90vh]">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">
            {t("saleDetails")}
          </h2>

          <p className="text-sm text-slate-500 mt-1">
            {selectedSale.saleNumber}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSelectedSale(null)}
          className="p-2 rounded-xl hover:bg-slate-100"
        >
          <X size={22} />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-5">
        <div className="rounded-[16px] bg-slate-50 p-4">
          <p className="text-xs text-slate-500">{t("date")}</p>

          <p className="font-semibold mt-1">
            {new Date(selectedSale.createdAt).toLocaleDateString(locale())}
          </p>
        </div>

        <div className="rounded-[16px] bg-slate-50 p-4">
          <p className="text-xs text-slate-500">{t("hour")}</p>

          <p className="font-semibold mt-1">
            {new Date(selectedSale.createdAt).toLocaleTimeString(locale(), {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            })}
          </p>
        </div>

        <div className="rounded-[16px] bg-slate-50 p-4">
          <p className="text-xs text-slate-500">{t("method")}</p>

          <p className="font-semibold mt-1">
            {selectedSale.paymentMethod}
          </p>
        </div>
      </div>

      <div className="mt-5 overflow-x-auto rounded-[18px] border">
        <table className="w-full min-w-[700px] text-sm">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              <th className="px-4 py-3 text-left">
                {t("product")}
              </th>

              <th className="px-4 py-3 text-right">
                {t("qty")}
              </th>

              <th className="px-4 py-3 text-right">
                {t("unitPrice")}
              </th>

              <th className="px-4 py-3 text-right">
                {t("total")}
              </th>
            </tr>
          </thead>

          <tbody className="divide-y">
            {(selectedSale.items || []).map((item) => {
              const totalPrice = Number(item.totalPrice || 0);
              const unitPrice =
                item.quantity > 0
                  ? totalPrice / item.quantity
                  : 0;

              return (
                <tr key={item.id}>
                  <td className="px-4 py-3 font-semibold">
                    {item.product?.name || t("unknownProduct")}
                  </td>

                  <td className="px-4 py-3 text-right">
                    {item.quantity}
                  </td>

                  <td className="px-4 py-3 text-right">
                    {formatMoney(unitPrice)}
                  </td>

                  <td className="px-4 py-3 text-right font-bold text-[#123A5C]">
                    {formatMoney(totalPrice)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-5 flex justify-end">
        <div className="rounded-[18px] bg-[#123A5C] px-6 py-4 text-white min-w-[260px]">
          <p className="text-xs text-white/70">
            {t("total")}
          </p>

          <p className="text-2xl font-black mt-1">
            {formatMoney(selectedSale.totalAmount)}
          </p>
        </div>
      </div>
    </div>
  </div>
)}

      {stockTransactionsOpen && (
        <div className="fixed left-[200px] top-[110px] right-0 bottom-0 z-40 bg-[#F4F7FA] p-5 overflow-hidden">
          <div className="h-full bg-white rounded-[24px] shadow-xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <div>
                <h2 className="text-2xl font-bold text-slate-800">
                  {t("stockTransactions")}
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  {t("stockTransactionsDescription")}
                </p>
              </div>

              <button
                onClick={() => setStockTransactionsOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 hover:text-slate-800"
              >
                <X size={24} />
              </button>
            </div>

            <div className="flex-1 p-6 overflow-auto">
              {stockTransactions.length === 0 ? (
                <Empty
                  icon={<Layers size={46} />}
                  text={t("noStockTransactionFound")}
                />
              ) : (
                <>
                  <table className="w-full min-w-[900px] text-left text-sm">
                    <thead className="bg-slate-50 text-slate-500 sticky top-0">
                      <tr>
                        <th className="px-4 py-3">{t("date")}</th>
                        <th className="px-4 py-3">{t("hour")}</th>
                        <th className="px-4 py-3">{t("product")}</th>
                        <th className="px-4 py-3">{t("code")}</th>
                        <th className="px-4 py-3">{t("type")}</th>
                        <th className="px-4 py-3">{t("qty")}</th>
                        <th className="px-4 py-3">{t("reason")}</th>
                        <th className="px-4 py-3">{t("user")}</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y">
                      {paginatedStockTransactions.map((tx) => (
                        <tr key={tx.id} className="hover:bg-slate-50">
                          <td className="px-4 py-3">{tx.date}</td>
                          <td className="px-4 py-3">{tx.hour}</td>
                          <td className="px-4 py-3 font-semibold">
                            {tx.product}
                          </td>
                          <td className="px-4 py-3">{tx.code}</td>

                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                                isStockIn(tx.type)
                                  ? "bg-green-50 text-green-700"
                                  : "bg-red-50 text-red-600"
                              }`}
                            >
                              {getMovementLabel(tx.type)}
                            </span>
                          </td>

                          <td
                            className={`px-4 py-3 font-bold ${
                              isStockIn(tx.type)
                                ? "text-green-700"
                                : "text-red-600"
                            }`}
                          >
                            {isStockIn(tx.type) ? "+" : "-"}
                            {tx.quantity}
                          </td>

                          <td className="px-4 py-3">{tx.reason}</td>
                          <td className="px-4 py-3">{tx.user}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <Pagination
                    page={stockTxPage}
                    totalPages={stockTxTotalPages}
                    t={t}
                    onPrev={() => setStockTxPage((p) => Math.max(1, p - 1))}
                    onNext={() =>
                      setStockTxPage((p) => Math.min(stockTxTotalPages, p + 1))
                    }
                  />
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}function SmallCard({
  icon,
  title,
  value,
}: {
  icon: React.ReactNode;
  title: string;
  value: number | string;
}) {
  return (
    <div className="bg-white rounded-[14px] p-2.5 shadow-sm flex items-center gap-2">
      <div className="w-9 h-9 rounded-[12px] bg-[#123A5C]/10 text-[#123A5C] flex items-center justify-center">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-[10px] text-slate-500">{title}</p>
        <h3 className="text-xs font-bold text-slate-800 truncate">{value}</h3>
      </div>
    </div>
  );
}

function ActionButton({
  title,
  active,
  onClick,
  icon,
}: {
  title: string;
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`rounded-[14px] border px-3 py-2 text-xs font-semibold flex items-center gap-2 ${
        active
          ? "bg-[#123A5C] text-white border-[#123A5C]"
          : "bg-white text-slate-700 hover:border-[#123A5C]"
      }`}
    >
      {icon}
      {title}
    </button>
  );
}

function CompactPanel({
  title,
  children,
  icon,
  onTitleClick,
}: {
  title: string;
  children: React.ReactNode;
  icon?: React.ReactNode;
  onTitleClick?: () => void;
}) {
  return (
    <div className="bg-white rounded-[18px] p-4 shadow-sm min-h-[165px]">
      {onTitleClick ? (
        <button
          type="button"
          onClick={onTitleClick}
          className="flex items-center gap-2 mb-3 group"
        >
          {icon && (
            <div className="text-[#123A5C]">
              {icon}
            </div>
          )}

          <h2 className="text-sm font-bold text-slate-800 group-hover:text-[#123A5C] group-hover:underline">
            {title}
          </h2>
        </button>
      ) : (
        <div className="flex items-center gap-2 mb-3">
          {icon && (
            <div className="text-[#123A5C]">
              {icon}
            </div>
          )}

          <h2 className="text-sm font-bold text-slate-800">
            {title}
          </h2>
        </div>
      )}

      {children}
    </div>
  );
}

function FullPanel({
  title,
  children,
  icon,
}: {
  title: string;
  children: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-[22px] p-5 shadow-sm">
      <div className="flex items-center gap-2 mb-4">
        {icon && <div className="text-[#123A5C]">{icon}</div>}
        <h2 className="text-lg font-bold text-slate-800">{title}</h2>
      </div>
      {children}
    </div>
  );
}

function Pagination({
  page,
  totalPages,
  onPrev,
  onNext,
  t,
}: {
  page: number;
  totalPages: number;
  onPrev: () => void;
  onNext: () => void;
  t: (key: string) => string;
}) {
  return (
    <div className="flex items-center justify-between mt-4">
      <p className="text-sm text-slate-500">
        {t("page")} {page} {t("of")} {totalPages}
      </p>

      <div className="flex gap-2">
        <button
          onClick={onPrev}
          disabled={page === 1}
          className="px-4 py-2 rounded-xl border disabled:opacity-40"
        >
          {t("previous")}
        </button>

        <button
          onClick={onNext}
          disabled={page === totalPages}
          className="px-4 py-2 rounded-xl border disabled:opacity-40"
        >
          {t("next")}
        </button>
      </div>
    </div>
  );
}

function Empty({ text, icon }: { text: string; icon?: React.ReactNode }) {
  return (
    <div className="rounded-[16px] bg-slate-50 p-5 text-center text-slate-500 flex flex-col items-center gap-2 text-sm">
      {icon && <div className="text-slate-300">{icon}</div>}
      <p>{text}</p>
    </div>
  );
}

