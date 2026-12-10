# KNEST AI Drawing Intelligence

Offline-first engineering and quality workflow prototype for KNEST aluminium formwork parts.

## Current public prototype
- Drawing Review / Inspection: PDF preview, manually maintained dimension register, verification states, tolerance-based PASS/REJECT/HOLD, CSV export, JSON backup and print.
- Part Studio (part-studio.html): shows selected files and local read status; verifies PDF signature and previews PDF/image files in-browser; performs a basic ASCII DXF entity-count check; records part metadata; creates an illustrative rectangular extrusion preview from manually entered width/length/thickness; prints a part label layout; saves a local part record and exports JSON.
- Part Studio is a workflow prototype. PDF dimensions are not extracted; image OCR is not enabled; DXF support is only a basic ASCII entity check (not full geometry parsing); DWG is not parsed. No engineering-grade 3D solid is created.
- The label currently prints the Part ID as text. Machine-readable Code 128 / QR barcode and scanner validation are not yet implemented.

## Run
Open index.html or part-studio.html in a modern browser. No build step is required.

## Planned production architecture
1. File adapters: PDF/vector + scanned PDF, DXF, DWG (licensed compatible CAD SDK), JPG/PNG OCR.
2. Drawing extraction: title block, dimensions, units, tolerances, views, sections, holes, slots, grooves and revision metadata.
3. CAD reconstruction: generate editable solids from validated geometry; Open CASCADE based kernel; export STEP/STL/GLB.
4. Part master: Part ID, part name, width, length, IPO, project, drawing number, revision, unit and source-file traceability.
5. Label: validated Code 128 / QR generation, printer templates and scan-to-part lookup.
6. Inspection: barcode lookup, approved revision lock, measurement plan, actual readings, PASS/REJECT/HOLD, defect photos and audit trail.
7. Reports: PDF and Excel with 2D source reference, 3D view, sticker metadata, measurement results, inspector and approvals.
8. Offline desktop packaging: Electron shell, SQLite database, local file store, backup/restore.

## Important
Do not use illustrative model geometry or unverified extracted dimensions for production acceptance. Every generated model, drawing revision, nominal and tolerance must be verified and approved by authorized Engineering / Quality personnel before production use. Company/customer drawings may be confidential; do not commit them to this public repository.
