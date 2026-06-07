import { NextResponse } from "next/server";

const recognitionPrompt = `You are reading a doctor's handwritten prescription image.

Extract only prescription text. Return strict JSON with this shape:
{
  "recognizedText": "One medicine per line. Include Advice line if present.",
  "confidence": 0.0,
  "warnings": []
}

Rules:
- Preserve medicine names, strengths, dosage timing, duration, and food instructions.
- Use common prescription wording like "Tab Medicine 500 mg - 1-0-1 after food x 5 days".
- If handwriting is unclear, make the safest likely reading and add a warning.
- Do not invent medicines that are not visible.`;

function parseModelText(text) {
  const cleaned = text
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();

  return JSON.parse(cleaned);
}

export async function POST(request) {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    return NextResponse.json(
      {
        error: "Recognition is not configured. Add OPENAI_API_KEY to .env.local and restart the dev server."
      },
      { status: 503 }
    );
  }

  const { image } = await request.json();

  if (!image || typeof image !== "string" || !image.startsWith("data:image/")) {
    return NextResponse.json({ error: "A canvas image data URL is required." }, { status: 400 });
  }

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text: recognitionPrompt
            },
            {
              type: "input_image",
              image_url: image,
              detail: "high"
            }
          ]
        }
      ],
      max_output_tokens: 900
    })
  });

  const data = await response.json();

  if (!response.ok) {
    return NextResponse.json(
      {
        error: data?.error?.message || "AI recognition failed."
      },
      { status: response.status }
    );
  }

  try {
    const outputText = data.output_text || data.output?.flatMap((item) => item.content || []).find((item) => item.text)?.text || "";
    const parsed = parseModelText(outputText);

    return NextResponse.json({
      recognizedText: parsed.recognizedText || "",
      confidence: typeof parsed.confidence === "number" ? parsed.confidence : null,
      warnings: Array.isArray(parsed.warnings) ? parsed.warnings : []
    });
  } catch {
    return NextResponse.json(
      {
        error: "AI returned text, but it was not valid prescription JSON."
      },
      { status: 502 }
    );
  }
}
