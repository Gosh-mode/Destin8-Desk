# Changelog

## 0.3.0

- UMC output `Marks` is now populated from the matching source `Customer Reference` column.
- The source workbook's own `Marks` column is ignored for this mapping.
- Updated Chinese and English UI copy to say the tool converts the corresponding manifest supplied by the customer.
- Added Electron desktop packaging: Windows portable `.exe`, macOS `.dmg`, and Linux `.AppImage` targets.
- Added GitHub Actions workflow to build platform-specific desktop artifacts on native runners.
- Kept the same local-only file processing model.

## 0.2.0

- Added UMC output and moved it before Devan and Out.
- Added editable Port, CargoBroker, and AgentRef fields with locally saved suggestions.
- Improved ContainerID detection and added editable ContainerID input.
- Added persistent Haulier Name setting.
- Kept web and Python conversion rules in sync.
