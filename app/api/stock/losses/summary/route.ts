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

    const year =
      Number(
        request.nextUrl.searchParams.get(
          "year"
        )
      );

    if (
      !Number.isInteger(year) ||
      year < 2000 ||
      year > 2200
    ) {
      return NextResponse.json(
        {
          message: "Ano inválido.",
        },
        {
          status: 400,
        }
      );
    }

    const start =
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

    const end =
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

    const movements =
      await prisma.stockMovement.findMany({
        where: {
          companyId:
            session.companyId,

          type: "LOSS",

          createdAt: {
            gte: start,
            lt: end,
          },
        },

        select: {
          id: true,
          quantity: true,
          createdAt: true,

          product: {
            select: {
              id: true,
              name: true,
              salePrice: true,
            },
          },
        },

        orderBy: {
          createdAt: "asc",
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
          lossValue: 0,
          events: 0,
        })
      );

    let totalLossValue = 0;

    for (
      const movement
      of movements
    ) {
      const quantity =
        Number(
          movement.quantity || 0
        );

      const salePrice =
        Number(
          movement.product.salePrice ||
            0
        );

      const lossValue =
        quantity *
        salePrice;

      const monthIndex =
        movement.createdAt.getUTCMonth();

      totalLossValue +=
        lossValue;

      months[
        monthIndex
      ].lossValue +=
        lossValue;

      months[
        monthIndex
      ].events +=
        1;
    }

    return NextResponse.json({
      year,
      totalLossValue,
      totalEvents:
        movements.length,
      months,
    });
  } catch (error) {
    console.error(
      "GET /api/stock/losses/summary",
      error
    );

    return NextResponse.json(
      {
        message:
          "Não foi possível carregar o resumo das perdas.",
      },
      {
        status: 500,
      }
    );
  }
}
