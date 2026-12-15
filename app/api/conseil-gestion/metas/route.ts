import {
  NextRequest,
  NextResponse,
} from "next/server";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

/*
 * ============================================================
 * TYPES
 * ============================================================
 */

type Metric =
  | "sales"
  | "costs"
  | "profit";

type GoalType =
  | "monthly"
  | "annual";

type MonthlyScope =
  | "all"
  | "specific";

type GoalPayload = {
  type?: string;
  year?: number | string;
  scope?: string | null;
  month?: number | string | null;
  value?: number | string;
};

type PutBody = {
  cantinaId?: string;
  metric?: string;
  goal?: GoalPayload;
};

type SerializedGoal = {
  type: GoalType;
  year: number;
  scope: MonthlyScope | null;
  month: number | null;
  value: number;
};

/*
 * ============================================================
 * HELPERS
 * ============================================================
 */

function isMetric(
  value: string
): value is Metric {
  return (
    value === "sales" ||
    value === "costs" ||
    value === "profit"
  );
}

function isGoalType(
  value: string
): value is GoalType {
  return (
    value === "monthly" ||
    value === "annual"
  );
}

function isMonthlyScope(
  value: string
): value is MonthlyScope {
  return (
    value === "all" ||
    value === "specific"
  );
}

/*
 * ============================================================
 * GET
 * ============================================================
 *
 * GET /api/conseil-gestion/metas?cantinaId=...
 *
 * Carrega as metas guardadas na base de dados
 * para a cantina selecionada.
 */

export async function GET(
  request: NextRequest
) {
  try {
    /*
     * Apenas ADMIN pode aceder ao módulo
     * Norbee Intelligence atualmente.
     */
    const session =
      await requireAdmin();

    const cantinaId =
      request.nextUrl.searchParams
        .get("cantinaId")
        ?.trim() || "";

    /*
     * ========================================================
     * VALIDAR CANTINA
     * ========================================================
     */

    if (!cantinaId) {
      return NextResponse.json(
        {
          message:
            "Nenhuma cantina foi selecionada.",
        },
        {
          status: 400,
        }
      );
    }

    /*
     * Segurança multiempresa.
     *
     * Não basta receber o cantinaId pelo browser.
     * Confirmamos que a cantina pertence realmente
     * à empresa do utilizador autenticado.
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
     * ========================================================
     * CARREGAR METAS
     * ========================================================
     */

    const rows =
      await prisma.businessGoal.findMany({
        where: {
          companyId:
            session.companyId,

          cantinaId:
            cantina.id,
        },

        orderBy: {
          metric:
            "asc",
        },
      });

    /*
     * A página trabalha sempre com estes
     * três indicadores.
     *
     * Se ainda não houver uma meta na BD,
     * devolvemos null.
     */
    const goals: Record<
      Metric,
      SerializedGoal | null
    > = {
      sales: null,
      costs: null,
      profit: null,
    };

    for (const row of rows) {
      /*
       * O campo metric é String no Prisma.
       *
       * Fazemos primeiro a conversão e depois
       * validamos para TypeScript saber que
       * só pode ser:
       *
       * sales | costs | profit
       */
      const metric =
        String(
          row.metric
        );

      if (
        !isMetric(
          metric
        )
      ) {
        continue;
      }

      const type: GoalType =
        row.type ===
        "annual"
          ? "annual"
          : "monthly";

      const scope:
        | MonthlyScope
        | null =
        row.scope ===
        "specific"
          ? "specific"
          : row.scope ===
              "all"
            ? "all"
            : null;

      goals[metric] = {
        type,

        year:
          Number(
            row.year
          ),

        scope,

        month:
          row.month ===
          null
            ? null
            : Number(
                row.month
              ),

        value:
          Number(
            row.value
          ),
      };
    }

    /*
     * ========================================================
     * RESPONSE
     * ========================================================
     */

    return NextResponse.json({
      cantina: {
        id:
          cantina.id,

        name:
          cantina.name,

        code:
          cantina.code,
      },

      goals,
    });
  } catch (error) {
    console.error(
      "GET /api/conseil-gestion/metas",
      error
    );

    if (
      error instanceof
        Error &&
      error.message ===
        "UNAUTHORIZED"
    ) {
      return NextResponse.json(
        {
          message:
            "Sessão não autorizada.",
        },
        {
          status: 401,
        }
      );
    }

    return NextResponse.json(
      {
        message:
          "Não foi possível carregar as metas.",
      },
      {
        status: 500,
      }
    );
  }
}

/*
 * ============================================================
 * PUT
 * ============================================================
 *
 * PUT /api/conseil-gestion/metas
 *
 * Cria uma nova meta ou atualiza
 * a meta existente.
 *
 * Existe apenas uma meta ativa
 * por:
 *
 * companyId + cantinaId + metric
 */

export async function PUT(
  request: NextRequest
) {
  try {
    const session =
      await requireAdmin();

    const body =
      (await request.json()) as PutBody;

    const cantinaId =
      String(
        body.cantinaId ||
          ""
      ).trim();

    const metric =
      String(
        body.metric ||
          ""
      ).trim();

    const goal =
      body.goal;

    /*
     * ========================================================
     * VALIDAR CANTINA
     * ========================================================
     */

    if (!cantinaId) {
      return NextResponse.json(
        {
          message:
            "Nenhuma cantina foi selecionada.",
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
          id:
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
     * VALIDAR INDICADOR
     * ========================================================
     */

    if (
      !isMetric(
        metric
      )
    ) {
      return NextResponse.json(
        {
          message:
            "Indicador de meta inválido.",
        },
        {
          status: 400,
        }
      );
    }

    /*
     * ========================================================
     * VALIDAR META
     * ========================================================
     */

    if (!goal) {
      return NextResponse.json(
        {
          message:
            "Os dados da meta são obrigatórios.",
        },
        {
          status: 400,
        }
      );
    }

    /*
     * ========================================================
     * TYPE
     * ========================================================
     */

    const type =
      String(
        goal.type ||
          ""
      ).trim();

    if (
      !isGoalType(
        type
      )
    ) {
      return NextResponse.json(
        {
          message:
            "Tipo de meta inválido.",
        },
        {
          status: 400,
        }
      );
    }

    /*
     * ========================================================
     * YEAR
     * ========================================================
     */

    const year =
      Number(
        goal.year
      );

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
            "Ano da meta inválido.",
        },
        {
          status: 400,
        }
      );
    }

    /*
     * ========================================================
     * VALUE
     * ========================================================
     */

    const value =
      Number(
        goal.value
      );

    if (
      !Number.isFinite(
        value
      ) ||
      value < 0
    ) {
      return NextResponse.json(
        {
          message:
            "Valor da meta inválido.",
        },
        {
          status: 400,
        }
      );
    }

    /*
     * ========================================================
     * MONTHLY PARAMETERS
     * ========================================================
     */

    let scope:
      | MonthlyScope
      | null =
      null;

    let month:
      | number
      | null =
      null;

    if (
      type ===
      "monthly"
    ) {
      const rawScope =
        String(
          goal.scope ||
            ""
        ).trim();

      if (
        !isMonthlyScope(
          rawScope
        )
      ) {
        return NextResponse.json(
          {
            message:
              "Âmbito mensal inválido.",
          },
          {
            status: 400,
          }
        );
      }

      scope =
        rawScope;

      const parsedMonth =
        Number(
          goal.month
        );

      if (
        !Number.isInteger(
          parsedMonth
        ) ||
        parsedMonth < 1 ||
        parsedMonth > 12
      ) {
        return NextResponse.json(
          {
            message:
              "Mês da meta inválido.",
          },
          {
            status: 400,
          }
        );
      }

      month =
        parsedMonth;
    }

    /*
     * ========================================================
     * UPSERT
     * ========================================================
     *
     * O @@unique do schema:
     *
     * companyId + cantinaId + metric
     *
     * permite fazer upsert.
     *
     * Se já existe:
     *   UPDATE
     *
     * Se não existe:
     *   CREATE
     */

    const saved =
      await prisma.businessGoal.upsert({
        where: {
          companyId_cantinaId_metric: {
            companyId:
              session.companyId,

            cantinaId:
              cantina.id,

            metric,
          },
        },

        update: {
          type,

          year,

          scope,

          month,

          value,
        },

        create: {
          companyId:
            session.companyId,

          cantinaId:
            cantina.id,

          metric,

          type,

          year,

          scope,

          month,

          value,
        },
      });

    /*
     * ========================================================
     * RESPONSE
     * ========================================================
     */

    return NextResponse.json({
      success:
        true,

      goal: {
        metric:
          saved.metric,

        type:
          saved.type,

        year:
          saved.year,

        scope:
          saved.scope,

        month:
          saved.month,

        value:
          Number(
            saved.value
          ),
      },
    });
  } catch (error) {
    console.error(
      "PUT /api/conseil-gestion/metas",
      error
    );

    if (
      error instanceof
        Error &&
      error.message ===
        "UNAUTHORIZED"
    ) {
      return NextResponse.json(
        {
          message:
            "Sessão não autorizada.",
        },
        {
          status: 401,
        }
      );
    }

    return NextResponse.json(
      {
        message:
          "Não foi possível guardar a meta.",
      },
      {
        status: 500,
      }
    );
  }
}