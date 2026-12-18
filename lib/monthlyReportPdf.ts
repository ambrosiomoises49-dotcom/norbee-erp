import jsPDF from "jspdf";

/*
 * ============================================================
 * TIPOS (estruturais: os tipos da página são compatíveis)
 * ============================================================
 */

export type ReportSaleItem = {
  id: string;
  quantity: number;
  unitCost?: string;
  totalPrice?: string;
  product?: { id: string; name: string };
};

export type ReportSale = {
  id: string;
  subtotal: string;
  taxAmount?: string;
  totalAmount: string;
  createdAt: string;
  items?: ReportSaleItem[];
};

export type ReportCost = {
  amount: string;
  costDate: string;
};

export type ReportEmployee = {
  salary: string;
  status: string;
};

export type ReportDeadStock = {
  quantity: number;
  daysWithoutSale?: number;
  product?: { name: string };
};

export type MonthlyReportInput = {
  cantina: {
    name: string;
    code: string;
    location: string | null;
  };
  sales: ReportSale[];
  costs: ReportCost[];
  employees?: ReportEmployee[];
  deadStock: ReportDeadStock[];
  year: number;
  monthIndex: number;
  currency: string;
  locale: string;

  /*
   * Se true, soma os salários dos funcionários não inativos
   * aos custos operacionais. Por defeito não soma (assume-se
   * que os salários já são registados na tabela de custos).
   */
  includeSalaries?: boolean;
};

/*
 * ============================================================
 * CORES
 * ============================================================
 */

const NAVY = "#123A5C";
const INK = "#17364D";
const MUTED = "#667D90";
const LINE = "#DCE4EB";
const TRACK = "#E8EEF3";
const LBLUE = "#9CC3EE";
const BLUE = "#1F5FBF";
const GREEN = "#087F68";
const PURPLE = "#6A4DBA";
const ORANGE = "#C96A12";
const RED = "#B73D35";
const WHITE = "#FFFFFF";

/* Mesmas cores do gráfico de ticket médio da aplicação */
const TICKET_COLORS = ["#EF4444", "#F59E0B", "#3B82F6", "#16A34A"];

/*
 * ============================================================
 * PÁGINA A4 (pt, origem no canto superior esquerdo)
 * ============================================================
 */

const W = 595.28;
const M = 28;
const CW = W - 2 * M;
const G = 12;

export function buildMonthlyReportPdf(
  input: MonthlyReportInput
): jsPDF {
  const {
    cantina,
    sales,
    costs,
    employees = [],
    deadStock,
    year,
    monthIndex,
    currency,
    locale,
    includeSalaries = false,
  } = input;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
  });

  /*
   * ==========================================================
   * FORMATAÇÃO
   *
   * A fonte padrão do jsPDF não tem o espaço fino (U+202F)
   * nem o sinal de menos (U+2212) que o Intl usa em alguns
   * idiomas. Normalizamos para espaço e hífen normais.
   * ==========================================================
   */

  const unit = currency === "AOA" ? "Kz" : currency;

  const clean = (value: string) =>
    value
      .replace(/[\u00A0\u202F\u2009\u2007]/g, " ")
      .replace(/\u2212/g, "-");

  const num = (value: number, decimals = 0) =>
    clean(
      new Intl.NumberFormat(locale, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
        useGrouping: "always" as unknown as boolean,
      }).format(Number.isFinite(value) ? value : 0)
    );

  const money = (value: number, decimals?: number) => {
    const dec =
      decimals ?? (currency === "AOA" ? 0 : 2);

    const safe = Number.isFinite(value) ? value : 0;

    if (currency === "AOA") {
      return `${num(safe, dec)} Kz`;
    }

    return clean(
      new Intl.NumberFormat(locale, {
        style: "currency",
        currency,
        minimumFractionDigits: dec,
        maximumFractionDigits: dec,
        useGrouping: "always" as unknown as boolean,
      }).format(safe)
    );
  };

  const pct = (value: number) => `${num(value, 1)}%`;

  const signed = (value: number) =>
    `${value > 0 ? "+" : value < 0 ? "-" : ""}${num(
      Math.abs(value),
      1
    )}%`;

  const cap = (value: string) =>
    value.charAt(0).toUpperCase() + value.slice(1);

  const monthLabel = (y: number, m: number) =>
    cap(
      new Date(y, m, 1).toLocaleString(locale, {
        month: "long",
      })
    );

  const compact = (value: number) => {
    if (value >= 1_000_000) {
      return `${num(value / 1_000_000, 1)}M`;
    }

    if (value >= 1000) {
      return `${num(value / 1000, 0)}k`;
    }

    return num(value, 0);
  };

  /*
   * ==========================================================
   * CÁLCULOS
   * ==========================================================
   */

  const prevMonth = monthIndex === 0 ? 11 : monthIndex - 1;
  const prevYear = monthIndex === 0 ? year - 1 : year;

  const monthName = monthLabel(year, monthIndex);
  const prevName = monthLabel(prevYear, prevMonth);

  function monthStats(y: number, m: number) {
    const list = sales.filter((sale) => {
      const date = new Date(sale.createdAt);

      return (
        date.getFullYear() === y && date.getMonth() === m
      );
    });

    let total = 0;
    let tax = 0;
    let cmv = 0;

    /* Semanas: 1–7, 8–14, 15–21 e 22 até ao fim do mês */
    const weeks = [0, 0, 0, 0];

    for (const sale of list) {
      const saleTotal = Number(sale.totalAmount || 0);

      total += saleTotal;
      tax += Number(sale.taxAmount || 0);

      const day = new Date(sale.createdAt).getDate();

      weeks[Math.min(3, Math.floor((day - 1) / 7))] +=
        saleTotal;

      for (const item of sale.items || []) {
        cmv +=
          Number(item.unitCost || 0) *
          Number(item.quantity || 0);
      }
    }

    return {
      list,
      total,
      tax,
      cmv,
      weeks,
      count: list.length,
    };
  }

  const cur = monthStats(year, monthIndex);
  const prev = monthStats(prevYear, prevMonth);

  const ticket = cur.count > 0 ? cur.total / cur.count : 0;
  const prevTicket =
    prev.count > 0 ? prev.total / prev.count : 0;

  const growth = (current: number, previous: number) =>
    previous > 0
      ? ((current - previous) / previous) * 100
      : null;

  const gTotal = growth(cur.total, prev.total);
  const gCount = growth(cur.count, prev.count);
  const gTicket = growth(ticket, prevTicket);

  /* Custos operacionais do mês */
  let opex = costs
    .filter((cost) => {
      const date = new Date(cost.costDate);

      return (
        date.getFullYear() === year &&
        date.getMonth() === monthIndex
      );
    })
    .reduce((sum, cost) => sum + Number(cost.amount || 0), 0);

  if (includeSalaries) {
    opex += employees
      .filter((employee) => employee.status !== "INACTIVE")
      .reduce(
        (sum, employee) => sum + Number(employee.salary || 0),
        0
      );
  }

  const gross = cur.total - cur.tax - cur.cmv;
  const net = gross - opex;

  const ofSales = (value: number) =>
    cur.total > 0 ? (value / cur.total) * 100 : 0;

  /* Top 10 por quantidade vendida */
  const productMap = new Map<
    string,
    { name: string; quantity: number }
  >();

  for (const sale of cur.list) {
    for (const item of sale.items || []) {
      const key = item.product?.id || item.id;

      const current = productMap.get(key) || {
        name: item.product?.name || "Produto desconhecido",
        quantity: 0,
      };

      current.quantity += Number(item.quantity || 0);

      productMap.set(key, current);
    }
  }

  const top10 = Array.from(productMap.values())
    .sort(
      (a, b) =>
        b.quantity - a.quantity ||
        a.name.localeCompare(b.name)
    )
    .slice(0, 10);

  /* Distribuição do ticket médio (mesmas faixas da aplicação) */
  const ranges = [
    {
      label: `< ${num(1000)} ${unit}`,
      count: 0,
    },
    {
      label: `${num(1000)} - ${num(2500)} ${unit}`,
      count: 0,
    },
    {
      label: `${num(2500)} - ${num(5000)} ${unit}`,
      count: 0,
    },
    {
      label: `> ${num(5000)} ${unit}`,
      count: 0,
    },
  ];

  for (const sale of cur.list) {
    const value = Number(sale.totalAmount || 0);

    if (value < 1000) ranges[0].count++;
    else if (value < 2500) ranges[1].count++;
    else if (value <= 5000) ranges[2].count++;
    else ranges[3].count++;
  }

  /* Stock parado (situação à data de geração) */
  const deadUnits = deadStock.reduce(
    (sum, line) => sum + Number(line.quantity || 0),
    0
  );

  /*
   * ==========================================================
   * HELPERS DE DESENHO
   * ==========================================================
   */

  type TextOptions = {
    bold?: boolean;
    italic?: boolean;
    size?: number;
    color?: string;
    align?: "left" | "right" | "center";
  };

  function applyFont(options: TextOptions) {
    doc.setFont(
      "helvetica",
      options.bold
        ? "bold"
        : options.italic
        ? "italic"
        : "normal"
    );

    doc.setFontSize(options.size ?? 9);
  }

  function txt(
    x: number,
    y: number,
    value: string,
    options: TextOptions = {}
  ) {
    applyFont(options);
    doc.setTextColor(options.color ?? INK);
    doc.text(value, x, y, {
      align: options.align ?? "left",
    });
  }

  function width(value: string, options: TextOptions) {
    applyFont(options);
    return doc.getTextWidth(value);
  }

  function fitSize(
    value: string,
    bold: boolean,
    size: number,
    maxWidth: number
  ) {
    let current = size;

    while (
      current > 6 &&
      width(value, { bold, size: current }) > maxWidth
    ) {
      current -= 0.5;
    }

    return current;
  }

  function truncate(
    value: string,
    options: TextOptions,
    maxWidth: number
  ) {
    if (width(value, options) <= maxWidth) return value;

    let result = value;

    while (
      result.length > 1 &&
      width(`${result}...`, options) > maxWidth
    ) {
      result = result.slice(0, -1);
    }

    return `${result.trimEnd()}...`;
  }

  function roundBox(
    x: number,
    y: number,
    w: number,
    h: number,
    fill?: string,
    stroke?: string,
    radius = 8
  ) {
    if (fill) doc.setFillColor(fill);

    if (stroke) {
      doc.setDrawColor(stroke);
      doc.setLineWidth(0.8);
    }

    const style = fill && stroke ? "FD" : fill ? "F" : "S";

    doc.roundedRect(x, y, w, h, radius, radius, style);
  }

  function box(
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string
  ) {
    doc.setFillColor(fill);
    doc.rect(x, y, w, h, "F");
  }

  function hline(
    x1: number,
    x2: number,
    y: number,
    color = LINE,
    lineWidth = 0.6
  ) {
    doc.setDrawColor(color);
    doc.setLineWidth(lineWidth);
    doc.line(x1, y, x2, y);
  }

  function card(x: number, y: number, w: number, h: number) {
    roundBox(x, y, w, h, WHITE, LINE, 8);
  }

  function headerBar(
    x: number,
    y: number,
    w: number,
    title: string,
    right?: string
  ) {
    roundBox(x, y, w, 26, NAVY, undefined, 8);
    box(x, y + 17, w, 9, NAVY);

    txt(x + 14, y + 17, title, {
      bold: true,
      size: 10,
      color: WHITE,
    });

    if (right) {
      txt(x + w - 14, y + 17, right, {
        size: 8,
        color: "#B9D0E3",
        align: "right",
      });
    }
  }

  function cardTitle(x: number, y: number, title: string) {
    txt(x + 14, y + 22, title, {
      bold: true,
      size: 11,
      color: NAVY,
    });
  }

  function triangle(
    x: number,
    y: number,
    up: boolean,
    color: string,
    size = 3.4
  ) {
    doc.setFillColor(color);

    if (up) {
      doc.triangle(
        x,
        y + size,
        x + 2 * size,
        y + size,
        x + size,
        y - size * 0.4,
        "F"
      );
    } else {
      doc.triangle(
        x,
        y - size * 0.4,
        x + 2 * size,
        y - size * 0.4,
        x + size,
        y + size,
        "F"
      );
    }
  }

  function ringSector(
    cx: number,
    cy: number,
    outer: number,
    inner: number,
    a0: number,
    a1: number,
    color: string
  ) {
    const steps = Math.max(
      2,
      Math.ceil((a1 - a0) / (Math.PI / 60))
    );

    const points: [number, number][] = [];

    for (let i = 0; i <= steps; i++) {
      const angle = a0 + ((a1 - a0) * i) / steps;

      points.push([
        cx + outer * Math.cos(angle),
        cy + outer * Math.sin(angle),
      ]);
    }

    for (let i = steps; i >= 0; i--) {
      const angle = a0 + ((a1 - a0) * i) / steps;

      points.push([
        cx + inner * Math.cos(angle),
        cy + inner * Math.sin(angle),
      ]);
    }

    const segments = points
      .slice(1)
      .map((point, index) => [
        point[0] - points[index][0],
        point[1] - points[index][1],
      ]);

    doc.setFillColor(color);
    doc.setDrawColor(WHITE);
    doc.setLineWidth(1.2);

    doc.lines(
      segments,
      points[0][0],
      points[0][1],
      [1, 1] as [number, number],
      "FD",
      true
    );
  }

  function niceMax(value: number) {
    if (value <= 0) return 4;

    const raw = value / 4;
    const magnitude = Math.pow(10, Math.floor(Math.log10(raw)));
    const n = raw / magnitude;

    const step =
      (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) *
      magnitude;

    return step * 4;
  }

  /*
   * ==========================================================
   * CABEÇALHO
   * ==========================================================
   */

  box(0, 0, W, 44, NAVY);

  txt(M, 29, "Millenor", {
    bold: true,
    size: 20,
    color: WHITE,
  });

  txt(W - M, 20, "Relatório Mensal", {
    bold: true,
    size: 14,
    color: WHITE,
    align: "right",
  });

  txt(
    W - M,
    33,
    `Desempenho operacional - ${cantina.name}`,
    {
      size: 8.5,
      color: "#CFE0EC",
      align: "right",
    }
  );

  /*
   * ==========================================================
   * BARRA DA CANTINA
   * ==========================================================
   */

  let y = 54;

  card(M, y, CW, 38);

  txt(M + 14, y + 16, `${cantina.name} (${cantina.code})`, {
    bold: true,
    size: 11.5,
  });

  txt(M + 14, y + 29, cantina.location || "-", {
    size: 8.5,
    color: MUTED,
  });

  txt(W - M - 14, y + 24, `${monthName} ${year}`, {
    bold: true,
    size: 11,
    color: NAVY,
    align: "right",
  });

  /*
   * ==========================================================
   * KPIs
   * ==========================================================
   */

  y = 104;

  const kpiW = (CW - 3 * G) / 4;
  const kpiH = 68;

  const kpis: {
    label: string;
    value: string;
    color: string;
    growth: number | null | undefined;
    sub?: string;
  }[] = [
    {
      label: "Total de vendas",
      value: money(cur.total),
      color: BLUE,
      growth: gTotal,
    },
    {
      label: "Lucro líquido",
      value: money(net),
      color: GREEN,
      growth: undefined,
      sub: `${pct(ofSales(net))} das vendas`,
    },
    {
      label: "Nº de vendas",
      value: num(cur.count),
      color: PURPLE,
      growth: gCount,
    },
    {
      label: "Ticket médio",
      value: money(ticket, 2),
      color: ORANGE,
      growth: gTicket,
    },
  ];

  kpis.forEach((kpi, index) => {
    const x = M + index * (kpiW + G);

    roundBox(x, y, kpiW, kpiH, kpi.color, undefined, 9);

    txt(x + 12, y + 22, kpi.label, {
      size: 9,
      color: WHITE,
    });

    txt(
      x + 12,
      y + 46,
      kpi.value,
      {
        bold: true,
        size: fitSize(kpi.value, true, 19, kpiW - 24),
        color: WHITE,
      }
    );

    if (kpi.growth === undefined) {
      txt(x + 12, y + 61, kpi.sub || "", {
        size: 8,
        color: WHITE,
      });
    } else if (kpi.growth === null) {
      txt(x + 12, y + 61, `sem dados de ${prevName.toLowerCase()}`, {
        size: 8,
        color: WHITE,
      });
    } else {
      triangle(x + 12, y + 58, kpi.growth >= 0, WHITE, 3);

      txt(
        x + 23,
        y + 61,
        `${signed(kpi.growth)} vs ${prevName.toLowerCase()}`,
        { size: 8, color: WHITE }
      );
    }
  });

  /*
   * ==========================================================
   * LINHA A: EVOLUÇÃO SEMANAL + COMPARATIVO MENSAL
   * ==========================================================
   */

  y = 184;

  const rowAH = 160;
  const wA = 345;
  const wCmp = CW - wA - G;

  card(M, y, wA, rowAH);
  cardTitle(M, y, "Evolução das vendas");

  /* Legenda */
  const legendX = M + wA - 150;

  roundBox(legendX, y + 13, 8, 8, NAVY, undefined, 2);
  txt(legendX + 12, y + 20, monthName, { size: 8 });

  roundBox(legendX + 66, y + 13, 8, 8, LBLUE, undefined, 2);
  txt(legendX + 78, y + 20, prevName, { size: 8 });

  const px0 = M + 44;
  const px1 = M + wA - 16;
  const py0 = y + 50;
  const py1 = y + 124;

  const axisMax = niceMax(
    Math.max(...cur.weeks, ...prev.weeks, 0)
  );

  for (let g = 0; g <= 4; g++) {
    const value = (axisMax * g) / 4;
    const yy = py1 - ((py1 - py0) * g) / 4;

    hline(px0, px1, yy, g === 0 ? "#B8C6D2" : LINE, 0.5);

    txt(px0 - 6, yy + 2.8, g === 0 ? "0" : compact(value), {
      size: 7.5,
      color: MUTED,
      align: "right",
    });
  }

  const slot = (px1 - px0) / 4;
  const barW = 24;

  for (let i = 0; i < 4; i++) {
    const cx = px0 + slot * i + slot / 2;

    const pairs = [
      { value: cur.weeks[i], color: NAVY, bold: true },
      { value: prev.weeks[i], color: LBLUE, bold: false },
    ];

    pairs.forEach((pair, j) => {
      const bx = j === 0 ? cx - barW - 1.5 : cx + 1.5;
      const bh = ((py1 - py0) * pair.value) / axisMax;

      if (bh > 0) box(bx, py1 - bh, barW, bh, pair.color);

      if (pair.value > 0) {
        txt(bx + barW / 2, py1 - bh - 3.5, compact(pair.value), {
          bold: pair.bold,
          size: 7.5,
          color: pair.bold ? NAVY : MUTED,
          align: "center",
        });
      }
    });

    txt(cx, py1 + 14, `Semana ${i + 1}`, {
      size: 8.5,
      align: "center",
    });
  }

  /* Comparativo mensal */
  const cx0 = M + wA + G;

  card(cx0, y, wCmp, rowAH);
  cardTitle(cx0, y, "Comparativo mensal");

  const gColor =
    gTotal === null
      ? MUTED
      : gTotal > 0
      ? GREEN
      : gTotal < 0
      ? RED
      : MUTED;

  txt(cx0 + 14, y + 58, gTotal === null ? "-" : signed(gTotal), {
    bold: true,
    size: 26,
    color: gColor,
  });

  txt(
    cx0 + 14,
    y + 72,
    gTotal === null
      ? `sem dados de ${prevName.toLowerCase()}`
      : `face a ${prevName.toLowerCase()}`,
    { size: 8.5, color: MUTED }
  );

  const base = y + 136;
  const maxBar = 46;
  const cmpMax = Math.max(cur.total, prev.total, 1);
  const cmpW = 56;

  [
    {
      label: monthName,
      value: cur.total,
      color: NAVY,
      first: true,
    },
    {
      label: prevName,
      value: prev.total,
      color: LBLUE,
      first: false,
    },
  ].forEach((bar) => {
    const bx = bar.first
      ? cx0 + wCmp / 2 - cmpW - 6
      : cx0 + wCmp / 2 + 6;

    const bh = (maxBar * bar.value) / cmpMax;

    if (bh > 0) box(bx, base - bh, cmpW, bh, bar.color);

    const label = money(bar.value, 0);

    txt(bx + cmpW / 2, base - bh - 4, label, {
      bold: bar.first,
      size: fitSize(label, bar.first, 8, cmpW + 10),
      color: bar.first ? NAVY : MUTED,
      align: "center",
    });

    txt(bx + cmpW / 2, base + 13, bar.label, {
      size: 8.5,
      align: "center",
    });
  });

  hline(cx0 + 14, cx0 + wCmp - 14, base, "#B8C6D2", 0.8);

  /*
   * ==========================================================
   * LINHA B: DESEMPENHO FINANCEIRO + TICKET MÉDIO
   * ==========================================================
   */

  y = 356;

  type FinRow = {
    label: string;
    value: string;
    pct: string;
    kind: "plain" | "light" | "dark";
  };

  const finRows: FinRow[] = [
    {
      label: "Total de vendas",
      value: money(cur.total),
      pct: "",
      kind: "plain",
    },
  ];

  if (cur.tax > 0) {
    finRows.push({
      label: "Impostos",
      value: `- ${money(cur.tax)}`,
      pct: pct(ofSales(cur.tax)),
      kind: "plain",
    });
  }

  finRows.push(
    {
      label: "Custo das mercadorias",
      value: `- ${money(cur.cmv)}`,
      pct: pct(ofSales(cur.cmv)),
      kind: "plain",
    },
    {
      label: "Lucro bruto",
      value: money(gross),
      pct: pct(ofSales(gross)),
      kind: "light",
    },
    {
      label: "Custos operacionais",
      value: `- ${money(opex)}`,
      pct: pct(ofSales(opex)),
      kind: "plain",
    },
    {
      label: "Lucro líquido",
      value: money(net),
      pct: pct(ofSales(net)),
      kind: "dark",
    }
  );

  const rowH = 20;
  const rowBH = Math.max(134, 30 + finRows.length * rowH + 6);

  const wFin = 275;
  const wTick = CW - wFin - G;

  card(M, y, wFin, rowBH);
  headerBar(M, y, wFin, "Desempenho financeiro");

  finRows.forEach((row, i) => {
    const yy = y + 30 + i * rowH;

    if (row.kind === "light") {
      roundBox(M + 6, yy, wFin - 12, rowH - 2, "#DCEBFA", undefined, 5);
    }

    if (row.kind === "dark") {
      roundBox(M + 6, yy, wFin - 12, rowH - 2, NAVY, undefined, 5);
    }

    const fg = row.kind === "dark" ? WHITE : INK;

    txt(M + 14, yy + 13, row.label, {
      bold: row.kind !== "plain",
      size: 9,
      color: fg,
    });

    txt(M + wFin - 62, yy + 13, row.value, {
      bold: true,
      size: 9,
      color: fg,
      align: "right",
    });

    if (row.pct) {
      txt(M + wFin - 14, yy + 13, row.pct, {
        size: 8,
        color: row.kind === "dark" ? "#B9D0E3" : MUTED,
        align: "right",
      });
    }

    const next = finRows[i + 1];

    if (row.kind === "plain" && next && next.kind === "plain") {
      hline(M + 14, M + wFin - 14, yy + rowH - 1, LINE, 0.5);
    }
  });

  /* Ticket médio: distribuição das vendas por faixa */
  const tx = M + wFin + G;

  card(tx, y, wTick, rowBH);
  headerBar(tx, y, wTick, "Distribuição do ticket médio");

  const totalTickets = ranges.reduce(
    (sum, range) => sum + range.count,
    0
  );

  const ringCx = tx + 58;
  const ringCy = y + 26 + (rowBH - 26) / 2;
  const ringOuter = 44;
  const ringInner = 28;

  if (totalTickets === 0) {
    doc.setFillColor(TRACK);
    doc.circle(ringCx, ringCy, ringOuter, "F");
    doc.setFillColor(WHITE);
    doc.circle(ringCx, ringCy, ringInner, "F");

    txt(ringCx, ringCy + 3, "Sem vendas", {
      size: 7.5,
      color: MUTED,
      align: "center",
    });
  } else {
    const nonZero = ranges.filter((range) => range.count > 0);

    if (nonZero.length === 1) {
      const index = ranges.indexOf(nonZero[0]);

      doc.setFillColor(TICKET_COLORS[index]);
      doc.circle(ringCx, ringCy, ringOuter, "F");
      doc.setFillColor(WHITE);
      doc.circle(ringCx, ringCy, ringInner, "F");
    } else {
      let angle = -Math.PI / 2;

      ranges.forEach((range, index) => {
        if (range.count === 0) return;

        const sweep = (range.count / totalTickets) * Math.PI * 2;

        ringSector(
          ringCx,
          ringCy,
          ringOuter,
          ringInner,
          angle,
          angle + sweep,
          TICKET_COLORS[index]
        );

        angle += sweep;
      });
    }

    const centerValue = money(ticket, 2);

    txt(ringCx, ringCy - 1, centerValue, {
      bold: true,
      size: fitSize(centerValue, true, 8.5, ringInner * 2 - 6),
      color: NAVY,
      align: "center",
    });

    txt(ringCx, ringCy + 9, "ticket médio", {
      size: 6.5,
      color: MUTED,
      align: "center",
    });
  }

  const legendTop = y + 26 + (rowBH - 26 - 4 * 24) / 2 + 12;

  ranges.forEach((range, index) => {
    const yy = legendTop + index * 24;

    doc.setFillColor(TICKET_COLORS[index]);
    doc.circle(tx + 122, yy - 3, 3.4, "F");

    const label = truncate(range.label, { size: 8.2 }, wTick - 133 - 46);

    txt(tx + 131, yy, label, { size: 8.2 });

    txt(
      tx + 131,
      yy + 9.5,
      `${num(range.count)} ${range.count === 1 ? "venda" : "vendas"}`,
      { size: 7, color: MUTED }
    );

    txt(
      tx + wTick - 14,
      yy,
      pct(totalTickets > 0 ? (range.count / totalTickets) * 100 : 0),
      {
        bold: true,
        size: 8.5,
        color: NAVY,
        align: "right",
      }
    );
  });

  /*
   * ==========================================================
   * LINHA C: TOP 10 PRODUTOS
   * ==========================================================
   */

  y += rowBH + G;

  const rowCH = 122;

  card(M, y, CW, rowCH);
  headerBar(
    M,
    y,
    CW,
    "Top 10 produtos mais vendidos",
    "unidades vendidas"
  );

  if (top10.length === 0) {
    txt(W / 2, y + 78, "Sem vendas neste mês.", {
      size: 9,
      color: MUTED,
      align: "center",
    });
  } else {
    const colW = (CW - 28) / 2;
    const maxQty = top10[0].quantity || 1;

    top10.forEach((product, k) => {
      const col = Math.floor(k / 5);
      const row = k % 5;

      const x0 = M + 14 + col * colW;
      const yy = y + 34 + row * 17.2;

      txt(x0, yy + 8, String(k + 1), {
        bold: true,
        size: 8.5,
        color: NAVY,
      });

      txt(
        x0 + 18,
        yy + 8,
        truncate(product.name, { size: 8.8 }, 92),
        { size: 8.8 }
      );

      const trackX = x0 + 118;
      const trackW = colW - 28 - 118 - 44;

      roundBox(trackX, yy + 2.5, trackW, 6, TRACK, undefined, 3);

      roundBox(
        trackX,
        yy + 2.5,
        Math.max(4, (trackW * product.quantity) / maxQty),
        6,
        BLUE,
        undefined,
        3
      );

      txt(x0 + colW - 28, yy + 8, num(product.quantity), {
        bold: true,
        size: 8.5,
        align: "right",
      });
    });
  }

  /*
   * ==========================================================
   * LINHA D: STOCK PARADO
   * ==========================================================
   */

  y += rowCH + G;

  const rowDH = 128;

  card(M, y, CW, rowDH);

  headerBar(
    M,
    y,
    CW,
    "Stock parado",
    deadStock.length > 0
      ? `${num(deadStock.length)} ${
          deadStock.length === 1 ? "produto" : "produtos"
        } · ${num(deadUnits)} un. · situação a ${new Date().toLocaleDateString(
          locale
        )}`
      : `situação a ${new Date().toLocaleDateString(locale)}`
  );

  if (deadStock.length === 0) {
    txt(W / 2, y + 78, "Sem produtos parados há 40 dias ou mais.", {
      size: 9,
      color: GREEN,
      align: "center",
    });
  } else {
    const shown = deadStock.slice(0, 5);
    const maxDays = Math.max(
      40,
      ...shown.map((line) => Number(line.daysWithoutSale || 0))
    );

    shown.forEach((line, i) => {
      const yy = y + 32 + i * 16;
      const days = Number(line.daysWithoutSale || 0);

      txt(M + 14, yy + 8, String(i + 1), {
        bold: true,
        size: 8.5,
        color: NAVY,
      });

      txt(
        M + 32,
        yy + 8,
        truncate(line.product?.name || "Produto desconhecido", { size: 8.8 }, 190),
        { size: 8.8 }
      );

      const trackX = M + 240;
      const trackW = CW - 240 - 140;

      roundBox(trackX, yy + 2.5, trackW, 6, TRACK, undefined, 3);

      roundBox(
        trackX,
        yy + 2.5,
        Math.max(4, (trackW * days) / maxDays),
        6,
        RED,
        undefined,
        3
      );

      txt(M + CW - 84, yy + 8, `${num(Number(line.quantity || 0))} un.`, {
        size: 8.5,
        color: MUTED,
        align: "right",
      });

      txt(M + CW - 14, yy + 8, `${num(days)} dias`, {
        bold: true,
        size: 8.5,
        color: RED,
        align: "right",
      });
    });

    if (deadStock.length > shown.length) {
      txt(
        M + 14,
        y + rowDH - 7,
        `e mais ${num(deadStock.length - shown.length)} produtos parados`,
        { size: 7.5, color: MUTED }
      );
    }
  }

  /*
   * ==========================================================
   * RODAPÉ
   * ==========================================================
   */

  hline(M, W - M, 794);

  txt(W / 2, 812, "Millenor, Perto de si", {
    bold: true,
    size: 10.5,
    color: NAVY,
    align: "center",
  });

  doc.setProperties({
    title: `Relatório mensal - ${cantina.name} - ${monthName} ${year}`,
    author: "Millenor",
  });

  return doc;
}