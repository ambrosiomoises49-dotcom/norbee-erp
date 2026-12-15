import {
  NextRequest,
  NextResponse,
} from "next/server";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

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

/*
 * ============================================================
 * HELPERS
 * ============================================================
 */

/*
 * Normaliza nomes de categorias para podermos
 * excluir categorias fixas/stock mesmo que existam
 * pequenas diferenças de acentos ou capitalização.
 */
function normalizeCategoryName(
  value: string
) {
  return value
    .normalize("NFD")
    .replace(
      /[\u0300-\u036f]/g,
      ""
    )
    .trim()
    .toLowerCase();
}

/*
 * Categorias que NÃO entram na meta de custos variáveis.
 *
 * A compra da mercadoria representa aquisição de stock,
 * e não custo variável operacional da meta.
 *
 * Renda, salários e equivalentes são custos fixos.
 */
function isExcludedCategory(
  categoryName: string
) {
  const name =
    normalizeCategoryName(
      categoryName
    );

  /*
   * ==========================================================
   * MERCADORIA / STOCK
   * ==========================================================
   */

  if (
    name ===
      "compra de mercadoria" ||
    name ===
      "compra de mercadorias" ||
    name ===
      "mercadoria" ||
    name ===
      "mercadorias"
  ) {
    return true;
  }

  /*
   * ==========================================================
   * SALÁRIOS
   * ==========================================================
   */

  if (
    name ===
      "salario" ||
    name ===
      "salarios" ||
    name ===
      "ordenado" ||
    name ===
      "ordenados"
  ) {
    return true;
  }

  /*
   * ==========================================================
   * RENDA / ALUGUER
   * ==========================================================
   */

  if (
    name ===
      "renda" ||
    name ===
      "rendas" ||
    name ===
      "aluguer" ||
    name ===
      "aluguel" ||
    name ===
      "arrendamento"
  ) {
    return true;
  }

  /*
   * ==========================================================
   * CUSTOS FIXOS EXPLICITAMENTE IDENTIFICADOS
   * ==========================================================
   */

  if (
    name.includes(
      "custo fixo"
    ) ||
    name.includes(
      "custos fixos"
    )
  ) {
    return true;
  }

  return false;
}

/*
 * ============================================================
 * GET
 * ============================================================
 *
 * GET:
 *
 * /api/conseil-gestion/metas/costs
 * ?cantinaId=...
 * &year=2026
 *
 * Opcional:
 *
 * &month=11
 *
 * ============================================================
 */

export async function GET(
  request: NextRequest
) {
  try {
    const session =
      await requireAdmin();

    const params =
      request.nextUrl.searchParams;

    const cantinaId =
      params.get(
        "cantinaId"
      ) || "";

    const year =
      Number(
        params.get(
          "year"
        )
      );

    const rawMonth =
      params.get(
        "month"
      );

    const month =
      rawMonth
        ? Number(
            rawMonth
          )
        : null;

    /*
     * ========================================================
     * VALIDAR CANTINA
     * ========================================================
     */

    if (!cantinaId) {
      return NextResponse.json(
        {
          message:
            "Cantina não especificada.",
        },
        {
          status: 400,
        }
      );
    }

    /*
     * ========================================================
     * VALIDAR ANO
     * ========================================================
     */

    if (
      !Number.isInteger(
        year
      ) ||
      year < 2000 ||
      year > 2200
    ) {
      return NextResponse.json(
        {
          message:
            "Ano inválido.",
        },
        {
          status: 400,
        }
      );
    }

    /*
     * ========================================================
     * VALIDAR MÊS
     * ========================================================
     */

    if (
      month !== null &&
      (
        !Number.isInteger(
          month
        ) ||
        month < 1 ||
        month > 12
      )
    ) {
      return NextResponse.json(
        {
          message:
            "Mês inválido.",
        },
        {
          status: 400,
        }
      );
    }

    /*
     * ========================================================
     * SEGURANÇA MULTIEMPRESA
     * ========================================================
     */

    const cantina =
      await prisma.cantina.findFirst({
        where: {
          id:
            cantinaId,

          companyId:
            session.companyId,

          status:
            "ACTIVE",
        },

        select: {
          id:
            true,

          name:
            true,

          code:
            true,
        },
      });

    if (!cantina) {
      return NextResponse.json(
        {
          message:
            "Cantina não encontrada.",
        },
        {
          status: 404,
        }
      );
    }

    /*
     * ========================================================
     * PERÍODO
     * ========================================================
     */

    const yearStart =
      new Date(
        Date.UTC(
          year,
          0,
          1,
          0,
          0,
          0,
          0
        )
      );

    const yearEnd =
      new Date(
        Date.UTC(
          year + 1,
          0,
          1,
          0,
          0,
          0,
          0
        )
      );

    /*
     * ========================================================
     * CUSTOS VARIÁVEIS
     * ========================================================
     *
     * QUEREMOS:
     *
     * ✓ Transporte automático da compra
     * ✓ Outros custos automáticos da compra
     * ✓ Custos associados a compras
     * ✓ Custos ONE_TIME registados manualmente
     *
     * NÃO QUEREMOS:
     *
     * ✗ Compra de mercadoria / valor do stock
     * ✗ Custos RECURRING
     * ✗ Salários
     * ✗ Renda
     * ✗ Custos fixos
     *
     * IMPORTANTE:
     *
     * NÃO filtramos isAutomatic=false.
     *
     * Transporte e outros custos associados
     * às compras podem ser automáticos e
     * DEVEM entrar.
     * ========================================================
     */

    const allOneTimeCosts =
      await prisma.cost.findMany({
        where: {
          companyId:
            session.companyId,

          /*
           * Cantina selecionada
           * +
           * custos gerais da empresa.
           */
          OR: [
            {
              cantinaId,
            },

            {
              cantinaId:
                null,
            },
          ],

          /*
           * Período.
           */
          costDate: {
            gte:
              yearStart,

            lt:
              yearEnd,
          },

          /*
           * RECURRING fica automaticamente
           * fora da análise.
           */
          category: {
            costType:
              "ONE_TIME",
          },
        },

        select: {
          id:
            true,

          amount:
            true,

          costDate:
            true,

          cantinaId:
            true,

          description:
            true,

          isAutomatic:
            true,

          category: {
            select: {
              id:
                true,

              name:
                true,

              costType:
                true,

              periodicity:
                true,

              isSystem:
                true,
            },
          },
        },

        orderBy: {
          costDate:
            "asc",
        },
      });

    /*
     * ========================================================
     * FILTRO FINAL
     * ========================================================
     *
     * Retiramos categorias que são ONE_TIME
     * tecnicamente, mas não representam
     * custo variável operacional.
     * ========================================================
     */

    const costs =
      allOneTimeCosts.filter(
        (
          cost
        ) =>
          !isExcludedCategory(
            cost.category.name
          )
      );

    /*
     * ========================================================
     * MESES
     * ========================================================
     */

    const months =
      MONTHS.map(
        (
          label,
          index
        ) => ({
          month:
            index + 1,

          label,

          /*
           * Total:
           *
           * cantina + geral.
           */
          value:
            0,

          /*
           * Custos diretamente associados
           * à cantina selecionada.
           */
          cantinaValue:
            0,

          /*
           * Custos gerais:
           *
           * principalmente transporte,
           * outros custos de compra,
           * taxas, descarga, etc.
           */
          generalValue:
            0,

          count:
            0,

          cantinaCount:
            0,

          generalCount:
            0,
        })
      );

    /*
     * ========================================================
     * TOTAIS ANUAIS
     * ========================================================
     */

    let annualCantinaTotal =
      0;

    let annualGeneralTotal =
      0;

    for (
      const cost
      of costs
    ) {
      const value =
        Number(
          cost.amount ||
            0
        );

      const monthIndex =
        cost.costDate
          .getUTCMonth();

      const isGeneral =
        cost.cantinaId ===
        null;

      if (isGeneral) {
        annualGeneralTotal +=
          value;

        months[
          monthIndex
        ].generalValue +=
          value;

        months[
          monthIndex
        ].generalCount +=
          1;
      } else {
        annualCantinaTotal +=
          value;

        months[
          monthIndex
        ].cantinaValue +=
          value;

        months[
          monthIndex
        ].cantinaCount +=
          1;
      }

      months[
        monthIndex
      ].value +=
        value;

      months[
        monthIndex
      ].count +=
        1;
    }

    const annualTotal =
      annualCantinaTotal +
      annualGeneralTotal;

    /*
     * ========================================================
     * RESPOSTA ANUAL
     * ========================================================
     */

    if (
      month === null
    ) {
      return NextResponse.json({
        cantina,

        year,

        annualCantinaTotal,

        annualGeneralTotal,

        annualTotal,

        costCount:
          costs.length,

        months,
      });
    }

    /*
     * ========================================================
     * CUSTOS DO MÊS
     * ========================================================
     */

    const monthCosts =
      costs.filter(
        (
          cost
        ) =>
          cost.costDate
            .getUTCMonth() ===
          month - 1
      );

    /*
     * ========================================================
     * DIAS DO MÊS
     * ========================================================
     */

    const daysInMonth =
      new Date(
        Date.UTC(
          year,
          month,
          0
        )
      ).getUTCDate();

    const dailyMap =
      new Map<
        number,
        {
          value: number;
          cantinaValue: number;
          generalValue: number;
        }
      >();

    for (
      let day = 1;
      day <=
      daysInMonth;
      day += 1
    ) {
      dailyMap.set(
        day,
        {
          value:
            0,

          cantinaValue:
            0,

          generalValue:
            0,
        }
      );
    }

    /*
     * ========================================================
     * TOTAIS MENSAIS
     * ========================================================
     */

    let monthCantinaTotal =
      0;

    let monthGeneralTotal =
      0;

    for (
      const cost
      of monthCosts
    ) {
      const value =
        Number(
          cost.amount ||
            0
        );

      const day =
        cost.costDate
          .getUTCDate();

      const current =
        dailyMap.get(
          day
        ) || {
          value:
            0,

          cantinaValue:
            0,

          generalValue:
            0,
        };

      if (
        cost.cantinaId ===
        null
      ) {
        monthGeneralTotal +=
          value;

        current.generalValue +=
          value;
      } else {
        monthCantinaTotal +=
          value;

        current.cantinaValue +=
          value;
      }

      current.value +=
        value;

      dailyMap.set(
        day,
        current
      );
    }

    const monthTotal =
      monthCantinaTotal +
      monthGeneralTotal;

    /*
     * ========================================================
     * SÉRIE DIÁRIA
     * ========================================================
     */

    const days =
      Array.from(
        dailyMap.entries()
      ).map(
        (
          [
            day,
            values,
          ]
        ) => ({
          day,

          ...values,
        })
      );

    /*
     * ========================================================
     * RESPOSTA MENSAL
     * ========================================================
     */

    return NextResponse.json({
      cantina,

      year,

      month,

      daysInMonth,

      total:
        monthTotal,

      cantinaTotal:
        monthCantinaTotal,

      generalTotal:
        monthGeneralTotal,

      costCount:
        monthCosts.length,

      days,

      months,

      annualCantinaTotal,

      annualGeneralTotal,

      annualTotal,
    });
  } catch (
    error
  ) {
    console.error(
      "GET /api/conseil-gestion/metas/costs",
      error
    );

    return NextResponse.json(
      {
        message:
          "Erro ao carregar os custos variáveis do período.",
      },
      {
        status:
          500,
      }
    );
  }
}