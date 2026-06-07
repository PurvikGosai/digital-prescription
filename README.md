# Digital Prescription Local Prototype

This is a standalone local Next.js prototype for a SamvaadAI digital prescription flow.

## What it does

- Provides a tablet/stylus-friendly handwriting canvas for the doctor.
- Captures handwritten prescription strokes locally in the browser.
- Simulates AI handwriting recognition with an editable recognized text area.
- Parses medicines, strength, dosage, duration, and instructions.
- Adds medicine-name suggestions from the local drug name list.
- Auto-normalizes parsed medicine rows to the closest name in the local drug list.
- Generates a clean digital prescription preview.
- Supports print/save as PDF through the browser print dialog.
- Exports prescription data as JSON for later API integration.

## How to run

Install dependencies and start the local dev server:

```bash
npm install
npm run dev
```

Then open `http://localhost:3000`.

## Current AI status

The recognition button sends the handwritten canvas image to the local Next.js API route at `app/api/recognize/route.js`.

To enable real AI recognition, create `.env.local`:

```bash
OPENAI_API_KEY=your_openai_api_key_here
OPENAI_MODEL=gpt-4o-mini
```

Then restart the dev server.

If no API key is configured, the app will still run, but handwritten recognition will show a setup message.

For SamvaadAI integration, keep `recognizeHandwriting()` in `components/DigitalPrescription.jsx` and replace the `/api/recognize` implementation with the SamvaadAI backend call.

Suggested future flow:

1. Convert canvas to an image with `canvas.toDataURL("image/png")`.
2. Send the image to the SamvaadAI backend.
3. Use a vision/OCR model to read the handwriting.
4. Normalize medicine names against a drug database.
5. Return recognized text plus confidence scores.
6. Keep the editable review step before final prescription generation.

## Files

- `app/layout.jsx` - Root app shell and metadata.
- `app/page.jsx` - Home page route.
- `app/api/recognize/route.js` - Handwriting image recognition endpoint.
- `app/api/medicines/route.js` - Medicine-name search endpoint.
- `app/api/normalize-medicines/route.js` - Best-match endpoint for auto-filling parsed prescription rows.
- `app/globals.css` - Responsive UI styling.
- `components/DigitalPrescription.jsx` - Canvas drawing, recognition placeholder, parsing, preview, export.
- `lib/medicineSearch.js` - Shared medicine search and matching helpers.
- `data/medicineNames.json` - Extracted medicine names from the provided Excel files.
- `scripts/extract-medicine-names.py` - Names-only extractor for the provided workbooks.
