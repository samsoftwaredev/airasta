import fetch from "node-fetch";

const {
  REPLICATE_API_TOKEN,
  REPLICATE_MODEL,
  REPLICATE_NEGATIVE_PROMPT = "",
} = process.env;

if (!REPLICATE_API_TOKEN || !REPLICATE_MODEL) {
  throw new Error("Missing Replicate env vars");
}

// A simple image-to-image run using a signed URL as input.
// You can tweak "prompt" and "strength"/"guidance" per model docs.
export async function runReplicate({ imageUrl, length, thickness, color }) {
  const prompt = [
    "Add realistic, natural-looking dreadlocks to the person in the input photo.",
    "The style must preserve facial identity and lighting.",
    `Dreadlock length: ${toBand(length, ["short", "medium", "long"])}.`,
    `Dreadlock thickness: ${toBand(thickness, ["thin", "medium", "thick"])}.`,
    `Dreadlock color: ${color}.`,
    "Professional studio photo quality, photorealistic, sharp details, correct hairline, no artifacts.",
  ].join(" ");

  const body = {
    // Replicate "predictions" API; model ref is like "owner/model:version" or "owner/model"
    version: REPLICATE_MODEL, // keep flexible; many models accept "image", "prompt"
    input: {
      prompt,
      negative_prompt: REPLICATE_NEGATIVE_PROMPT,
      image: imageUrl,
      // Add model-specific params if desired, e.g. strength, scheduler, guidance_scale, seed
    },
  };

  const headers = {
    Authorization: `Token ${REPLICATE_API_TOKEN}`,
    "Content-Type": "application/json",
  };

  const p = await fetch("https://api.replicate.com/v1/predictions", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  }).then((r) => r.json());

  if (p.error) throw new Error(p.error);

  // Poll until finished
  let prediction = p;
  while (
    prediction.status === "starting" ||
    prediction.status === "processing" ||
    prediction.status === "queued"
  ) {
    await new Promise((r) => setTimeout(r, 2000));
    prediction = await fetch(
      `https://api.replicate.com/v1/predictions/${p.id}`,
      { headers }
    ).then((r) => r.json());
  }

  if (prediction.status !== "succeeded") {
    throw new Error("Replicate generation failed");
  }

  const output = Array.isArray(prediction.output)
    ? prediction.output[0]
    : prediction.output;
  return { imageUrl: output };
}

function toBand(n, labels) {
  const idx = Math.min(
    labels.length - 1,
    Math.max(0, Math.floor((n / 100) * labels.length))
  );
  return labels[idx];
}
