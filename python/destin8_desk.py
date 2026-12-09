# -*- coding: utf-8 -*-
"""Local customer-manifest converter: UMC, Devan and Out CSV files.

The browser app and this Python CLI use the same column-detection and
conversion rules. All processing is local; this module does not upload files.
"""
from __future__ import annotations

import csv
import math
import os
import re
from datetime import datetime
from pathlib import Path
from typing import Any, Iterable

from openpyxl import load_workbook

DEVAN_HEADERS = [
    "completeTheDevan",
    "devanCompleteDate",
    "ucn",
    "packages",
    "rob",
    "remarks",
    "location",
]

OUT_HEADERS = [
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
]

UMC_GROUP_HEADERS = [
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
]

CONTAINER_PATTERN = re.compile(r"(?:^|[^A-Z0-9])([A-Z]{4}[\s-]?\d{7})(?=$|[^A-Z0-9])", re.I)


def _header_key(value: Any) -> str:
    return re.sub(r"[^a-z0-9]", "", str(value or "").lower())


def _cell_text(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value).strip()


def _number(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        parsed = float(str(value).strip().replace(",", ""))
    except (TypeError, ValueError):
        return None
    return parsed if math.isfinite(parsed) else None


def _round_positive(value: float) -> int:
    # Match JavaScript Math.round for the non-negative cargo weights used here.
    return math.floor(value + 0.5)


def truncate_description(raw: str) -> str:
    text = re.sub(r"\s+", " ", str(raw or "").replace("\n", " ")).strip()
    head = text.split(",", 1)[0].strip()
    if len(head) <= 28:
        return head
    cut = head[:29]
    space = cut.rfind(" ")
    return cut[:space] if space > 0 else head[:28]


def format_cube(value: float | None) -> str:
    if value is None or not math.isfinite(value) or value == 0:
        return "0"
    return f"{value:.3f}".rstrip("0").rstrip(".") or "0"


def _find_bill_header(rows: list[list[Any]]) -> tuple[int, dict[str, int]] | None:
    for row_index, row in enumerate(rows):
        keys = [_header_key(cell) for cell in row]
        package_col = next((i for i, key in enumerate(keys) if key in {"ctns", "packages", "noofpackages"}), -1)
        if package_col < 0 or "position" not in keys:
            continue

        def find(names: set[str], fallback: int) -> int:
            return next((i for i, key in enumerate(keys) if key in names), fallback)

        return row_index, {
            "packages": package_col,
            "weight": find({"weight", "kgs", "kg"}, 2),
            "description": find({"description", "goodsdescription", "commoditydescription"}, 3),
            "cube": find({"cube", "cbm", "volume"}, 4),
            # UMC output Marks must be sourced from the input Customer Reference column.
            # The input workbook's own Marks column is intentionally ignored.
            "customer_reference": find(
                {"customerreference", "customerref", "custreference", "customerreferenceno", "customerreferencenumber"},
                -1,
            ),
        }
    return None


def bills_from_rows(rows: list[list[Any]]) -> list[dict[str, Any]]:
    """Convert worksheet rows to normalized bill records using header names."""
    header = _find_bill_header(rows)
    if header is None:
        return []
    header_row, columns = header
    bills: list[dict[str, Any]] = []

    for row in rows[header_row + 1 :]:
        packages_raw = row[columns["packages"]] if columns["packages"] < len(row) else None
        packages_value = _number(packages_raw)
        if packages_value is None or packages_value <= 0:
            continue

        description_raw = row[columns["description"]] if columns["description"] < len(row) else ""
        description_text = _cell_text(description_raw)
        if re.search(r"total|合计", description_text, re.I):
            continue

        weight_raw = row[columns["weight"]] if columns["weight"] < len(row) else None
        cube_raw = row[columns["cube"]] if columns["cube"] < len(row) else None
        customer_reference_raw = (
            row[columns["customer_reference"]]
            if 0 <= columns["customer_reference"] < len(row)
            else ""
        )
        weight_value = _number(weight_raw) or 0
        cube_value = _number(cube_raw)

        bills.append(
            {
                "packages": math.trunc(packages_value),
                "weight": _round_positive(weight_value),
                "description": truncate_description(description_text),
                "cube": format_cube(cube_value),
                # The value is emitted into the UMC output field named Marks.
                "marks": _cell_text(customer_reference_raw),
            }
        )
    return bills


def _normalize_container(value: Any) -> str:
    match = CONTAINER_PATTERN.search(_cell_text(value).upper())
    return match.group(1).replace(" ", "").replace("-", "") if match else ""


def container_from_rows(rows: list[list[Any]]) -> str:
    """Read Unit-ID/ContainerID metadata before scanning arbitrary cells."""
    recognized_headers = {"unitid", "containerid", "containerno", "containernumber", "unitnumber"}
    for row_index, row in enumerate(rows[:40]):
        keys = [_header_key(cell) for cell in row]
        column = next((i for i, key in enumerate(keys) if key in recognized_headers), -1)
        if column < 0:
            continue
        for candidate_row in rows[row_index + 1 : row_index + 6]:
            if column < len(candidate_row):
                found = _normalize_container(candidate_row[column])
                if found:
                    return found

    for row in rows:
        for cell in row:
            found = _normalize_container(cell)
            if found:
                return found
    return ""


def container_from_name(path_or_name: str) -> str:
    return _normalize_container(Path(path_or_name).name)


def read_manifest(excel_path: str) -> tuple[list[dict[str, Any]], str]:
    """Read the first worksheet and return normalized bills + container ID."""
    workbook = load_workbook(excel_path, data_only=True, read_only=True)
    try:
        if not workbook.worksheets:
            raise ValueError("Workbook does not contain a worksheet")
        sheet = workbook.worksheets[0]
        rows = [list(row) for row in sheet.iter_rows(values_only=True)]
    finally:
        workbook.close()

    container = container_from_rows(rows) or container_from_name(excel_path)
    return bills_from_rows(rows), container


def _write_csv(path: str, rows: Iterable[Iterable[Any]]) -> None:
    with open(path, "w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.writer(handle, lineterminator="\r\n")
        writer.writerows(rows)


def build_umc_rows(
    bills: list[dict[str, Any]],
    container: str,
    port: str = "",
    cargo_broker: str = "",
    agent_ref: str = "",
) -> list[list[str]]:
    """Build UMC rows; output Marks is copied from the source Customer Reference column."""
    groups = max(len(bills), 1)
    width = 4 + groups * len(UMC_GROUP_HEADERS)
    header = [""] * width
    data = [""] * width
    header[:4] = ["ContainerID", "Port", "CargoBroker", "AgentRef"]

    for index, bill in enumerate(bills):
        base = 4 + index * len(UMC_GROUP_HEADERS)
        for offset, field in enumerate(UMC_GROUP_HEADERS):
            header[base + offset] = f"Description{index + 1}" if field == "Description" else field
        data[base : base + 6] = [
            str(bill["packages"]),
            str(bill["weight"]),
            "",
            str(bill["description"]),
            str(bill["cube"]),
            str(bill.get("marks", "")),
        ]

    data[:4] = [container.strip(), port.strip(), cargo_broker.strip(), agent_ref.strip()]
    return [header, data]


def write_umc(
    bills: list[dict[str, Any]],
    container: str,
    path: str,
    port: str = "",
    cargo_broker: str = "",
    agent_ref: str = "",
) -> None:
    _write_csv(path, build_umc_rows(bills, container, port, cargo_broker, agent_ref))


def write_devan(bills: list[dict[str, Any]], prefix: str, date: str, path: str) -> None:
    rows: list[list[Any]] = [DEVAN_HEADERS]
    for index, bill in enumerate(bills):
        flag = "Y" if index == len(bills) - 1 else "N"
        rows.append([flag, date, f"{prefix}{index + 1:03d}", bill["packages"], "N", "", ""])
    _write_csv(path, rows)


def write_out(bills: list[dict[str, Any]], prefix: str, haulier_name: str, path: str) -> None:
    rows: list[list[Any]] = [OUT_HEADERS]
    for index, bill in enumerate(bills):
        ucn = f"{prefix}{index + 1:03d}"
        rows.append(["", "", "", "", ucn, bill["packages"], haulier_name] + [""] * 10)
    _write_csv(path, rows)


def export_all(
    excel_path: str,
    prefix: str,
    haulier_name: str = "",
    port: str = "",
    cargo_broker: str = "",
    agent_ref: str = "",
    container_override: str = "",
    date: str | None = None,
) -> list[str]:
    if not re.fullmatch(r"\d{9}", prefix.strip()):
        raise ValueError("UCN prefix must be exactly 9 digits")

    bills, detected_container = read_manifest(excel_path)
    if not bills:
        raise ValueError("No usable bill rows found. Check the Position / CTNs table headers.")

    container = (_normalize_container(container_override) or container_override.strip().upper()) if container_override.strip() else detected_container
    if not container:
        raise ValueError("ContainerID was not detected. Pass --container to enter it manually.")

    folder = os.path.dirname(os.path.abspath(excel_path))
    date_value = date or datetime.now().strftime("%d%m%Y")
    safe_stem = re.sub(r"[^A-Za-z0-9._-]+", "_", container).strip("._") or "manifest"
    paths = [
        os.path.join(folder, f"{safe_stem}_UMC.csv"),
        os.path.join(folder, f"{safe_stem}_Devan.csv"),
        os.path.join(folder, f"{safe_stem}_out.csv"),
    ]
    write_umc(bills, container, paths[0], port, cargo_broker, agent_ref)
    write_devan(bills, prefix.strip(), date_value, paths[1])
    write_out(bills, prefix.strip(), haulier_name.strip(), paths[2])
    return paths
