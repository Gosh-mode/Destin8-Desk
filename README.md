# Destin8 Desk

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

**A local, bilingual Manifest conversion tool for freight-forwarding teams.**

![Destin8 Desk application preview](./Destin8-Desk-app-preview.jpg)

*Application interface preview.*

Destin8 Desk converts customer-provided Manifest spreadsheets into three CSV files for the Destin8 workflow:

1. **UMC**
2. **Devan**
3. **Out**

It is designed to reduce repetitive spreadsheet preparation for Chinese and English freight-forwarding teams.

## Workflow efficiency

Based on the project author's operational experience, preparing the three import files for a Manifest containing around **100 bills** previously took approximately **30–60 minutes** across three manual preparation steps. With Destin8 Desk, generating the UMC, Devan, and Out CSV files can take **less than one minute** for a normal, well-structured input file.

This is an author-reported workflow result, not an independently audited benchmark. Actual time depends on source-file quality, exceptions, and manual review requirements.

## Highlights

- Local spreadsheet processing; customer files are not uploaded to a server by the application.
- Generates UMC, Devan, and Out CSV outputs.
- UMC `Marks` is populated from the source Manifest's `Customer Reference` column.
- Reads Manifest fields by header names where supported.
- Container ID detection with manual correction.
- Configurable Port, CargoBroker, and AgentRef values.
- Persistent Haulier Name setting.
- Chinese and English interface.
- Browser-based local app, Python CLI, and Electron desktop packaging configuration.

## Get the source

The current repository is being populated from the v0.3.0 source bundle. The complete source archive is available separately:

- [Download Destin8 Desk v0.3.0 source ZIP](https://github.com/Gosh-mode/Destin8-Desk/releases) *(release attachment to be added)*

## Run on Windows

1. Install Node.js 22 LTS.
2. Download and extract the v0.3.0 source bundle.
3. Open the extracted `destin8-desk` folder.
4. Run `start-web.bat`.
5. Open the local address shown in the terminal (normally `http://localhost:5173/`).

For desktop packaging, see the project README and GitHub Actions workflow in the source bundle. Prebuilt Windows/macOS/Linux installers are not included in this source-only release.

## Privacy and data handling

The application is designed for local processing. Do not commit customer Manifest files, generated CSVs, credentials, or other confidential operational data to this repository.

## Validation status

The v0.3.0 source bundle includes automated tests for the conversion logic. The project author reported 5 TypeScript tests and 8 Python tests passing. A full Vite production build and end-user Destin8 import validation remain separate verification steps.

## License

This project is licensed under the [MIT License](./LICENSE).
