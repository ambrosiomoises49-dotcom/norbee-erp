
import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { transferBatchesBetweenCantinas } from "@/lib/fifo";

type TransactionClient = Omit<
  typeof prisma,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
>;

type FifoTx =
  Parameters<typeof transferBatchesBetweenCantinas>[0]["tx"];

type Item = {
  productId: string;
  quantity: number | string;
};

type TransferBody = {
  sourceId?: string;
  destinationId?: string;
  notes?: string;
  items?: Item[];
};

type CleanItem = {
  productId: string;
  quantity: number;
};

export async function POST(request: Request) {
  try {
    const session = await requireAdmin();

    const body = (await request.json()) as TransferBody;

    const {
      sourceId,
      destinationId,
      notes,
      items,
    } = body;

    if (
      !sourceId ||
      !destinationId ||
      !Array.isArray(items) ||
      items.length === 0
    ) {
      return NextResponse.json(
        {
          message:
            "Cantina de origem, cantina de destino e produtos são obrigatórios.",
        },
        { status: 400 }
      );
    }

    if (sourceId === destinationId) {
      return NextResponse.json(
        {
          message:
            "A cantina de origem e a cantina de destino não podem ser iguais.",
        },
        { status: 400 }
      );
    }

    /*
     * Normalizar e agrupar produtos repetidos.
     */
    const quantities = new Map<string, number>();

    for (const item of items) {
      const productId = String(
        item.productId || ""
      ).trim();

      const quantity = Number(item.quantity);

      if (
        !productId ||
        !Number.isSafeInteger(quantity) ||
        quantity <= 0
      ) {
        return NextResponse.json(
          {
            message:
              "Existe um produto ou uma quantidade inválida.",
          },
          { status: 400 }
        );
      }

      const total =
        (quantities.get(productId) || 0) + quantity;

      if (!Number.isSafeInteger(total)) {
        return NextResponse.json(
          {
            message:
              "A quantidade total de um produto é inválida.",
          },
          { status: 400 }
        );
      }

      quantities.set(productId, total);
    }

    const cleanItems: CleanItem[] = Array.from(
      quantities.entries()
    ).map(([productId, quantity]) => ({
      productId,
      quantity,
    }));

    const transferNumber =
      `TRF-${Date.now()}-${randomUUID()
        .slice(0, 8)
        .toUpperCase()}`;

    const transfer = await prisma.$transaction(
      async (tx: TransactionClient) => {
        /*
         * Validar as duas cantinas dentro da transação
         * e sempre dentro da empresa autenticada.
         */
        const [source, destination] = await Promise.all([
          tx.cantina.findFirst({
            where: {
              id: sourceId,
              companyId: session.companyId,
              status: "ACTIVE",
            },
          }),

          tx.cantina.findFirst({
            where: {
              id: destinationId,
              companyId: session.companyId,
              status: "ACTIVE",
            },
          }),
        ]);

        if (!source) {
          throw new Error("SOURCE_CANTINA_INVALID");
        }

        if (!destination) {
          throw new Error("DESTINATION_CANTINA_INVALID");
        }

        const productIds = cleanItems.map(
          (item) => item.productId
        );

        /*
         * Consultar o stock físico da cantina de origem.
         */
        const sourceStocks =
          await tx.cantinaStock.findMany({
            where: {
              companyId: session.companyId,
              cantinaId: sourceId,
              productId: {
                in: productIds,
              },
            },
            include: {
              product: true,
            },
          });

        const stockMap = new Map(
          sourceStocks.map((stock) => [
            stock.productId,
            stock,
          ])
        );

        /*
         * Validar quantidades antes de criar o documento.
         */
        for (const item of cleanItems) {
          const stock = stockMap.get(item.productId);

          if (
            !stock ||
            stock.quantity < item.quantity
          ) {
            throw new Error(
              `STOCK_INSUFFICIENT:${stock?.product.name || item.productId}`
            );
          }
        }

        /*
         * Criar o documento de transferência.
         *
         * A origem fica identificada nas notas.
         * O movimento TRANSFER_OUT também permite
         * recuperar a origem através do referenceId.
         */
        const documentNotes = [
          `Origem: ${source.name} [${source.id}]`,
          notes?.trim(),
        ]
          .filter(Boolean)
          .join("\n");

        const createdTransfer =
          await tx.stockTransfer.create({
            data: {
              companyId: session.companyId,
              destinationId,
              responsibleId: session.userId,
              transferNumber,
              status: "COMPLETED",
              notes: documentNotes || null,
              receivedAt: new Date(),
            },
          });

        /*
         * Transferir cada produto.
         */
        for (const item of cleanItems) {
          const transferItem =
            await tx.stockTransferItem.create({
              data: {
                transferId: createdTransfer.id,
                productId: item.productId,
                quantity: item.quantity,
              },
            });

          /*
           * 1. Transferência FIFO.
           * Debita os lotes da origem e cria
           * os lotes correspondentes no destino.
           */
          await transferBatchesBetweenCantinas({
            tx: tx as unknown as FifoTx,
            companyId: session.companyId,
            productId: item.productId,
            sourceId,
            destinationId,
            quantity: item.quantity,
            transferItemId: transferItem.id,
          });

          /*
           * 2. Diminuir o stock físico da origem.
           *
           * A condição quantity >= item.quantity
           * protege contra stock insuficiente concorrente.
           */
          const sourceUpdate =
            await tx.cantinaStock.updateMany({
              where: {
                companyId: session.companyId,
                cantinaId: sourceId,
                productId: item.productId,
                quantity: {
                  gte: item.quantity,
                },
              },
              data: {
                quantity: {
                  decrement: item.quantity,
                },
              },
            });

          if (sourceUpdate.count !== 1) {
            throw new Error("STOCK_CONCURRENT_CONFLICT");
          }

          /*
           * 3. Aumentar o stock físico do destino.
           */
          await tx.cantinaStock.upsert({
            where: {
              cantinaId_productId: {
                cantinaId: destinationId,
                productId: item.productId,
              },
            },
            update: {
              quantity: {
                increment: item.quantity,
              },
            },
            create: {
              companyId: session.companyId,
              cantinaId: destinationId,
              productId: item.productId,
              quantity: item.quantity,
            },
          });

          /*
           * 4. Registar saída da cantina de origem.
           */
          await tx.stockMovement.create({
            data: {
              companyId: session.companyId,
              productId: item.productId,
              userId: session.userId,
              cantinaId: sourceId,
              type: "TRANSFER_OUT",
              quantity: item.quantity,
              referenceId: createdTransfer.id,
              reason:
                `Transferência para ${destination.name}`,
            },
          });

          /*
           * 5. Registar entrada na cantina de destino.
           */
          await tx.stockMovement.create({
            data: {
              companyId: session.companyId,
              productId: item.productId,
              userId: session.userId,
              cantinaId: destinationId,
              type: "TRANSFER_IN",
              quantity: item.quantity,
              referenceId: createdTransfer.id,
              reason:
                `Transferência recebida de ${source.name}`,
            },
          });
        }

        return createdTransfer;
      },
      {
        maxWait: 10_000,
        timeout: 60_000,
      }
    );

    return NextResponse.json({
      message:
        "Transferência entre cantinas concluída com sucesso.",
      transfer,
    });
  } catch (error) {
    console.error(
      "ERRO NA TRANSFERÊNCIA ENTRE CANTINAS:",
      error
    );

    if (error instanceof Error) {
      if (
        error.message.startsWith("STOCK_INSUFFICIENT")
      ) {
        return NextResponse.json(
          {
            message:
              `Stock físico insuficiente na cantina de origem para ${error.message.split(":")[1] || "este produto"}.`,
          },
          { status: 400 }
        );
      }

      if (
        error.message === "FIFO_STOCK_INSUFFICIENT"
      ) {
        return NextResponse.json(
          {
            message:
              "Stock FIFO insuficiente na cantina de origem. A transferência foi cancelada sem alterar os stocks.",
          },
          { status: 400 }
        );
      }

      if (
        error.message === "SOURCE_CANTINA_INVALID"
      ) {
        return NextResponse.json(
          {
            message:
              "A cantina de origem não foi encontrada ou está inativa.",
          },
          { status: 404 }
        );
      }

      if (
        error.message === "DESTINATION_CANTINA_INVALID"
      ) {
        return NextResponse.json(
          {
            message:
              "A cantina de destino não foi encontrada ou está inativa.",
          },
          { status: 404 }
        );
      }

      if (error.message === "TRANSFER_INVALID") {
        return NextResponse.json(
          {
            message:
              "Os dados da transferência são inválidos.",
          },
          { status: 400 }
        );
      }

      if (
        error.message === "STOCK_CONCURRENT_CONFLICT"
      ) {
        return NextResponse.json(
          {
            message:
              "O stock foi alterado por outra operação durante a transferência. Atualize os stocks e tente novamente.",
          },
          { status: 409 }
        );
      }
    }

    return NextResponse.json(
      {
        message:
          "Erro ao transferir produtos entre cantinas.",
      },
      { status: 500 }
    );
  }
}
