"use client";

import {
  useEffect,
  useState,
} from "react";

import Link from "next/link";

import {
  useRouter,
} from "next/navigation";

import {
  Boxes,
  ChartNoAxesCombined,
  Target,
  Network,
  X,
  Loader2,
  type LucideIcon,
} from "lucide-react";

/*
 * ============================================================
 * TYPES
 * ============================================================
 */

type AnalysisModule =
  | "stock"
  | "goals";

type Module = {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  icon: LucideIcon;
  accent: string;
  soft: string;
};

type Cantina = {
  id: string;
  name: string;
  code: string;
};

type CantinaResponse = {
  cantinas?: Cantina[];
  message?: string;
};

/*
 * ============================================================
 * MODULES
 * ============================================================
 */

const modules: Module[] = [
  {
    id: "01",
    title: "Stock e compras",
    subtitle: "Previsão e otimização de compras",
    href: "/conseil-gestion/stock",
    icon: Boxes,
    accent: "#087F68",
    soft: "#DDF3EB",
  },

  {
    id: "02",
    title: "Expansão e investimentos",
    subtitle: "Viabilidade e crescimento",
    href: "/conseil-gestion/expansao",
    icon: ChartNoAxesCombined,
    accent: "#B67519",
    soft: "#FFF0D2",
  },

  {
    id: "03",
    title: "Metas e desempenho",
    subtitle: "Objetivos e resultados",
    href: "/conseil-gestion/metas",
    icon: Target,
    accent: "#2455A0",
    soft: "#E1EBFC",
  },
];

/*
 * ============================================================
 * MODULE CARD
 * ============================================================
 */

function ModuleCard({
  module,
  onSelect,
}: {
  module: Module;
  onSelect: (
    module: AnalysisModule
  ) => void;
}) {
  const Icon =
    module.icon;

  const cardClass =
    "group relative flex h-[112px] w-full items-center " +
    "gap-4 overflow-hidden rounded-xl border border-[#CCD8E3] " +
    "bg-white px-5 text-left shadow-[0_2px_9px_rgba(12,40,65,0.07)] " +
    "transition-all duration-200 hover:border-[#819FB6] " +
    "hover:shadow-[0_6px_22px_rgba(12,40,65,0.12)] " +
    "focus-visible:outline-2 focus-visible:outline-offset-2 " +
    "focus-visible:outline-[#123A5C]";

  const content = (
    <>
      <div
        className="absolute inset-y-0 left-0 w-[4px]"
        style={{
          backgroundColor:
            module.accent,
        }}
      />

      <div
        className="absolute bottom-0 left-0 right-0 h-[4px]"
        style={{
          backgroundColor:
            module.accent,
        }}
      />

      <div
        className="flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-[13px]"
        style={{
          color:
            module.accent,

          backgroundColor:
            module.soft,
        }}
      >
        <Icon
          size={30}
          strokeWidth={1.8}
        />
      </div>

      <div className="min-w-0 flex-1">
        <h2 className="text-[16px] font-semibold leading-tight text-[#142E43]">
          {module.title}
        </h2>

        <p className="mt-1 text-[12px] leading-relaxed text-[#60778D]">
          {module.subtitle}
        </p>
      </div>
    </>
  );

  /*
   * Stock e Metas:
   * primeiro escolhemos uma cantina.
   */
  if (
    module.id === "01" ||
    module.id === "03"
  ) {
    return (
      <button
        type="button"
        onClick={() =>
          onSelect(
            module.id === "01"
              ? "stock"
              : "goals"
          )
        }
        className={
          cardClass
        }
      >
        {content}
      </button>
    );
  }

  /*
   * Expansão:
   * por enquanto continua direta.
   */
  return (
    <Link
      href={module.href}
      className={
        cardClass
      }
    >
      {content}
    </Link>
  );
}

/*
 * ============================================================
 * MILLENOR CORE
 * ============================================================
 */

function MillenorCore() {
  return (
    <div className="relative z-10 flex h-[116px] w-full flex-col items-center justify-center rounded-[15px] border-2 border-[#123A5C] bg-white px-4 shadow-[0_3px_14px_rgba(15,35,55,0.08)]">
      <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#DFEBF3] text-[#123A5C]">
        <Network
          size={20}
          strokeWidth={1.9}
        />
      </div>

      <h1 className="text-center text-[25px] font-bold tracking-[-0.04em] text-[#123A5C]">
        Millenor
      </h1>
    </div>
  );
}

/*
 * ============================================================
 * CONNECTIONS
 * ============================================================
 */

function Connections() {
  return (
    <svg
      viewBox="0 0 120 390"
      preserveAspectRatio="none"
      className="block h-full w-full overflow-visible"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M0 195 C65 195 45 68 120 68"
        stroke="#087F68"
        strokeWidth="3"
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
      />

      <path
        d="M0 195 H120"
        stroke="#B67519"
        strokeWidth="3"
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
      />

      <path
        d="M0 195 C65 195 45 322 120 322"
        stroke="#2455A0"
        strokeWidth="3"
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
      />
    </svg>
  );
}

/*
 * ============================================================
 * MIND MAP
 * ============================================================
 */

function MindMap({
  onSelect,
}: {
  onSelect: (
    module: AnalysisModule
  ) => void;
}) {
  return (
    <div className="grid h-[390px] w-[1040px] grid-cols-[36%_12%_52%] items-center">
      <div className="relative z-10 flex h-full items-center">
        <MillenorCore />
      </div>

      <div className="h-full min-w-0">
        <Connections />
      </div>

      <div className="relative z-10 flex h-full min-w-0 flex-col justify-between py-[12px]">
        {modules.map(
          (module) => (
            <ModuleCard
              key={
                module.id
              }
              module={
                module
              }
              onSelect={
                onSelect
              }
            />
          )
        )}
      </div>
    </div>
  );
}

/*
 * ============================================================
 * SIMPLE CANTINA SELECTOR
 * ============================================================
 */

function CantinaSelector({
  open,
  module,
  cantinas,
  loading,
  error,
  onClose,
  onContinue,
}: {
  open: boolean;

  module:
    | AnalysisModule
    | null;

  cantinas:
    Cantina[];

  loading:
    boolean;

  error:
    string;

  onClose:
    () => void;

  onContinue: (
    cantinaId: string
  ) => void;
}) {
  const [
    cantinaId,
    setCantinaId,
  ] = useState("");

  if (!open) {
    return null;
  }

  return (
    // continua exatamente com o JSX que já tens
    <div
      className="
        fixed
        inset-0
        z-50
        flex
        items-center
        justify-center
        bg-black/20
        p-4
      "
    >
      <div
        className="
          w-full
          max-w-[430px]
          rounded-[18px]
          border
          border-[#DCE5EC]
          bg-white
          shadow-[0_18px_50px_rgba(20,46,67,0.18)]
        "
      >
        {/* HEADER */}

        <div
          className="
            flex
            items-center
            justify-between
            border-b
            border-[#E8EEF2]
            px-5
            py-4
          "
        >
          <div>
            <h2
              className="
                text-[17px]
                font-semibold
                text-[#142E43]
              "
            >
              Selecionar cantina
            </h2>

            <p
              className="
                mt-0.5
                text-[12px]
                text-[#708598]
              "
            >
              Escolha a cantina que deseja analisar.
            </p>
          </div>

          <button
            type="button"
            onClick={
              onClose
            }
            className="
              rounded-lg
              p-1.5
              text-[#8396A5]
              hover:bg-[#F3F6F8]
            "
            aria-label="Fechar"
          >
            <X
              size={18}
            />
          </button>
        </div>

        {/* BODY */}

        <div
          className="
            px-5
            py-5
          "
        >
          {loading ? (
            <div
              className="
                flex
                items-center
                justify-center
                gap-2
                py-6
                text-sm
                text-[#71879A]
              "
            >
              <Loader2
                size={18}
                className="animate-spin"
              />

              A carregar cantinas...
            </div>
          ) : error ? (
            <div
              className="
                rounded-lg
                border
                border-red-100
                bg-red-50
                px-3
                py-3
                text-sm
                text-red-700
              "
            >
              {error}
            </div>
          ) : (
            <>
              <label
                htmlFor="cantina"
                className="
                  mb-2
                  block
                  text-[12px]
                  font-semibold
                  text-[#445D70]
                "
              >
                Cantina
              </label>

              <select
                id="cantina"
                value={
                  cantinaId
                }
                onChange={(
                  event
                ) =>
                  setCantinaId(
                    event.target
                      .value
                  )
                }
                className="
                  h-11
                  w-full
                  rounded-[10px]
                  border
                  border-[#CDD8E1]
                  bg-white
                  px-3
                  text-sm
                  text-[#203B50]
                  outline-none
                  transition
                  focus:border-[#123A5C]
                  focus:ring-2
                  focus:ring-[#123A5C]/10
                "
              >
                <option value="">
                  Seleciona uma cantina
                </option>

                {cantinas.map(
                  (
                    cantina
                  ) => (
                    <option
                      key={
                        cantina.id
                      }
                      value={
                        cantina.id
                      }
                    >
                      {
                        cantina.name
                      }
                      {cantina.code
                        ? ` (${cantina.code})`
                        : ""}
                    </option>
                  )
                )}
              </select>
              {cantinas.length === 0 && (
                <p
                  className="
                    mt-2
                    text-[12px]
                    text-[#8496A4]
                  "
                >
                  Nenhuma cantina ativa encontrada.
                </p>
              )}
            </>
          )}
        </div>

        {/* FOOTER */}

        <div
          className="
            flex
            justify-end
            gap-2
            border-t
            border-[#E8EEF2]
            px-5
            py-4
          "
        >
          <button
            type="button"
            onClick={
              onClose
            }
            className="
              rounded-[9px]
              border
              border-[#D8E1E7]
              bg-white
              px-4
              py-2
              text-sm
              font-medium
              text-[#536A7C]
              hover:bg-[#F7F9FA]
            "
          >
            Cancelar
          </button>

          <button
            type="button"
            disabled={
              !cantinaId ||
              loading ||
              Boolean(
                error
              )
            }
            onClick={() => {
              if (
                !cantinaId
              ) {
                return;
              }

              onContinue(
                cantinaId
              );
            }}
            className="
              rounded-[9px]
              bg-[#123A5C]
              px-4
              py-2
              text-sm
              font-semibold
              text-white
              hover:bg-[#0F324F]
              disabled:cursor-not-allowed
              disabled:opacity-40
            "
          >
            Continuar
          </button>
        </div>
      </div>
    </div>
  );
}

/*
 * ============================================================
 * PAGE
 * ============================================================
 */

export default function HomePage() {
  const router =
    useRouter();

  const [
    selectedModule,
    setSelectedModule,
  ] =
    useState<
      AnalysisModule | null
    >(null);

  const [
    cantinas,
    setCantinas,
  ] =
    useState<
      Cantina[]
    >([]);

  const [
    loadingCantinas,
    setLoadingCantinas,
  ] =
    useState(
      true
    );

  const [
    cantinasError,
    setCantinasError,
  ] =
    useState("");

  /*
   * ==========================================================
   * CARREGAR CANTINAS REAIS
   * ==========================================================
   *
   * Sem cantinaId, esta API devolve apenas:
   *
   * {
   *   cantinas: [...]
   *   analysis: null
   * }
   */

  useEffect(() => {
    async function loadCantinas() {
      setLoadingCantinas(
        true
      );

      setCantinasError(
        ""
      );

      try {
        const response =
          await fetch(
            "/api/conseil-gestion/stock",
            {
              cache:
                "no-store",
            }
          );

        const json =
          (await response.json()) as CantinaResponse;

        if (
          !response.ok
        ) {
          setCantinasError(
            json.message ||
              "Erro ao carregar as cantinas."
          );

          return;
        }

        setCantinas(
          Array.isArray(
            json.cantinas
          )
            ? json.cantinas
            : []
        );
      } catch {
        setCantinasError(
          "Não foi possível carregar as cantinas."
        );
      } finally {
        setLoadingCantinas(
          false
        );
      }
    }

    void loadCantinas();
  }, []);

  /*
   * ==========================================================
   * OPEN MODULE
   * ==========================================================
   */

  function openModule(
    cantinaId: string
  ) {
    if (
      !selectedModule
    ) {
      return;
    }

    /*
     * STOCK E COMPRAS
     */
    if (
      selectedModule ===
      "stock"
    ) {
      router.push(
        `/conseil-gestion/stock?cantinaId=${encodeURIComponent(
          cantinaId
        )}`
      );

      setSelectedModule(
        null
      );

      return;
    }

    /*
     * METAS E DESEMPENHO
     */
    if (
      selectedModule ===
      "goals"
    ) {
      router.push(
        `/conseil-gestion/metas?cantinaId=${encodeURIComponent(
          cantinaId
        )}`
      );

      setSelectedModule(
        null
      );
    }
  }

  /*
   * ==========================================================
   * RENDER
   * ==========================================================
   */

  return (
    <>
      <div className="flex min-h-[calc(100vh-110px)] w-full items-center justify-center">

        {/* DESKTOP */}

        <div
            className="relative hidden lg:block"
            style={{
              width: 884,
              height: 332,
            }}
          >
            <div
              className="absolute left-0 top-0 origin-top-left"
              style={{
                transform: "scale(0.95)",
              }}
            >
            <MindMap
              onSelect={
                setSelectedModule
              }
            />
          </div>
        </div>

        {/* MOBILE */}

        <div className="flex w-full max-w-[460px] flex-col items-center px-2 py-8 lg:hidden">
          <div className="w-full">
            <MillenorCore />
          </div>

          <div className="h-7 w-[2px] bg-[#123A5C]" />

          <div className="flex w-full flex-col gap-3">
            {modules.map(
              (
                module
              ) => (
                <ModuleCard
                  key={
                    module.id
                  }
                  module={
                    module
                  }
                  onSelect={
                    setSelectedModule
                  }
                />
              )
            )}
          </div>
        </div>
      </div>

      {/* SELECTOR */}

      <CantinaSelector
        key={
          selectedModule ??
          "closed"
        }
        open={
          selectedModule !==
          null
        }
        module={
          selectedModule
        }
        cantinas={
          cantinas
        }
        loading={
          loadingCantinas
        }
        error={
          cantinasError
        }
        onClose={() =>
          setSelectedModule(
            null
          )
        }
        onContinue={
          openModule
        }
      />
    </>
  );
}