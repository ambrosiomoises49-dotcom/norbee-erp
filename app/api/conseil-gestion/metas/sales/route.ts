import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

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

    const month =
      Number(
        params.get("month")
      );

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
      !Number.isInteger(month) ||
      month < 1 ||
      month > 12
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
          id:
            cantinaId,

          companyId:
            session.companyId,

          status:
            "ACTIVE",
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

    /*
     * Usamos limites UTC explícitos.
     *
     * Assim a consulta não depende do timezone
     * da máquina onde o servidor está a correr.
     */
    const start =
      new Date(
        Date.UTC(
          year,
          month - 1,
          1,
          0,
          0,
          0,
          0
        )
      );

    const end =
      new Date(
        Date.UTC(
          year,
          month,
          1,
          0,
          0,
          0,
          0
        )
      );

    const sales =
      await prisma.sale.findMany({
        where: {
          companyId:
            session.companyId,

          cantinaId,

          status:
            "COMPLETED",

          createdAt: {
            gte:
              start,

            lt:
              end,
          },
        },

        select: {
          totalAmount:
            true,

          createdAt:
            true,
        },

        orderBy: {
          createdAt:
            "asc",
        },
      });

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
        number
      >();

    for (
      let day = 1;
      day <= daysInMonth;
      day += 1
    ) {
      dailyMap.set(
        day,
        0
      );
    }

    let total =
      0;

    for (
      const sale
      of sales
    ) {
      const value =
        Number(
          sale.totalAmount ||
            0
        );

      const day =
        sale.createdAt.getUTCDate();

      total +=
        value;

      dailyMap.set(
        day,
        (
          dailyMap.get(
            day
          ) || 0
        ) + value
      );
    }

    const days =
      Array.from(
        dailyMap.entries()
      ).map(
        ([
          day,
          value,
        ]) => ({
          day,
          value,
        })
      );

    return NextResponse.json({
      cantina,

      year,

      month,

      daysInMonth,

      salesCount:
        sales.length,

      total,

      days,
    });
  } catch (
    error
  ) {
    console.error(
      "GET /api/conseil-gestion/metas/sales",
      error
    );

    return NextResponse.json(
      {
        message:
          "Erro ao carregar as vendas do período.",
      },
      {
        status: 500,
      }
    );
  }
}
