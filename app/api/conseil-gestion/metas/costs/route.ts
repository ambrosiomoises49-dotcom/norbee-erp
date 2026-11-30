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

export async function GET(
  request: NextRequest
) {
  try {
    const session =
      await requireAdmin();

    const params =
      request.nextUrl.searchParams;

    const cantinaId =
      params.get("cantinaId") || "";

    const year =
      Number(
        params.get("year")
      );

    const rawMonth =
      params.get("month");

    const month =
      rawMonth
        ? Number(rawMonth)
        : null;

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

    if (
      !Number.isInteger(year) ||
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

    if (
      month !== null &&
      (
        !Number.isInteger(month) ||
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

    const cantina =
      await prisma.cantina.findFirst({
        where: {
          id: cantinaId,
          companyId:
            session.companyId,
          status: "ACTIVE",
        },
        select: {
          id: true,
          name: true,
          code: true,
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
     * Custos considerados na meta:
     *
     * 1. Custos ONE_TIME da cantina selecionada
     * 2. Custos ONE_TIME gerais da empresa (cantinaId = null)
     *
     * Mantemos os dois grupos separados no retorno.
     */
    const costs =
      await prisma.cost.findMany({
        where: {
          companyId:
            session.companyId,

          OR: [
            {
              cantinaId,
            },
            {
              cantinaId: null,
            },
          ],

          costDate: {
            gte: yearStart,
            lt: yearEnd,
          },

          category: {
            costType: "ONE_TIME",
          },
        },

        select: {
          id: true,
          amount: true,
          costDate: true,
          cantinaId: true,
          description: true,

          category: {
            select: {
              id: true,
              name: true,
              costType: true,
            },
          },
        },

        orderBy: {
          costDate: "asc",
        },
      });

    const months =
      MONTHS.map(
        (
          label,
          index
        ) => ({
          month: index + 1,
          label,
          value: 0,
          cantinaValue: 0,
          generalValue: 0,
          count: 0,
          cantinaCount: 0,
          generalCount: 0,
        })
      );

    let annualCantinaTotal = 0;
    let annualGeneralTotal = 0;

    for (const cost of costs) {
      const value =
        Number(
          cost.amount || 0
        );

      const monthIndex =
        cost.costDate.getUTCMonth();

      const isGeneral =
        cost.cantinaId === null;

      if (isGeneral) {
        annualGeneralTotal += value;
        months[monthIndex].generalValue += value;
        months[monthIndex].generalCount += 1;
      } else {
        annualCantinaTotal += value;
        months[monthIndex].cantinaValue += value;
        months[monthIndex].cantinaCount += 1;
      }

      months[monthIndex].value += value;
      months[monthIndex].count += 1;
    }

    const annualTotal =
      annualCantinaTotal +
      annualGeneralTotal;

    if (month === null) {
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

    const monthCosts =
      costs.filter(
        (cost) =>
          cost.costDate.getUTCMonth() ===
          month - 1
      );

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
      day <= daysInMonth;
      day += 1
    ) {
      dailyMap.set(
        day,
        {
          value: 0,
          cantinaValue: 0,
          generalValue: 0,
        }
      );
    }

    let monthCantinaTotal = 0;
    let monthGeneralTotal = 0;

    for (const cost of monthCosts) {
      const value =
        Number(
          cost.amount || 0
        );

      const day =
        cost.costDate.getUTCDate();

      const current =
        dailyMap.get(day) || {
          value: 0,
          cantinaValue: 0,
          generalValue: 0,
        };

      if (cost.cantinaId === null) {
        monthGeneralTotal += value;
        current.generalValue += value;
      } else {
        monthCantinaTotal += value;
        current.cantinaValue += value;
      }

      current.value += value;

      dailyMap.set(
        day,
        current
      );
    }

    const monthTotal =
      monthCantinaTotal +
      monthGeneralTotal;

    const days =
      Array.from(
        dailyMap.entries()
      ).map(
        ([day, values]) => ({
          day,
          ...values,
        })
      );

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
  } catch (error) {
    console.error(
      "GET /api/conseil-gestion/metas/costs",
      error
    );

    return NextResponse.json(
      {
        message:
          "Erro ao carregar os custos do período.",
      },
      {
        status: 500,
      }
    );
  }
}
