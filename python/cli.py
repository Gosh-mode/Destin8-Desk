# -*- coding: utf-8 -*-
"""Command-line entry point for Destin8 Desk."""
from __future__ import annotations

import argparse

from destin8_desk import export_all


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Convert a customer-provided Excel manifest into UMC, Devan and Out CSV files."
    )
    parser.add_argument("excel", help="Source manifest (.xlsx)")
    parser.add_argument("--ucn", required=True, help="9-digit UCN prefix for Devan / Out")
    parser.add_argument("--haulier", default="", help="Haulier Name to write to haulierName0")
    parser.add_argument("--port", default="", help="UMC Port value")
    parser.add_argument("--cargo-broker", default="", help="UMC CargoBroker value")
    parser.add_argument("--agent-ref", default="", help="UMC AgentRef value")
    parser.add_argument("--container", default="", help="Override detected ContainerID")
    parser.add_argument("--date", default=None, help="Devan date in DDMMYYYY; defaults to today")
    args = parser.parse_args()

    for output_path in export_all(
        args.excel,
        args.ucn,
        haulier_name=args.haulier,
        port=args.port,
        cargo_broker=args.cargo_broker,
        agent_ref=args.agent_ref,
        container_override=args.container,
        date=args.date,
    ):
        print(output_path)


if __name__ == "__main__":
    main()
