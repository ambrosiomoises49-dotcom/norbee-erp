
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

type DecimalLike = {
  toString(): string;
};

type FinancialAccountRow = {
  balance: DecimalLike | number | null;
};

type SaleItemRow = {
  unitCost: DecimalLike | number | null;
  quantity: number | null;
};

type SaleRow = {
  totalAmount: DecimalLike | number | null;
  createdAt: Date;
  items: SaleItemRow[];
  cantina: {
    id: string;
    name: string;
    code: string;
  } | null;
};

type CostRow = {
  amount: DecimalLike | number | null;
  category: {
    name: string;
  } | null;
};

type CentralStockRow = {
  id: string;
  quantity: number;
  avgCost: DecimalLike | number | null;

  product: {
    name: string;
    salePrice: DecimalLike | number | null;
    minStock: number;
  };
};

type CantinaRow = {
  id: string;
  name: string;
  code: string;
};

function startOfMonth(date: Date) {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    1
  );
}

function startOfToday() {
  const d = new Date();

  return new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate()
  );
}

export async function GET() {
  try {
    /*
     * ========================================================
     * AUTENTICAÇÃO
     * ========================================================
     */

    const session = await requireAdmin();

    const now = new Date();

    const monthStart = startOfMonth(now);

    const yearStart = new Date(
      now.getFullYear(),
      0,
      1
    );

    const todayStart = startOfToday();

    /*
     * ========================================================
     * CONSULTAS PRINCIPAIS
     *
     * Todas as consultas são executadas em paralelo.
     *
     * Eliminámos:
     * - Consulta separada das vendas de hoje.
     * - Segunda consulta ao stock central.
     * - Consulta de vendas através da relação das cantinas.
     *
     * O isolamento por empresa é mantido em todas as consultas.
     * ========================================================
     */

    const [
      financialAccounts,
      monthSales,
      yearSales,
      monthCosts,
      centralStocks,
      cantinas,
      events,
      transactions,
      activeEmployees,
      purchases,
    ] = await Promise.all([

      /*
       * ======================================================
       * CONTAS FINANCEIRAS
       * ======================================================
       */

      prisma.financialAccount.findMany({
        where: {
          companyId: session.companyId,
          status: "ACTIVE",
        },

        select: {
          balance: true,
        },
      }),

      /*
       * ======================================================
       * VENDAS DO MÊS
       *
       * Incluímos:
       * - Total da venda.
       * - Data da venda.
       * - Custo FIFO e quantidade de cada artigo.
       * - Identificação da cantina.
       *
       * Os artigos são necessários para preservar o cálculo
       * do custo da mercadoria efetivamente vendida.
       * ======================================================
       */

      prisma.sale.findMany({
        where: {
          companyId: session.companyId,
          status: "COMPLETED",

          createdAt: {
            gte: monthStart,
            lte: now,
          },
        },

        select: {
          totalAmount: true,
          createdAt: true,

          items: {
            select: {
              unitCost: true,
              quantity: true,
            },
          },

          cantina: {
            select: {
              id: true,
              name: true,
              code: true,
            },
          },
        },
      }),

      /*
       * ======================================================
       * VENDAS DO ANO
       *
       * Utilizadas exclusivamente no gráfico mensal.
       * ======================================================
       */

      prisma.sale.findMany({
        where: {
          companyId: session.companyId,
          status: "COMPLETED",

          createdAt: {
            gte: yearStart,
            lte: now,
          },
        },

        select: {
          totalAmount: true,
          createdAt: true,
        },
      }),

      /*
       * ======================================================
       * CUSTOS PAGOS DO MÊS
       *
       * Apenas os campos necessários são carregados.
       *
       * Mantemos a distinção da categoria
       * "Compra de mercadoria".
       * ======================================================
       */

      prisma.cost.findMany({
        where: {
          companyId: session.companyId,
          paymentStatus: "PAID",

          costDate: {
            gte: monthStart,
            lte: now,
          },
        },

        select: {
          amount: true,

          category: {
            select: {
              name: true,
            },
          },
        },
      }),

      /*
       * ======================================================
       * STOCK CENTRAL
       *
       * Uma única consulta serve para:
       * - Valor do stock.
       * - Lucro potencial.
       * - Produtos com stock baixo.
       * ======================================================
       */

      prisma.centralStock.findMany({
        where: {
          companyId: session.companyId,
        },

        select: {
          id: true,
          quantity: true,
          avgCost: true,

          product: {
            select: {
              name: true,
              salePrice: true,
              minStock: true,
            },
          },
        },
      }),

      /*
       * ======================================================
       * CANTINAS
       *
       * As vendas já estão carregadas em monthSales.
       * Aqui precisamos apenas da identificação.
       * ======================================================
       */

      prisma.cantina.findMany({
        where: {
          companyId: session.companyId,
        },

        select: {
          id: true,
          name: true,
          code: true,
        },
      }),

      /*
       * ======================================================
       * EVENTOS
       * ======================================================
       */

      prisma.event.findMany({
        where: {
          companyId: session.companyId,
          status: "PENDING",

          eventDate: {
            gte: now,
          },
        },

        orderBy: {
          eventDate: "asc",
        },

        take: 6,
      }),

      /*
       * ======================================================
       * ÚLTIMAS TRANSAÇÕES
       * ======================================================
       */

      prisma.financeTransaction.findMany({
        where: {
          companyId: session.companyId,
        },

        orderBy: {
          date: "desc",
        },

        take: 6,
      }),

      /*
       * ======================================================
       * FUNCIONÁRIOS ATIVOS
       *
       * Não precisamos de carregar todos os funcionários.
       * ======================================================
       */

      prisma.employee.count({
        where: {
          companyId: session.companyId,
          status: "ACTIVE",
        },
      }),

      /*
       * ======================================================
       * ÚLTIMAS COMPRAS
       * ======================================================
       */

      prisma.purchase.findMany({
        where: {
          companyId: session.companyId,
        },

        orderBy: {
          createdAt: "desc",
        },

        take: 5,
      }),
    ]);

    /*
     * ========================================================
     * CAIXA ATUAL
     *
     * Soma dos saldos das contas financeiras ativas.
     * ========================================================
     */

    const cashBalance = financialAccounts.reduce(
      (
        sum: number,
        account: FinancialAccountRow
      ) =>
        sum +
        Number(account.balance || 0),
      0
    );

    /*
     * ========================================================
     * VENDAS DO MÊS
     * ========================================================
     */

    const salesMonthTotal = monthSales.reduce(
      (
        sum: number,
        sale: SaleRow
      ) =>
        sum +
        Number(sale.totalAmount || 0),
      0
    );

    /*
     * ========================================================
     * VENDAS DE HOJE
     *
     * Utilizamos as vendas do mês já carregadas.
     * Não é necessária uma segunda consulta à base de dados.
     * ========================================================
     */

    const salesTodayTotal = monthSales.reduce(
      (
        sum: number,
        sale: SaleRow
      ) => {
        if (sale.createdAt < todayStart) {
          return sum;
        }

        return (
          sum +
          Number(sale.totalAmount || 0)
        );
      },
      0
    );

    /*
     * ========================================================
     * CUSTO DA MERCADORIA VENDIDA
     *
     * Mantemos exatamente o cálculo FIFO:
     *
     * unitCost × quantity
     *
     * ========================================================
     */

    const merchandiseCost = monthSales.reduce(
      (
        saleSum: number,
        sale: SaleRow
      ) => {
        const itemCost = sale.items.reduce(
          (
            itemSum: number,
            item: SaleItemRow
          ) =>
            itemSum +
            Number(item.unitCost || 0) *
            Number(item.quantity || 0),
          0
        );

        return saleSum + itemCost;
      },
      0
    );

    /*
     * ========================================================
     * CUSTOS OPERACIONAIS DO MÊS
     *
     * Excluímos apenas a categoria histórica
     * "Compra de mercadoria".
     *
     * Evitamos descontar duas vezes a mercadoria:
     * 1. Pelo custo FIFO.
     * 2. Pelo custo automático da compra.
     * ========================================================
     */

    const costsMonthTotal = monthCosts
      .filter(
        (
          cost: CostRow
        ) => {
          const categoryName =
            cost.category?.name
              ?.trim()
              .toLowerCase();

          return (
            categoryName !== "compra de mercadoria"
          );
        }
      )
      .reduce(
        (
          sum: number,
          cost: CostRow
        ) =>
          sum +
          Number(cost.amount || 0),
        0
      );

    /*
     * ========================================================
     * LUCRO BRUTO
     * ========================================================
     */

    const grossProfit =
      salesMonthTotal - merchandiseCost;

    /*
     * ========================================================
     * LUCRO LÍQUIDO
     * ========================================================
     */

    const netProfit =
      grossProfit - costsMonthTotal;

    /*
     * ========================================================
     * VALOR DO STOCK CENTRAL
     * ========================================================
     */

    const stockValue = centralStocks.reduce(
      (
        sum: number,
        stock: CentralStockRow
      ) =>
        sum +
        Number(stock.quantity || 0) *
        Number(stock.avgCost || 0),
      0
    );

    /*
     * ========================================================
     * LUCRO POTENCIAL DO STOCK CENTRAL
     * ========================================================
     */

    const potentialProfit = centralStocks.reduce(
      (
        sum: number,
        stock: CentralStockRow
      ) => {
        const quantity =
          Number(stock.quantity || 0);

        const salePrice =
          Number(stock.product.salePrice || 0);

        const avgCost =
          Number(stock.avgCost || 0);

        return (
          sum +
          quantity * (salePrice - avgCost)
        );
      },
      0
    );

    /*
     * ========================================================
     * STOCK BAIXO
     *
     * Utilizamos centralStocks.
     * Não fazemos uma segunda consulta.
     * ========================================================
     */

    const allLowStockRows = centralStocks
      .filter(
        (
          stock: CentralStockRow
        ) =>
          Number(stock.quantity || 0) <=
          Number(stock.product.minStock || 0)
      )
      .map(
        (
          stock: CentralStockRow
        ) => ({
          id: stock.id,

          productName:
            stock.product.name,

          quantity:
            Number(stock.quantity || 0),

          minStock:
            Number(stock.product.minStock || 0),
        })
      );

    const lowStockRows =
      allLowStockRows.slice(0, 5);

    const lowStockCount =
      allLowStockRows.length;

    /*
     * ========================================================
     * RANKING DE CANTINAS
     *
     * As vendas são agrupadas em memória a partir de
     * monthSales, evitando carregar novamente as vendas
     * através da relação cantina.sales.
     *
     * Cantinas sem vendas continuam incluídas.
     * ========================================================
     */

    const salesByCantina = new Map<
      string,
      {
        total: number;
        salesCount: number;
      }
    >();

    for (const sale of monthSales) {
      if (!sale.cantina) {
        continue;
      }

      const cantinaId = sale.cantina.id;

      const current =
        salesByCantina.get(cantinaId) || {
          total: 0,
          salesCount: 0,
        };

      current.total +=
        Number(sale.totalAmount || 0);

      current.salesCount += 1;

      salesByCantina.set(
        cantinaId,
        current
      );
    }

    const cantinaRanking = cantinas
      .map(
        (
          cantina: CantinaRow
        ) => {
          const sales =
            salesByCantina.get(cantina.id);

          return {
            id: cantina.id,

            name: cantina.name,

            code: cantina.code,

            total: sales?.total ?? 0,

            salesCount:
              sales?.salesCount ?? 0,
          };
        }
      )
      .sort(
        (
          a: { total: number },
          b: { total: number }
        ) =>
          b.total - a.total
      );

    const bestCantina =
      cantinaRanking[0] || null;

    /*
     * ========================================================
     * GRÁFICO MENSAL
     *
     * Uma única passagem pelas vendas anuais.
     * Mantemos os 12 meses e os mesmos valores.
     * ========================================================
     */

    const monthlyTotals = Array(12).fill(0);

    for (const sale of yearSales) {
      const month = sale.createdAt.getMonth();

      monthlyTotals[month] +=
        Number(sale.totalAmount || 0);
    }

    const monthlyChart = Array.from(
      {
        length: 12,
      },
      (
        _,
        index
      ) => {
        const label = new Date(
          now.getFullYear(),
          index
        ).toLocaleString(
          "pt-PT",
          {
            month: "short",
          }
        );

        return {
          month: label,
          vendas: monthlyTotals[index],
        };
      }
    );

    /*
     * ========================================================
     * RESPOSTA
     *
     * Mantemos a estrutura da API original.
     * Nenhum campo do frontend foi removido.
     * ========================================================
     */

    return NextResponse.json({
      cards: {
        cashBalance,

        salesMonthTotal,

        salesTodayTotal,

        stockValue,

        potentialProfit,

        netProfit,

        lowStockCount,

        activeEmployees,
      },

      bestCantina,

      cantinaRanking:
        cantinaRanking.slice(0, 5),

      lowStockRows,

      events,

      transactions,

      purchases,

      monthlyChart,
    });

  } catch (error) {
    console.error(
      "ERRO DASHBOARD:",
      error
    );

    return NextResponse.json(
      {
        message: "Erro ao carregar dashboard.",
      },
      {
        status: 500,
      }
    );
  }
}
