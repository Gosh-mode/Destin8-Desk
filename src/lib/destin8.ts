export type Bill = {
  packages: number;
  weight: number;
  description: string;
  cube: string;
  marks: string;
};

export type OutputKind = "umc" | "devan" | "out";

const DEVAN_HEADERS = [
  "completeTheDevan",
  "devanCompleteDate",
  "ucn",
  "packages",
  "rob",
  "remarks",
  "location",
];

const OUT_HEADERS = [
  "uvio",
  "unitID0",
  "RFU1",
  "RFU2",
  "ucn0",
  "packages0",
  "haulierName0",
  "vehicle0",
  "seal0",
  "haulier0",
  "leftSide0",
  "rightSide0",
  "front0",
  "top0",
  "leftDoor0",
  "rightDoor0",
  "updateDamage0",
];

const UMC_GROUP_HEADERS = [
  "NoOfPackages",
  "Weight",
  "Commodity",
  "Description",
  "Cube",
  "Marks",
  "BillOfLading",
  "NominatedAgent",
  "HazClass",
  "HazUN",
];

function headerKey(value: unknown): string {
  return String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function cellText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "number" && Number.isInteger(value)) return String(value);
  return String(value).trim();
}

function numericCell(value: unknown): number | null {
  if (value == null || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(String(value).trim().replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

type BillHeader = {
  rowIndex: number;
  columns: {
    packages: number;
    weight: number;
    description: number;
    cube: number;
    customerReference: number;
  };
};

function findBillHeader(rows: unknown[][]): BillHeader | null {
  for (let i = 0; i < rows.length; i++) {
    const keys = (rows[i] ?? []).map(headerKey);
    const packagesIndex = keys.findIndex((key) => ["ctns", "packages", "noofpackages"].includes(key));
    const hasPosition = keys.includes("position");
    if (!hasPosition || packagesIndex < 0) continue;

    const findColumn = (names: string[], fallback: number): number => {
      const index = keys.findIndex((key) => names.includes(key));
      return index >= 0 ? index : fallback;
    };

    return {
      rowIndex: i,
      columns: {
        packages: packagesIndex,
        weight: findColumn(["weight", "kgs", "kg"], 2),
        description: findColumn(["description", "goodsdescription", "commoditydescription"], 3),
        cube: findColumn(["cube", "cbm", "volume"], 4),
        // Destin8 UMC's Marks field is populated from the source Customer Reference column.
        // The source workbook's own Marks column is intentionally not used for this mapping.
        customerReference: findColumn(
          ["customerreference", "customerref", "custreference", "customerreferenceno", "customerreferencenumber"],
          -1,
        ),
      },
    };
  }
  return null;
}

export function todayDdmmyyyy(d = new Date()): string {
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}${mm}${d.getFullYear()}`;
}

const CONTAINER_PATTERN = /(?:^|[^A-Z0-9])([A-Z]{4}[\s-]?\d{7})(?=$|[^A-Z0-9])/i;

function normalizeContainer(value: unknown): string {
  const match = cellText(value).toUpperCase().match(CONTAINER_PATTERN);
  return match?.[1].replace(/[\s-]/g, "") ?? "";
}

/**
 * Detect the container ID from the Unit-ID/ContainerID metadata first.
 * If that is missing, scan workbook cells (including merged title cells).
 */
export function containerFromRows(rows: unknown[][]): string {
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const keys = (rows[i] ?? []).map(headerKey);
    const column = keys.findIndex((key) =>
      ["unitid", "containerid", "containerno", "containernumber", "unitnumber"].includes(key),
    );
    if (column < 0) continue;

    for (let next = i + 1; next < Math.min(rows.length, i + 6); next++) {
      const found = normalizeContainer(rows[next]?.[column]);
      if (found) return found;
    }
  }

  for (const row of rows) {
    for (const cell of row ?? []) {
      const found = normalizeContainer(cell);
      if (found) return found;
    }
  }
  return "";
}

/** Find an ISO-style container number anywhere in a filename. */
export function containerFromName(name: string): string {
  return normalizeContainer(name);
}

export function truncateDescription(raw: string): string {
  const cleaned = raw.replace(/\r?\n/g, " ").replace(/\s+/g, " ").trim();
  const beforeComma = (cleaned.split(",")[0] ?? "").trim();
  if (beforeComma.length <= 28) return beforeComma;
  const cut = beforeComma.slice(0, 29);
  const space = cut.lastIndexOf(" ");
  return space > 0 ? cut.slice(0, space) : beforeComma.slice(0, 28);
}

export function formatCube(value: number): string {
  if (!Number.isFinite(value) || value === 0) return "0";
  const stripped = value.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
  return stripped === "" || stripped === "." ? "0" : stripped;
}

export function billsFromRows(rows: unknown[][]): Bill[] {
  const header = findBillHeader(rows);
  if (!header) return [];

  const bills: Bill[] = [];
  for (let i = header.rowIndex + 1; i < rows.length; i++) {
    const row = rows[i] ?? [];
    const packages = numericCell(row[header.columns.packages]);
    if (packages == null || packages <= 0) continue;

    const rawDescription = cellText(row[header.columns.description]);
    if (/total|合计/i.test(rawDescription)) continue;
    const description = truncateDescription(rawDescription);
    const weightRaw = numericCell(row[header.columns.weight]) ?? 0;
    const cubeRaw = numericCell(row[header.columns.cube]) ?? 0;
    const marks = header.columns.customerReference >= 0
      ? cellText(row[header.columns.customerReference])
      : "";

    bills.push({
      packages: Math.trunc(packages),
      weight: Math.floor(weightRaw + 0.5),
      description,
      cube: formatCube(cubeRaw),
      marks,
    });
  }
  return bills;
}

function csvCell(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function toCsv(rows: string[][]): string {
  const body = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  return `\uFEFF${body}\r\n`;
}

export function buildUmc(
  bills: Bill[],
  container: string,
  port: string,
  cargoBroker: string,
  agentRef: string,
): string {
  const groups = Math.max(bills.length, 1);
  const width = 4 + groups * UMC_GROUP_HEADERS.length;
  const header = Array<string>(width).fill("");
  const data = Array<string>(width).fill("");

  header[0] = "ContainerID";
  header[1] = "Port";
  header[2] = "CargoBroker";
  header[3] = "AgentRef";

  bills.forEach((bill, index) => {
    const base = 4 + index * UMC_GROUP_HEADERS.length;
    UMC_GROUP_HEADERS.forEach((field, offset) => {
      header[base + offset] = field === "Description" ? `Description${index + 1}` : field;
    });

    data[base] = String(bill.packages);
    data[base + 1] = String(bill.weight);
    data[base + 2] = "";
    data[base + 3] = bill.description;
    data[base + 4] = bill.cube;
    data[base + 5] = bill.marks;
  });

  data[0] = container.trim();
  data[1] = port.trim();
  data[2] = cargoBroker.trim();
  data[3] = agentRef.trim();
  return toCsv([header, data]);
}

export function buildDevan(bills: Bill[], prefix: string, date: string): string {
  const rows = [DEVAN_HEADERS];
  bills.forEach((bill, index) => {
    const isLast = index === bills.length - 1;
    rows.push([
      isLast ? "Y" : "N",
      date,
      `${prefix}${String(index + 1).padStart(3, "0")}`,
      String(bill.packages),
      "N",
      "",
      "",
    ]);
  });
  return toCsv(rows);
}

export function buildOut(bills: Bill[], prefix: string, haulierName: string): string {
  const rows = [OUT_HEADERS];
  bills.forEach((bill, index) => {
    const ucn = `${prefix}${String(index + 1).padStart(3, "0")}`;
    rows.push(["", "", "", "", ucn, String(bill.packages), haulierName, "", "", "", "", "", "", "", "", "", ""]);
  });
  return toCsv(rows);
}

export function downloadText(filename: string, text: string): void {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
