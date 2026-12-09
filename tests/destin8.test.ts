import test from "node:test";
import assert from "node:assert/strict";
import {
  billsFromRows,
  buildDevan,
  buildOut,
  buildUmc,
  containerFromName,
  containerFromRows,
} from "../src/lib/destin8.ts";

const rows: unknown[][] = [
  ["40HQ / ABCD1234567 / CTNS: 834 / CBM:70 / 12399 KG"],
  ["PORT OF ORIGIN", "Unit-ID", "Unit Size and Type", "Vessel", "Cargo Broker"],
  ["NINGBO", "ABCD1234567", "40HQ", "VESSEL NAME", "COSCO"],
  ["Position", "CTNs", "Weight", "DESCRIPTION", "Cube", "Customer Reference", "Marks"],
  [1, 9, 160.54, "Power Adapter", 0.53, "REF00001", "FBA-MARK-001"],
  [2, 8, 139.5, "socks", 0.84, "REF00002", "FBA-MARK-002"],
  [3, 10, 20, "TOTAL", 1, "", ""],
];

test("maps UMC Marks from Customer Reference and ignores the source Marks column", () => {
  const bills = billsFromRows(rows);
  assert.equal(bills.length, 2);
  assert.equal(bills[0].packages, 9);
  assert.equal(bills[0].weight, 161);
  assert.equal(bills[0].cube, "0.53");
  assert.equal(bills[0].marks, "REF00001");
  assert.equal(bills[1].marks, "REF00002");
});

test("does not fall back to the source Marks column when Customer Reference is absent", () => {
  const noCustomerReference = [
    ["Position", "CTNs", "Weight", "DESCRIPTION", "Cube", "Marks"],
    [1, 4, 10, "Sample cargo", 0.5, "SOURCE-MARKS-MUST-NOT-BE-USED"],
  ];
  assert.equal(billsFromRows(noCustomerReference)[0].marks, "");
});

test("detects ContainerID from Unit-ID metadata and mixed filenames", () => {
  assert.equal(containerFromRows(rows), "ABCD1234567");
  assert.equal(containerFromName("775件 柜号 WXYZ7654321 desitin8 manifest.xlsx"), "WXYZ7654321");
});

test("writes Marks to the UMC group and maps the first four fields", () => {
  const bills = billsFromRows(rows);
  const output = buildUmc(bills, "ABCD1234567", "FELIXSTOWE", "COSCO", "AGENT-01");
  const lines = output.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  const headers = lines[0].split(",");
  const values = lines[1].split(",");
  assert.deepEqual(headers.slice(0, 4), ["ContainerID", "Port", "CargoBroker", "AgentRef"]);
  assert.deepEqual(values.slice(0, 4), ["ABCD1234567", "FELIXSTOWE", "COSCO", "AGENT-01"]);
  assert.equal(headers[9], "Marks");
  assert.equal(values[9], "REF00001");
  assert.equal(headers[19], "Marks");
  assert.equal(values[19], "REF00002");
});

test("Devan and Out preserve existing UCN/Haulier behavior", () => {
  const bills = billsFromRows(rows);
  const devan = buildDevan(bills, "123456789", "09122026");
  const devanRows = devan.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  assert.match(devanRows[1], /^N,09122026,123456789001,9,/);
  assert.match(devanRows[2], /^Y,09122026,123456789002,8,/);

  const out = buildOut(bills, "123456789", "EXAMPLE-HAULIER");
  const outRows = out.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  assert.match(outRows[1], /123456789001,9,EXAMPLE-HAULIER/);
});
