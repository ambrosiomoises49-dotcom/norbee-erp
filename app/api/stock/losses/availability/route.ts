import { NextRequest, NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

export async function GET(
  request: NextRequest
) {
  try {
    const session =
      await requireAdmin();

    const productId =
      request.nextUrl.searchParams.get(
        "productId"
      );

    const locationId =
      request.nextUrl.searchParams.get(
        "locationId"
      );

    if (
      !productId ||
      !locationId
    ) {
      return NextResponse.json(
        {
          message:
            "Produto e local são obrigatórios.",
        },
        {
          status: 400,
        }
      );
    }

    const product =
      await prisma.product.findFirst({
        where: {
          id:
            productId,

          companyId:
            session.companyId,

          status:
            "ACTIVE",
        },

        select: {
          id: true,
          unit: true,
        },
      });

    if (!product) {
      return NextResponse.json(
        {
          message:
            "Produto não encontrado.",
        },
        {
          status: 404,
        }
      );
    }

    if (
      locationId ===
      "CENTRAL"
    ) {
      const stock =
        await prisma.centralStock.findFirst({
          where: {
            companyId:
              session.companyId,

            productId,
          },

          select: {
            quantity: true,
          },
        });

      return NextResponse.json({
        stock:
          stock?.quantity ??
          0,

        unit:
          product.unit,

        locationId:
          "CENTRAL",

        locationName:
          "Stock central",
      });
    }

    const cantina =
      await prisma.cantina.findFirst({
        where: {
          id:
            locationId,

          companyId:
            session.companyId,

          status:
            "ACTIVE",
        },

        select: {
          id: true,
          name: true,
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

    const stock =
      await prisma.cantinaStock.findFirst({
        where: {
          companyId:
            session.companyId,

          cantinaId:
            cantina.id,

          productId,
        },

        select: {
          quantity: true,
        },
      });

    return NextResponse.json({
      stock:
        stock?.quantity ??
        0,

      unit:
        product.unit,

      locationId:
        cantina.id,

      locationName:
        cantina.name,
    });
  } catch (
    error
  ) {
    console.error(
      "GET /api/stock/losses/availability",
      error
    );

    return NextResponse.json(
      {
        message:
          "Erro ao carregar o stock disponível.",
      },
      {
        status: 500,
      }
    );
  }
}
