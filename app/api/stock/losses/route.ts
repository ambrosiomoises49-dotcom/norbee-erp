import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { consumeFifoForLoss } from "@/lib/fifo";

type TransactionClient = Omit<
  typeof prisma,
  | "$connect"
  | "$disconnect"
  | "$on"
  | "$transaction"
  | "$use"
  | "$extends"
>;

type FifoTx =
  Parameters<
    typeof consumeFifoForLoss
  >[0]["tx"];

type LossReason =
  | "DAMAGED"
  | "EXPIRED"
  | "THEFT"
  | "BREAKAGE"
  | "OTHER";

type LossBody = {
  productId?: string;
  cantinaId?: string | null;
  quantity?: number | string;
  reason?: LossReason;
  notes?: string;
};

const ALLOWED_REASONS:
  LossReason[] = [
    "DAMAGED",
    "EXPIRED",
    "THEFT",
    "BREAKAGE",
    "OTHER",
  ];

export async function POST(
  request: Request
) {
  try {
    const session =
      await requireAdmin();

    const body =
      (await request.json()) as LossBody;

    const productId =
      String(
        body.productId || ""
      ).trim();

    const quantity =
      Number(body.quantity || 0);

    const cantinaId =
      body.cantinaId
        ? String(
            body.cantinaId
          ).trim()
        : null;

    const reason =
      body.reason;

    const notes =
      String(
        body.notes || ""
      ).trim();

    /*
     * ==============================
     * VALIDAÇÕES
     * ==============================
     */

    if (!productId) {
      return NextResponse.json(
        {
          message:
            "Produto obrigatório.",
        },
        {
          status: 400,
        }
      );
    }

    if (
      !Number.isInteger(quantity) ||
      quantity <= 0
    ) {
      return NextResponse.json(
        {
          message:
            "Quantidade da perda inválida.",
        },
        {
          status: 400,
        }
      );
    }

    if (
      !reason ||
      !ALLOWED_REASONS.includes(
        reason
      )
    ) {
      return NextResponse.json(
        {
          message:
            "Motivo da perda inválido.",
        },
        {
          status: 400,
        }
      );
    }

    /*
     * Produto tem obrigatoriamente
     * de pertencer à empresa atual.
     */
    const product =
      await prisma.product.findFirst({
        where: {
          id: productId,
          companyId:
            session.companyId,
          status: "ACTIVE",
        },
        select: {
          id: true,
          name: true,
          minStock: true,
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

    /*
     * Se houver cantina,
     * validar pertença à empresa.
     */
    if (cantinaId) {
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
          },
        });

      if (!cantina) {
        return NextResponse.json(
          {
            message:
              "Cantina inválida ou inativa.",
          },
          {
            status: 404,
          }
        );
      }
    }

    /*
     * ==============================
     * TRANSAÇÃO ATÓMICA
     * ==============================
     */

    const result =
      await prisma.$transaction(
        async (
          tx: TransactionClient
        ) => {
          let currentQuantity = 0;

          /*
           * CENTRAL
           */
          if (!cantinaId) {
            const stock =
              await tx.centralStock.findFirst({
                where: {
                  companyId:
                    session.companyId,
                  productId,
                },
                select: {
                  quantity: true,
                },
              });

            if (!stock) {
              throw new Error(
                "STOCK_NOT_FOUND"
              );
            }

            currentQuantity =
              stock.quantity;
          }

          /*
           * CANTINA
           */
          if (cantinaId) {
            const stock =
              await tx.cantinaStock.findFirst({
                where: {
                  companyId:
                    session.companyId,
                  cantinaId,
                  productId,
                },
                select: {
                  quantity: true,
                },
              });

            if (!stock) {
              throw new Error(
                "STOCK_NOT_FOUND"
              );
            }

            currentQuantity =
              stock.quantity;
          }

          if (
            currentQuantity <
            quantity
          ) {
            throw new Error(
              "STOCK_INSUFFICIENT"
            );
          }

          /*
           * Consumir FIFO primeiro.
           *
           * Se falhar aqui,
           * nenhuma quantidade física
           * é alterada.
           */
          const fifo =
            await consumeFifoForLoss({
              tx:
                tx as unknown as FifoTx,

              companyId:
                session.companyId,

              productId,

              cantinaId,

              quantity,
            });

          let newQuantity = 0;

          /*
           * Atualizar stock central.
           */
          if (!cantinaId) {
            const updated =
              await tx.centralStock.update({
                where: {
                  productId,
                },
                data: {
                  quantity: {
                    decrement:
                      quantity,
                  },
                },
              });

            newQuantity =
              updated.quantity;
          }

          /*
           * Atualizar stock cantina.
           */
          if (cantinaId) {
            const updated =
              await tx.cantinaStock.update({
                where: {
                  cantinaId_productId:
                    {
                      cantinaId,
                      productId,
                    },
                },
                data: {
                  quantity: {
                    decrement:
                      quantity,
                  },
                },
              });

            newQuantity =
              updated.quantity;
          }

          /*
           * Histórico da perda.
           */
          const movement =
            await tx.stockMovement.create({
              data: {
                companyId:
                  session.companyId,

                productId,

                userId:
                  session.userId,

                cantinaId,

                type: "LOSS",

                quantity,

                reason:
                  notes
                    ? `${reason}: ${notes}`
                    : reason,

                referenceId:
                  null,
              },
            });

          /*
           * Alerta de stock baixo.
           */
          if (
            newQuantity <=
            product.minStock
          ) {
            const admins =
              await tx.user.findMany({
                where: {
                  companyId:
                    session.companyId,
                  role: "ADMIN",
                  status: "ACTIVE",
                },
                select: {
                  id: true,
                },
              });

            if (
              admins.length > 0
            ) {
              await tx.notification.createMany({
                data: admins.map(
                  (admin) => ({
                    companyId:
                      session.companyId,

                    userId:
                      admin.id,

                    type:
                      "STOCK_LOW" as const,

                    title:
                      "Stock baixo",

                    message:
                      `${product.name} está com stock baixo após registo de perda.`,

                    link:
                      "/stock",
                  })
                ),
              });
            }
          }

          return {
            movement,
            previousQuantity:
              currentQuantity,
            newQuantity,
            fifoCost:
              fifo.totalCost,
          };
        },
        {
          maxWait: 10_000,
          timeout: 30_000,
        }
      );

    return NextResponse.json({
      message:
        "Perda registada com sucesso.",
      loss: result,
    });
  } catch (error) {
    console.error(
      "ERRO AO REGISTAR PERDA:",
      error
    );

    if (
      error instanceof Error
    ) {
      if (
        error.message ===
        "STOCK_NOT_FOUND"
      ) {
        return NextResponse.json(
          {
            message:
              "Não existe stock deste produto neste local.",
          },
          {
            status: 404,
          }
        );
      }

      if (
        error.message ===
        "STOCK_INSUFFICIENT"
      ) {
        return NextResponse.json(
          {
            message:
              "A quantidade da perda é superior ao stock disponível.",
          },
          {
            status: 400,
          }
        );
      }

      if (
        error.message ===
        "FIFO_STOCK_INSUFFICIENT"
      ) {
        return NextResponse.json(
          {
            message:
              "O stock físico existe, mas os lotes FIFO disponíveis são insuficientes. A perda não foi registada.",
          },
          {
            status: 400,
          }
        );
      }

      if (
        error.message ===
        "LOSS_QUANTITY_INVALID"
      ) {
        return NextResponse.json(
          {
            message:
              "Quantidade da perda inválida.",
          },
          {
            status: 400,
          }
        );
      }
    }

    return NextResponse.json(
      {
        message:
          "Erro ao registar perda.",
      },
      {
        status: 500,
      }
    );
  }
}