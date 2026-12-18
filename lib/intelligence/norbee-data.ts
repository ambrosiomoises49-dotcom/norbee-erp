
import { prisma } from "@/lib/prisma";

import {
  forecastDemand,
  type ForecastResult,
} from "./forecast";

import {
  recommendPurchase,
  type InventoryDecision,
} from "./inventory";

/*
 * ============================================================
 * TYPES
 * ============================================================
 */

type ProductAnalysisOptions = {
  companyId: string;
  cantinaId: string;
  productId: string;

  forecastHorizonDays: number;

  leadTimeDays: number;
  reviewDays: number;
  serviceLevel: number;

  packSize?: number;
};

export type CantinaIntelligenceScope = {
  id: string;
  name: string;
  code: string;
};

export type ProductIntelligenceResult = {
  product: {
    id: string;
    name: string;
    internalCode: string;
    unit: string;

    salePrice: number;
    purchasePrice: number;
  };

  cantina: {
    id: string;
    name: string;
    code: string;
  };

  currentStock: number;

  averageUnitCost: number;

  pendingQuantity: number;

  dailySales: number[];

  forecast: ForecastResult;

  inventory: InventoryDecision;
};

/*
 * ============================================================
 * TYPES — ANÁLISE COMPLETA DA CANTINA
 * ============================================================
 */

export type CantinaStockAnalysisRow = {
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

  /**
   * Dias estimados de autonomia.
   *
   * null significa que não houve consumo médio
   * no período analisado.
   */
  autonomyDays: number | null;

  forecast: ForecastResult;

  inventory: InventoryDecision;
};

export type CantinaStockAnalysisResult = {
  cantina: {
    id: string;
    name: string;
    code: string;
  };

  parameters: {
    forecastHorizonDays: number;
    leadTimeDays: number;
    reviewDays: number;
    serviceLevel: number;
    packSize: number;
  };

  rows: CantinaStockAnalysisRow[];
};

/*
 * ============================================================
 * FILIAIS DA EMPRESA
 * ============================================================
 */

/**
 * Lista automaticamente todas as filiais ativas
 * pertencentes à empresa autenticada.
 *
 * Uma nova Cantina criada no ERP passa automaticamente
 * a aparecer no Conselho de Gestão.
 */
export async function listCompanyCantinas(
  companyId: string
): Promise<CantinaIntelligenceScope[]> {
  return prisma.cantina.findMany({
    where: {
      companyId,
      status: "ACTIVE",
    },

    select: {
      id: true,
      name: true,
      code: true,
    },

    orderBy: {
      name: "asc",
    },
  });
}

/*
 * ============================================================
 * HISTÓRICO DIÁRIO DE VENDAS — LEGADO
 * ============================================================
 *
 * Mantido para preservar compatibilidade com eventuais
 * chamadas existentes noutros ficheiros.
 *
 * As análises de inteligência abaixo já não utilizam
 * este período fixo.
 * ============================================================
 */

export async function getDailyProductSales({
  companyId,
  cantinaId,
  productId,
  days,
  endDate = new Date(),
}: {
  companyId: string;
  cantinaId: string;
  productId: string;
  days: number;
  endDate?: Date;
}): Promise<number[]> {
  if (
    !Number.isInteger(days) ||
    days <= 0
  ) {
    throw new Error(
      "DAILY_SALES_PERIOD_INVALID"
    );
  }

  const end = startOfUtcDay(endDate);

  const start = addUtcDays(
    end,
    -(days - 1)
  );

  const nextDay = addUtcDays(
    end,
    1
  );

  const items = await prisma.saleItem.findMany({
    where: {
      productId,

      sale: {
        companyId,
        cantinaId,
        status: "COMPLETED",

        createdAt: {
          gte: start,
          lt: nextDay,
        },
      },
    },

    select: {
      quantity: true,

      sale: {
        select: {
          createdAt: true,
        },
      },
    },
  });

  const dailyMap = new Map<string, number>();

  for (
    let index = 0;
    index < days;
    index += 1
  ) {
    const date = addUtcDays(
      start,
      index
    );

    dailyMap.set(
      utcDayKey(date),
      0
    );
  }

  for (const item of items) {
    const key = utcDayKey(
      item.sale.createdAt
    );

    dailyMap.set(
      key,
      (dailyMap.get(key) || 0) + item.quantity
    );
  }

  return Array.from(dailyMap.values());
}

/*
 * ============================================================
 * RECONSTRUÇÃO DA DISPONIBILIDADE REAL DO STOCK
 * ============================================================
 *
 * Objetivo:
 *
 * Calcular a procura média utilizando apenas os dias
 * em que o produto esteve efetivamente disponível.
 *
 * Fontes:
 *
 * - StockMovement: entradas, transferências, ajustes,
 *   perdas e devoluções.
 *
 * - SaleItem: vendas reais concluídas.
 *
 * IMPORTANTE:
 *
 * SALE_OUT é ignorado em StockMovement porque as saídas
 * das vendas são reconstruídas diretamente a partir
 * de SaleItem.
 *
 * Isto evita duplicar as saídas.
 *
 * A reconstrução começa no primeiro movimento registado
 * e deve coincidir com o stock atual de CantinaStock.
 * ============================================================
 */

type StockEvent = {
  createdAt: Date;
  delta: number;
};

const STOCK_MOVEMENT_DELTA: Record<string, number> = {
  PURCHASE_IN: 1,
  TRANSFER_IN: 1,
  ADJUSTMENT_IN: 1,
  RETURN: 1,

  TRANSFER_OUT: -1,
  ADJUSTMENT_OUT: -1,
  LOSS: -1,
};

export async function getAvailabilityBasedDailySalesMap({
  companyId,
  cantinaId,
  productIds,
  currentStockMap,
  endDate = new Date(),
}: {
  companyId: string;
  cantinaId: string;
  productIds: string[];
  currentStockMap: Map<string, number>;
  endDate?: Date;
}): Promise<Map<string, number[]>> {
  const result = new Map<string, number[]>();

  for (const productId of productIds) {
    result.set(productId, []);
  }

  if (productIds.length === 0) {
    return result;
  }

  /*
   * Carregar movimentos e vendas da empresa
   * e da cantina selecionadas.
   *
   * Nunca misturar dados de outras cantinas
   * ou de outras empresas.
   */
  const [movements, salesItems] = await Promise.all([
    prisma.stockMovement.findMany({
      where: {
        companyId,
        cantinaId,

        productId: {
          in: productIds,
        },

        createdAt: {
          lte: endDate,
        },
      },

      select: {
        productId: true,
        type: true,
        quantity: true,
        createdAt: true,
      },

      orderBy: {
        createdAt: "asc",
      },
    }),

    prisma.saleItem.findMany({
      where: {
        productId: {
          in: productIds,
        },

        sale: {
          companyId,
          cantinaId,
          status: "COMPLETED",

          createdAt: {
            lte: endDate,
          },
        },
      },

      select: {
        productId: true,
        quantity: true,

        sale: {
          select: {
            createdAt: true,
          },
        },
      },

      orderBy: {
        sale: {
          createdAt: "asc",
        },
      },
    }),
  ]);

  const eventsByProduct = new Map<
    string,
    StockEvent[]
  >();

  const salesByProductDay = new Map<
    string,
    Map<string, number>
  >();

  for (const productId of productIds) {
    eventsByProduct.set(productId, []);
    salesByProductDay.set(productId, new Map());
  }

  /*
   * ==========================================================
   * 1. MOVIMENTOS DE STOCK
   * ==========================================================
   */

  for (const movement of movements) {
    /*
     * As vendas serão adicionadas através
     * de SaleItem para evitar duplicação.
     */
    if (movement.type === "SALE_OUT") {
      continue;
    }

    const direction =
      STOCK_MOVEMENT_DELTA[movement.type];

    if (direction === undefined) {
      throw new Error(
        `STOCK_MOVEMENT_TYPE_UNSUPPORTED: ${movement.type}`
      );
    }

    if (
      !Number.isFinite(movement.quantity) ||
      movement.quantity < 0
    ) {
      throw new Error(
        `STOCK_MOVEMENT_QUANTITY_INVALID: ${movement.productId}`
      );
    }

    eventsByProduct.get(movement.productId)?.push({
      createdAt: movement.createdAt,
      delta: movement.quantity * direction,
    });
  }

  /*
   * ==========================================================
   * 2. VENDAS REAIS
   * ==========================================================
   */

  for (const item of salesItems) {
    if (
      !Number.isFinite(item.quantity) ||
      item.quantity < 0
    ) {
      throw new Error(
        `SALE_QUANTITY_INVALID: ${item.productId}`
      );
    }

    const key = utcDayKey(
      item.sale.createdAt
    );

    const dailyMap =
      salesByProductDay.get(item.productId);

    if (!dailyMap) {
      continue;
    }

    dailyMap.set(
      key,
      (dailyMap.get(key) || 0) + item.quantity
    );

    /*
     * Uma venda representa uma saída de stock.
     */
    eventsByProduct.get(item.productId)?.push({
      createdAt: item.sale.createdAt,
      delta: -item.quantity,
    });
  }

  /*
   * ==========================================================
   * 3. RECONSTRUIR O STOCK DIA A DIA
   * ==========================================================
   */

  const today = startOfUtcDay(endDate);

  for (const productId of productIds) {
    const events =
      eventsByProduct.get(productId) || [];

    const dailySales =
      salesByProductDay.get(productId);

    const currentStock =
      currentStockMap.get(productId) ?? 0;

    /*
     * Sem movimentos e sem stock atual:
     * não existe histórico utilizável.
     */
    if (events.length === 0) {
      if (currentStock !== 0) {
        throw new Error(
          `STOCK_HISTORY_MISSING: ${productId}`
        );
      }

      result.set(productId, []);
      continue;
    }

    /*
     * Ordenar cronologicamente.
     *
     * Quando duas operações têm exatamente
     * o mesmo timestamp, processar entradas
     * antes das saídas.
     */
    events.sort((a, b) => {
      const timeDifference =
        a.createdAt.getTime() -
        b.createdAt.getTime();

      if (timeDifference !== 0) {
        return timeDifference;
      }

      return b.delta - a.delta;
    });

    /*
     * O histórico começa com stock zero.
     *
     * A primeira entrada ou ajuste positivo
     * estabelece o início da disponibilidade.
     */
    let balance = 0;
    let eventIndex = 0;

    const firstDay = startOfUtcDay(
      events[0].createdAt
    );

    const series: number[] = [];

    for (
      let day = firstDay;
      day <= today;
      day = addUtcDays(day, 1)
    ) {
      const key = utcDayKey(day);

      /*
       * Se já havia stock no início do dia,
       * o produto esteve disponível.
       */
      let available = balance > 0;

      /*
       * Processar todos os movimentos desse dia.
       */
      while (
        eventIndex < events.length &&
        utcDayKey(events[eventIndex].createdAt) === key
      ) {
        const event = events[eventIndex];

        /*
         * O produto estava disponível antes
         * da operação.
         */
        if (balance > 0) {
          available = true;
        }

        balance += event.delta;

        /*
         * Um saldo negativo indica movimentos
         * ou vendas inconsistentes.
         */
        if (balance < 0) {
          throw new Error(
            `STOCK_HISTORY_NEGATIVE: ${productId} (${key})`
          );
        }

        /*
         * Uma entrada pode tornar o produto
         * disponível durante esse dia.
         */
        if (balance > 0) {
          available = true;
        }

        eventIndex += 1;
      }

      /*
       * Registar o dia apenas se o produto
       * esteve disponível em algum momento.
       *
       * Dias disponíveis sem vendas recebem zero.
       * Dias totalmente sem stock são excluídos.
       */
      if (available) {
        series.push(
          dailySales?.get(key) || 0
        );
      }
    }

    /*
     * ========================================================
     * 4. VALIDAR CONTRA O STOCK ATUAL
     * ========================================================
     *
     * Não produzir previsões se o histórico
     * não corresponder ao stock real.
     */

    if (balance !== currentStock) {
      throw new Error(
        `STOCK_HISTORY_MISMATCH: ${productId} (history=${balance}, current=${currentStock})`
      );
    }

    result.set(productId, series);
  }

  return result;
}

/*
 * ============================================================
 * CUSTO FIFO
 * ============================================================
 */

/**
 * Calcula o custo médio real do stock FIFO
 * atualmente existente na cantina.
 *
 * custo médio =
 *
 * Σ(qtd lote × custo lote)
 * ------------------------
 * Σ(qtd lote)
 *
 * Se não houver lote FIFO utilizável,
 * usa purchasePrice como fallback.
 */
export async function getCurrentUnitCost({
  companyId,
  cantinaId,
  productId,
  fallbackPurchasePrice,
}: {
  companyId: string;
  cantinaId: string;
  productId: string;
  fallbackPurchasePrice: number;
}): Promise<number> {
  const batches =
    await prisma.stockBatch.findMany({
      where: {
        companyId,
        cantinaId,
        productId,

        remainingQuantity: {
          gt: 0,
        },
      },

      select: {
        remainingQuantity: true,
        unitCost: true,
      },
    });

  if (batches.length === 0) {
    return fallbackPurchasePrice;
  }

  let quantity = 0;
  let value = 0;

  for (const batch of batches) {
    const batchQuantity =
      batch.remainingQuantity;

    const unitCost =
      Number(batch.unitCost);

    if (
      batchQuantity <= 0 ||
      !Number.isFinite(unitCost)
    ) {
      continue;
    }

    quantity += batchQuantity;
    value += batchQuantity * unitCost;
  }

  if (quantity <= 0) {
    return fallbackPurchasePrice;
  }

  return value / quantity;
}

/*
 * ============================================================
 * TRANSFERÊNCIAS PENDENTES
 * ============================================================
 */

/**
 * Quantidade já transferida / em trânsito para a cantina
 * mas ainda não concluída.
 */
export async function getPendingTransferQuantity({
  companyId,
  cantinaId,
  productId,
}: {
  companyId: string;
  cantinaId: string;
  productId: string;
}): Promise<number> {
  const items =
    await prisma.stockTransferItem.findMany({
      where: {
        productId,

        transfer: {
          companyId,
          destinationId: cantinaId,
          status: "PENDING",
        },
      },

      select: {
        quantity: true,
      },
    });

  return items.reduce(
    (sum, item) => sum + item.quantity,
    0
  );
}

/*
 * ============================================================
 * ANÁLISE INDIVIDUAL DE UM PRODUTO
 * ============================================================
 */

/**
 * Analisa um único produto numa cantina.
 *
 * IMPORTANTE:
 *
 * O produto tem de possuir um registo em CantinaStock
 * para a cantina selecionada.
 */
export async function analyzeProductForCantina({
  companyId,
  cantinaId,
  productId,

  forecastHorizonDays,

  leadTimeDays,
  reviewDays,
  serviceLevel,

  packSize = 1,
}: ProductAnalysisOptions): Promise<ProductIntelligenceResult> {
  /*
   * ==========================================================
   * VALIDAR CANTINA
   * ==========================================================
   */

  const cantina =
    await prisma.cantina.findFirst({
      where: {
        id: cantinaId,
        companyId,
        status: "ACTIVE",
      },

      select: {
        id: true,
        name: true,
        code: true,
      },
    });

  if (!cantina) {
    throw new Error(
      "INTELLIGENCE_CANTINA_NOT_FOUND"
    );
  }

  /*
   * ==========================================================
   * VALIDAR ASSOCIAÇÃO DO PRODUTO À CANTINA
   * ==========================================================
   */

  const stock =
    await prisma.cantinaStock.findFirst({
      where: {
        companyId,
        cantinaId,
        productId,
      },

      select: {
        quantity: true,
      },
    });

  if (!stock) {
    throw new Error(
      "INTELLIGENCE_PRODUCT_NOT_IN_CANTINA"
    );
  }

  /*
   * ==========================================================
   * VALIDAR PRODUTO
   * ==========================================================
   */

  const product =
    await prisma.product.findFirst({
      where: {
        id: productId,
        companyId,
        status: "ACTIVE",
      },

      select: {
        id: true,
        name: true,
        internalCode: true,
        unit: true,

        purchasePrice: true,
        salePrice: true,
      },
    });

  if (!product) {
    throw new Error(
      "INTELLIGENCE_PRODUCT_NOT_FOUND"
    );
  }

  /*
   * ==========================================================
   * STOCK REAL DA CANTINA
   * ==========================================================
   */

  const currentStock =
    stock.quantity || 0;

  /*
   * ==========================================================
   * HISTÓRICO BASEADO NA DISPONIBILIDADE REAL
   * ==========================================================
   */

  const currentStockMap =
    new Map<string, number>([
      [productId, currentStock],
    ]);

  const dailySalesMap =
    await getAvailabilityBasedDailySalesMap({
      companyId,
      cantinaId,
      productIds: [productId],
      currentStockMap,
    });

  const dailySales =
    dailySalesMap.get(productId) || [];

  /*
   * ==========================================================
   * CUSTO REAL
   * ==========================================================
   */

  const purchasePrice =
    Number(
      product.purchasePrice || 0
    );

  const averageUnitCost =
    await getCurrentUnitCost({
      companyId,
      cantinaId,
      productId,

      fallbackPurchasePrice:
        purchasePrice,
    });

  /*
   * ==========================================================
   * TRANSFERÊNCIAS PENDENTES
   * ==========================================================
   */

  const pendingQuantity =
    await getPendingTransferQuantity({
      companyId,
      cantinaId,
      productId,
    });

  /*
   * ==========================================================
   * PREVISÃO
   * ==========================================================
   */

  const forecast =
    forecastDemand({
      sales: dailySales,

      productId,

      cantinaId,

      horizonDays:
        forecastHorizonDays,
    });

  /*
   * ==========================================================
   * INVENTÁRIO
   * ==========================================================
   */

  const inventory =
    recommendPurchase({
      sales: dailySales,

      currentStock,

      leadTimeDays,

      reviewDays,

      serviceLevel,

      unitCost: averageUnitCost,

      packSize,

      onOrder: pendingQuantity,

      /*
       * O Norbee atual não possui
       * um sistema de backorders.
       */
      backorders: 0,
    });

  return {
    product: {
      id: product.id,

      name: product.name,

      internalCode: product.internalCode,

      unit: product.unit,

      purchasePrice,

      salePrice:
        Number(
          product.salePrice || 0
        ),
    },

    cantina,

    currentStock,

    averageUnitCost,

    pendingQuantity,

    dailySales,

    forecast,

    inventory,
  };
}

/*
 * ============================================================
 * ANÁLISE COMPLETA DE UMA CANTINA
 * ============================================================
 *
 * Esta é a função principal utilizada pela página
 * "Stock e compras".
 *
 * Os dados são carregados em lote para evitar
 * múltiplas queries por produto.
 *
 * REGRA DE ASSOCIAÇÃO:
 *
 * Um produto só entra na análise se existir
 * um registo CantinaStock para a cantina selecionada.
 * ============================================================
 */

export async function analyzeCantinaStock({
  companyId,
  cantinaId,

  forecastHorizonDays,
  leadTimeDays,
  reviewDays,
  serviceLevel,

  packSize = 1,
}: {
  companyId: string;
  cantinaId: string;

  forecastHorizonDays: number;

  leadTimeDays: number;
  reviewDays: number;
  serviceLevel: number;

  packSize?: number;
}): Promise<CantinaStockAnalysisResult> {
  /*
   * ==========================================================
   * VALIDAR CANTINA
   * ==========================================================
   */

  const cantina =
    await prisma.cantina.findFirst({
      where: {
        id: cantinaId,
        companyId,
        status: "ACTIVE",
      },

      select: {
        id: true,
        name: true,
        code: true,
      },
    });

  if (!cantina) {
    throw new Error(
      "INTELLIGENCE_CANTINA_NOT_FOUND"
    );
  }

  /*
   * ==========================================================
   * PRODUTOS DA CANTINA
   * ==========================================================
   *
   * Apenas produtos ACTIVE da empresa
   * que possuem um registo em CantinaStock
   * para a cantina selecionada.
   */

  const products =
    await prisma.product.findMany({
      where: {
        companyId,
        status: "ACTIVE",

        cantinaStocks: {
          some: {
            companyId,
            cantinaId,
          },
        },
      },

      select: {
        id: true,
        name: true,
        internalCode: true,
        unit: true,
        purchasePrice: true,
        salePrice: true,
      },

      orderBy: {
        name: "asc",
      },
    });

  if (products.length === 0) {
    return {
      cantina,

      parameters: {
        forecastHorizonDays,
        leadTimeDays,
        reviewDays,
        serviceLevel,
        packSize,
      },

      rows: [],
    };
  }

  const productIds =
    products.map(
      (product) => product.id
    );

  /*
   * ==========================================================
   * CARREGAR DADOS EM PARALELO
   * ==========================================================
   */

  const [
    stocks,
    batches,
    pendingTransferItems,
  ] = await Promise.all([
    /*
     * Stock atual.
     */
    prisma.cantinaStock.findMany({
      where: {
        companyId,
        cantinaId,

        productId: {
          in: productIds,
        },
      },

      select: {
        productId: true,
        quantity: true,
      },
    }),

    /*
     * FIFO atual.
     */
    prisma.stockBatch.findMany({
      where: {
        companyId,
        cantinaId,

        productId: {
          in: productIds,
        },

        remainingQuantity: {
          gt: 0,
        },
      },

      select: {
        productId: true,
        remainingQuantity: true,
        unitCost: true,
      },
    }),

    /*
     * Transferências pendentes.
     */
    prisma.stockTransferItem.findMany({
      where: {
        productId: {
          in: productIds,
        },

        transfer: {
          companyId,
          destinationId: cantinaId,
          status: "PENDING",
        },
      },

      select: {
        productId: true,
        quantity: true,
      },
    }),
  ]);

  /*
   * ==========================================================
   * MAPA DE STOCK
   * ==========================================================
   */

  const stockMap =
    new Map<string, number>();

  for (const stock of stocks) {
    stockMap.set(
      stock.productId,
      stock.quantity
    );
  }

  /*
   * ==========================================================
   * HISTÓRICO DIÁRIO BASEADO NA DISPONIBILIDADE
   * ==========================================================
   */

  const dailySalesMap =
    await getAvailabilityBasedDailySalesMap({
      companyId,
      cantinaId,
      productIds,
      currentStockMap: stockMap,
    });

  /*
   * ==========================================================
   * FIFO
   * ==========================================================
   */

  const fifoMap =
    new Map<
      string,
      {
        quantity: number;
        value: number;
      }
    >();

  for (const batch of batches) {
    const unitCost =
      Number(batch.unitCost);

    if (
      batch.remainingQuantity <= 0 ||
      !Number.isFinite(unitCost)
    ) {
      continue;
    }

    const current =
      fifoMap.get(
        batch.productId
      ) || {
        quantity: 0,
        value: 0,
      };

    current.quantity +=
      batch.remainingQuantity;

    current.value +=
      batch.remainingQuantity * unitCost;

    fifoMap.set(
      batch.productId,
      current
    );
  }

  /*
   * ==========================================================
   * TRANSFERÊNCIAS PENDENTES
   * ==========================================================
   */

  const pendingMap =
    new Map<string, number>();

  for (const item of pendingTransferItems) {
    pendingMap.set(
      item.productId,

      (
        pendingMap.get(
          item.productId
        ) || 0
      ) + item.quantity
    );
  }

  /*
   * ==========================================================
   * EXECUTAR MOTORES
   * ==========================================================
   */

  const rows: CantinaStockAnalysisRow[] = [];

  for (const product of products) {
    /*
     * Série de dias com disponibilidade real.
     *
     * Os dias disponíveis sem vendas continuam
     * representados por zero.
     *
     * Os dias totalmente sem stock são excluídos.
     */
    const dailySales =
      dailySalesMap.get(product.id) || [];

    /*
     * Stock real.
     */
    const currentStock =
      stockMap.get(product.id) || 0;

    /*
     * Último custo de compra.
     */
    const purchasePrice =
      Number(
        product.purchasePrice || 0
      );

    /*
     * Custo FIFO atual.
     */
    const fifo =
      fifoMap.get(product.id);

    const averageUnitCost =
      fifo && fifo.quantity > 0
        ? fifo.value / fifo.quantity
        : purchasePrice;

    /*
     * Transferências pendentes.
     */
    const pendingQuantity =
      pendingMap.get(product.id) || 0;

    /*
     * Previsão.
     */
    const forecast =
      forecastDemand({
        sales: dailySales,

        productId: product.id,

        cantinaId,

        horizonDays:
          forecastHorizonDays,
      });

    /*
     * Reposição.
     */
    const inventory =
      recommendPurchase({
        sales: dailySales,

        currentStock,

        leadTimeDays,

        reviewDays,

        serviceLevel,

        unitCost: averageUnitCost,

        packSize,

        onOrder: pendingQuantity,

        backorders: 0,
      });

    /*
     * Autonomia estimada.
     */
    const autonomyDays =
      inventory.averageDailyDemand > 0
        ? Number(
            (
              currentStock /
              inventory.averageDailyDemand
            ).toFixed(1)
          )
        : null;

    rows.push({
      product: {
        id: product.id,

        name: product.name,

        internalCode: product.internalCode,

        unit: product.unit,

        purchasePrice,

        salePrice:
          Number(
            product.salePrice || 0
          ),
      },

      currentStock,

      averageUnitCost,

      pendingQuantity,

      averageDailyDemand:
        inventory.averageDailyDemand,

      autonomyDays,

      forecast,

      inventory,
    });
  }

  /*
   * ==========================================================
   * RESULTADO
   * ==========================================================
   */

  return {
    cantina,

    parameters: {
      forecastHorizonDays,
      leadTimeDays,
      reviewDays,
      serviceLevel,
      packSize,
    },

    rows,
  };
}

/*
 * ============================================================
 * DATAS
 * ============================================================
 */

function startOfUtcDay(
  date: Date
): Date {
  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth(),
      date.getUTCDate()
    )
  );
}

function addUtcDays(
  date: Date,
  days: number
): Date {
  const result =
    new Date(date.getTime());

  result.setUTCDate(
    result.getUTCDate() + days
  );

  return result;
}

function utcDayKey(
  date: Date
): string {
  return date
    .toISOString()
    .slice(0, 10);
}
