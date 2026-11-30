import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  requireAdmin,
} from "@/lib/auth";

import {
  analyzeCantinaStock,
  listCompanyCantinas,
} from "@/lib/intelligence/norbee-data";

function parsePositiveInteger(
  value: string | null
): number | null {
  if (
    value === null ||
    value.trim() === ""
  ) {
    return null;
  }

  const parsed =
    Number(value);

  if (
    !Number.isInteger(parsed) ||
    parsed <= 0
  ) {
    return null;
  }

  return parsed;
}

function parseServiceLevel(
  value: string | null
): number | null {
  if (
    value === null ||
    value.trim() === ""
  ) {
    return null;
  }

  const parsed =
    Number(value);

  if (
    !Number.isFinite(parsed) ||
    parsed <= 0 ||
    parsed >= 1
  ) {
    return null;
  }

  return parsed;
}

export async function GET(
  request: NextRequest
) {
  try {
    /*
     * ==========================================================
     * AUTENTICAÇÃO
     * ==========================================================
     */

    const session =
      await requireAdmin();

    /*
     * Sempre buscar as filiais através
     * da empresa autenticada.
     */
    const cantinas =
      await listCompanyCantinas(
        session.companyId
      );

    const searchParams =
      request.nextUrl
        .searchParams;

    const cantinaId =
      searchParams
        .get("cantinaId")
        ?.trim() || "";

    /*
     * ==========================================================
     * SEM CANTINA SELECIONADA
     * ==========================================================
     *
     * A página pode chamar simplesmente:
     *
     * GET /api/conseil-gestion/stock
     *
     * para carregar as filiais.
     */

    if (!cantinaId) {
      return NextResponse.json({
        cantinas,
        analysis:
          null,
      });
    }

    /*
     * ==========================================================
     * PARÂMETROS DE GESTÃO
     * ==========================================================
     *
     * Não inventamos valores.
     *
     * Quando queremos executar análise,
     * estes parâmetros devem vir
     * explicitamente da interface.
     */

    const forecastHorizonDays =
      parsePositiveInteger(
        searchParams.get(
          "forecastHorizonDays"
        )
      );

    const leadTimeDays =
      parsePositiveInteger(
        searchParams.get(
          "leadTimeDays"
        )
      );

    const reviewDays =
      parsePositiveInteger(
        searchParams.get(
          "reviewDays"
        )
      );

    const serviceLevel =
      parseServiceLevel(
        searchParams.get(
          "serviceLevel"
        )
      );

    const packSize =
      parsePositiveInteger(
        searchParams.get(
          "packSize"
        )
      ) || 1;

    /*
     * ==========================================================
     * VALIDAR PARÂMETROS
     * ==========================================================
     */

    if (
      forecastHorizonDays ===
      null
    ) {
      return NextResponse.json(
        {
          message:
            "Horizonte de previsão inválido.",
        },
        {
          status: 400,
        }
      );
    }

    if (
      leadTimeDays ===
      null
    ) {
      return NextResponse.json(
        {
          message:
            "Prazo de reposição inválido.",
        },
        {
          status: 400,
        }
      );
    }

    if (
      reviewDays ===
      null
    ) {
      return NextResponse.json(
        {
          message:
            "Período de revisão inválido.",
        },
        {
          status: 400,
        }
      );
    }

    if (
      serviceLevel ===
      null
    ) {
      return NextResponse.json(
        {
          message:
            "Nível de serviço inválido.",
        },
        {
          status: 400,
        }
      );
    }

    /*
     * ==========================================================
     * ANÁLISE
     * ==========================================================
     */

    const analysis =
      await analyzeCantinaStock({
        companyId:
          session.companyId,

        cantinaId,

        forecastHorizonDays,

        leadTimeDays,

        reviewDays,

        serviceLevel,

        packSize,
      });

    return NextResponse.json({
      cantinas,
      analysis,
    });
  } catch (error) {
    console.error(
      "ERRO CONSELHO GESTÃO STOCK:",
      error
    );

    if (
      error instanceof Error
    ) {
      if (
        error.message ===
        "INTELLIGENCE_CANTINA_NOT_FOUND"
      ) {
        return NextResponse.json(
          {
            message:
              "Filial não encontrada ou não pertence à empresa.",
          },
          {
            status: 404,
          }
        );
      }

      if (
        error.message ===
        "FORECAST_HISTORY_INSUFFICIENT"
      ) {
        return NextResponse.json(
          {
            message:
              "Histórico insuficiente para calcular a previsão.",
          },
          {
            status: 400,
          }
        );
      }

      if (
        error.message ===
        "INVENTORY_HISTORY_INSUFFICIENT"
      ) {
        return NextResponse.json(
          {
            message:
              "Histórico insuficiente para analisar a reposição.",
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
          "Erro ao calcular a análise de stock.",
      },
      {
        status: 500,
      }
    );
  }
}