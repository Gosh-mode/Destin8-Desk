import csv
import tempfile
import unittest
from pathlib import Path

from openpyxl import Workbook

from python.destin8_desk import (
    bills_from_rows,
    build_umc_rows,
    export_all,
    container_from_name,
    container_from_rows,
    read_manifest,
    write_umc,
)


class Destin8DeskTests(unittest.TestCase):
    def setUp(self):
        self.rows = [
            ["40HQ / ABCD1234567 / CTNS: 834 / CBM:70 / 12399 KG", None, None],
            ["PORT OF ORIGIN", "Unit-ID", "Unit Size and Type", "Vessel", "Cargo Broker"],
            ["NINGBO", "ABCD1234567", "40HQ", "VESSEL NAME", "COSCO"],
            ["Position", "CTNs", "Weight", "DESCRIPTION", "Cube", "Customer Reference", "Marks"],
            [1, 9, 160.54, "Power Adapter", 0.53, "REF00001", "FBA-MARK-001"],
            [2, 8, 139.5, "socks", 0.84, "REF00002", "FBA-MARK-002"],
            [3, 10, 20, "TOTAL", 1.0, "", ""],
        ]

    def test_umc_marks_comes_from_customer_reference_not_source_marks(self):
        bills = bills_from_rows(self.rows)
        self.assertEqual(len(bills), 2)
        self.assertEqual(bills[0]["packages"], 9)
        self.assertEqual(bills[0]["weight"], 161)
        self.assertEqual(bills[0]["cube"], "0.53")
        self.assertEqual(bills[0]["marks"], "REF00001")
        self.assertEqual(bills[1]["marks"], "REF00002")

    def test_does_not_fall_back_to_source_marks_without_customer_reference(self):
        rows = [
            ["Position", "CTNs", "Weight", "DESCRIPTION", "Cube", "Marks"],
            [1, 4, 10, "Sample cargo", 0.5, "SOURCE-MARKS-MUST-NOT-BE-USED"],
        ]
        bills = bills_from_rows(rows)
        self.assertEqual(bills[0]["marks"], "")

    def test_container_metadata_is_detected(self):
        self.assertEqual(container_from_rows(self.rows), "ABCD1234567")

    def test_container_fallback_scans_entire_filename(self):
        self.assertEqual(
            container_from_name("batch-775件-柜号-WXYZ7654321-final-manifest.xlsx"),
            "WXYZ7654321",
        )

    def test_umc_rows_map_user_fields_and_marks(self):
        bills = bills_from_rows(self.rows)
        rows = build_umc_rows(bills, "ABCD1234567", "FELIXSTOWE", "COSCO", "AGENT-01")
        self.assertEqual(rows[0][:4], ["ContainerID", "Port", "CargoBroker", "AgentRef"])
        self.assertEqual(rows[1][:4], ["ABCD1234567", "FELIXSTOWE", "COSCO", "AGENT-01"])
        self.assertEqual(rows[0][9], "Marks")
        self.assertEqual(rows[1][9], "REF00001")
        self.assertEqual(rows[0][19], "Marks")
        self.assertEqual(rows[1][19], "REF00002")

    def test_read_manifest_reads_excel_sheet_end_to_end(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "sample.xlsx"
            workbook = Workbook()
            sheet = workbook.active
            for row in self.rows:
                sheet.append(row)
            workbook.save(source)
            bills, container = read_manifest(str(source))

        self.assertEqual(container, "ABCD1234567")
        self.assertEqual(len(bills), 2)
        self.assertEqual(bills[0]["marks"], "REF00001")

    def test_export_all_creates_umc_devan_out_in_requested_order(self):
        with tempfile.TemporaryDirectory() as tmp:
            source = Path(tmp) / "source.xlsx"
            workbook = Workbook()
            sheet = workbook.active
            for row in self.rows:
                sheet.append(row)
            workbook.save(source)

            outputs = export_all(
                str(source),
                "123456789",
                haulier_name="EXAMPLE-HAULIER",
                port="EXAMPLE-PORT",
                cargo_broker="EXAMPLE-BROKER",
                agent_ref="EXAMPLE-REF",
                date="09122026",
            )

            self.assertEqual([Path(path).name for path in outputs], [
                "ABCD1234567_UMC.csv",
                "ABCD1234567_Devan.csv",
                "ABCD1234567_out.csv",
            ])
            with open(outputs[0], encoding="utf-8-sig", newline="") as handle:
                umc = list(csv.reader(handle))
            self.assertEqual(umc[1][:4], ["ABCD1234567", "EXAMPLE-PORT", "EXAMPLE-BROKER", "EXAMPLE-REF"])
            self.assertEqual(umc[1][9], "REF00001")

    def test_umc_csv_has_utf8_bom_and_marks_values(self):
        bills = bills_from_rows(self.rows)
        with tempfile.TemporaryDirectory() as tmp:
            output = str(Path(tmp) / "test_UMC.csv")
            write_umc(bills, "ABCD1234567", output, "PORT", "BROKER", "REF")
            raw = Path(output).read_bytes()
            self.assertTrue(raw.startswith(b"\xef\xbb\xbf"))
            with open(output, encoding="utf-8-sig", newline="") as handle:
                rows = list(csv.reader(handle))
            self.assertEqual(rows[1][9], "REF00001")


if __name__ == "__main__":
    unittest.main()
