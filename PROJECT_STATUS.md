# Project Status

## Implemented in public prototype
- Offline browser Drawing Review / Inspection foundation.
- PDF import and browser preview, editable dimension register, Review / Verified / Missing flags.
- Manual inspection entry and tolerance-based PASS / REJECT / HOLD logic.
- CSV export, JSON backup/restore and print report.
- Part Studio page with multi-format selection, visible SELECTED/READING/READY/UNSUPPORTED/ERROR states, local PDF/image preview, PDF signature check, basic ASCII DXF entity-count check, manually entered part metadata, illustrative dimension-based extrusion preview, local part record, JSON export and printable sticker layout.

## Prototype limitations
- PDF/image files are read locally for preview; PDF signature is checked. DXF only receives a basic ASCII entity-count check. This is not full drawing parsing.
- No AI/OCR extraction, full DWG/DXF geometry parsing, CAD reconstruction, or engineering-grade 3D solid. DWG remains unsupported.
- Current 3D preview is an illustrative rectangular extrusion based only on manually entered width, length and thickness.
- Sticker is a print layout with textual Part ID; machine-readable barcode/QR generation and scanner lookup are NOT implemented.
- No production-ready approval workflow, multi-user sync, or audit trail yet.

## Next engineering milestones
1. PDF/DXF parsing and dimension extraction with source traceability.
2. DWG adapter using a properly licensed CAD SDK.
3. Geometry validation and Open CASCADE solid generation; STEP/STL/GLB export.
4. Machine-readable barcode/QR, printer support and scan-to-part lookup.
5. Approved revision control, measurement plan, inspection audit trail and PDF/Excel reports.
6. Electron + SQLite offline desktop packaging and controlled production pilot.

## Production warning
Do not use the illustrative 3D preview or unverified dimensions/tolerances for production decisions. Engineering and Quality approval is mandatory.
