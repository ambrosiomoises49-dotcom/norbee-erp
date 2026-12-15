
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
 * HISTÓRICO DIÁRIO DE VENDAS
 * ============================================================
 */

/**
 * Cria uma série diária completa.
 *
 * IMPORTANTE:
 *
 * Dias sem vendas são representados por zero.
 *
 * Isto evita calcular médias apenas sobre dias em que
 * houve movimento, o que inflacionaria artificialmente
 * a procura média.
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

  /*
   * Trabalhamos com início de dia UTC.
   */
  const end =
    startOfUtcDay(endDate);

  const start =
    addUtcDays(
      end,
      -(days - 1)
    );

  const nextDay =
    addUtcDays(
      end,
      1
    );

  /*
   * Buscar apenas vendas concluídas
   * da empresa e cantina corretas.
   */
  const items =
    await prisma.saleItem.findMany({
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

  /*
   * Criar todos os dias.
   *
   * Mesmo sem vendas:
   *
   * [0, 0, 0, ...]
   */
  const dailyMap =
    new Map<string, number>();

  for (
    let index = 0;
    index < days;
    index += 1
  ) {
    const date =
      addUtcDays(
        start,
        index
      );

    dailyMap.set(
      utcDayKey(date),
      0
    );
  }

  /*
   * Somar vendas por dia.
   */
  for (const item of items) {
    const key =
      utcDayKey(
        item.sale.createdAt
      );

    dailyMap.set(
      key,
      (dailyMap.get(key) || 0) +
        item.quantity
    );
  }

  return Array.from(
    dailyMap.values()
  );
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

  if (
    batches.length === 0
  ) {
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

    value +=
      batchQuantity * unitCost;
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
    (sum, item) =>
      sum + item.quantity,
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
   *
   * Não basta o produto existir na empresa.
   *
   * Tem de existir um registo CantinaStock
   * para esta cantina e este produto.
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
   * HISTÓRICO REAL
   * ==========================================================
   */

  const dailySales =
    await getDailyProductSales({
      companyId,
      cantinaId,
      productId,
      days: 28,
    });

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
   *
   * Uma associação a outra cantina não é suficiente.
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
   * PERÍODO DE 28 DIAS
   * ==========================================================
   */

  const end =
    startOfUtcDay(new Date());

  const start =
    addUtcDays(
      end,
      -27
    );

  const nextDay =
    addUtcDays(
      end,
      1
    );

  /*
   * ==========================================================
   * CARREGAR DADOS EM PARALELO
   * ==========================================================
   */

  const [
    stocks,
    salesItems,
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
     * Vendas reais.
     *
     * Apenas vendas concluídas da cantina selecionada.
     */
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
            gte: start,
            lt: nextDay,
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
    }),

    /*
     * FIFO atual.
     *
     * Apenas lotes da cantina selecionada.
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
     *
     * Apenas transferências destinadas
     * à cantina selecionada.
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
   * VENDAS DIÁRIAS
   * ==========================================================
   */

  const dailySalesMap =
    new Map<
      string,
      Map<string, number>
    >();

  /*
   * Criamos obrigatoriamente
   * 28 dias para cada produto associado.
   */
  for (const productId of productIds) {
    const days =
      new Map<string, number>();

    for (
      let index = 0;
      index < 28;
      index += 1
    ) {
      const date =
        addUtcDays(
          start,
          index
        );

      days.set(
        utcDayKey(date),
        0
      );
    }

    dailySalesMap.set(
      productId,
      days
    );
  }

  /*
   * Preencher dias que realmente
   * tiveram vendas.
   */
  for (const item of salesItems) {
    const productDays =
      dailySalesMap.get(
        item.productId
      );

    if (!productDays) {
      continue;
    }

    const key =
      utcDayKey(
        item.sale.createdAt
      );

    productDays.set(
      key,
      (productDays.get(key) || 0) +
        item.quantity
    );
  }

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
      batch.remainingQuantity *
      unitCost;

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
     * Série de 28 dias.
     */
    const dailyMap =
      dailySalesMap.get(
        product.id
      );

    const dailySales =
      dailyMap
        ? Array.from(
            dailyMap.values()
          )
        : Array<number>(28).fill(0);

    /*
     * Stock real.
     *
     * A associação já foi validada
     * através de CantinaStock.
     */
    const currentStock =
      stockMap.get(
        product.id
      ) || 0;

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
      fifoMap.get(
        product.id
      );

    const averageUnitCost =
      fifo && fifo.quantity > 0
        ? fifo.value / fifo.quantity
        : purchasePrice;

    /*
     * Transferências pendentes.
     */
    const pendingQuantity =
      pendingMap.get(
        product.id
      ) || 0;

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
     *
     * Exemplo:
     *
     * stock = 20
     * consumo = 4/dia
     *
     * autonomia = 5 dias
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
