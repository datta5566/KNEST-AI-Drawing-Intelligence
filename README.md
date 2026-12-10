# KNEST AI Drawing Intelligence — Phase 2

Offline-first drawing review and inspection workbench for Windows 11 / Chrome / Edge. This public repository contains application source code only. Company/sample drawing PDFs and extracted drawing dimensions are intentionally excluded.

## Run
1. Download or clone this repository.
2. Open `index.html` in Chrome or Edge.
3. Use **PDF Import** to load an authorized drawing.
4. Add and verify dimensions in Drawing Analysis.
5. Enter actual measurements in Inspection.

## Included
- Local drawing register and PDF preview.
- Editable dimension register with Review / Verified / Missing status.
- Drawing-note review panel.
- Inspection result logic: numeric nominal + explicit ± tolerance only; missing/ambiguous tolerance becomes HOLD.
- CSV dimension export, JSON backup/restore, print report.
- No API key or cloud service; data stays in the current browser profile.

## Limits
This is an offline review/inspection foundation, NOT an AI OCR system or full CAD engine. Dimensions must be entered and verified against the approved released drawing. No exact 3D solid generation, native DWG parsing, or dimensional certification is included. Imported PDF files are previewed in the current browser session; PDF binary is not embedded in JSON backup.

## Not implemented
- Automatic AI/OCR dimension recognition.
- Native DWG CAD engine.
- Exact 2D-to-3D reconstruction or STEP generation.
- KNESTFS synchronization.

## Safety
Do not use unverified dimensions or tolerances for production acceptance. Validate inspection logic with Quality Engineering before shop-floor use. Do not upload confidential company drawings or customer data to a public repository.