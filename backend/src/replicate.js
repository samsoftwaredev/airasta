import fetch from "node-fetch";

const {
  REPLICATE_API_TOKEN,
  REPLICATE_MODEL,
  REPLICATE_NEGATIVE_PROMPT = [
    "different person, face swap, identity change, changed ethnicity, age change",
    "warped face, stretched features, asymmetry, extra faces",
    "wig look, helmet hair, floating hair, hair clipping through skin",
    "blurry, low-res, over-smoothed, cartoon, CGI, painting, watermark, text, logo",
  ].join(", "),
} = process.env;

if (!REPLICATE_API_TOKEN || !REPLICATE_MODEL) {
  throw new Error("Missing Replicate env vars");
}

// A simple image-to-image run using a signed URL as input.
// You can tweak "prompt" and "strength"/"guidance" per model docs.
export async function runReplicate({ imageUrl, length, thickness, color }) {
  const prompt = [
    "High-quality, photorealistic face swap between two provided images.",
    " Use the body, clothing, background, and framing.",
    " Extract this face and blend it seamlessly onto Image A’s head.",
    "Requirements:",
    "- Preserve the identity of the person from Image B: same facial proportions, skin tone, ethnicity, expression, and jawline.",
    "- Align facial features correctly with the head position and angle of Image A.",
    "- Ensure natural skin tone blending, consistent lighting, and realistic shadows.",
    "- Keep the background, body, and clothing from Image A untouched.",
    "- Avoid artifacts, distortions, or uncanny results.",
    "- Maintain high resolution and sharpness with natural skin texture (no plastic-like surfaces).",
    "Style Goal: The final image must look like a professional studio photograph where the edit is undetectable and completely natural.",
    "Additional Styling:",
    `Add realistic dreadlocks rooted at the scalp with a correct hairline and clean parting; dreadlock length: ${toBand(
      length,
      ["short", "medium", "long"]
    )}, thickness: ${toBand(thickness, [
      "thin",
      "medium",
      "thick",
    ])}, color: ${color}. Ensure the dreadlocks integrate naturally with the head and cast realistic shadows.`,
  ].join(" ");

  const body = {
    // Replicate "predictions" API; model ref is like "owner/model:version" or "owner/model"
    version: REPLICATE_MODEL, // keep flexible; many models accept "image", "prompt"
    input: {
      prompt,
      negative_prompt: REPLICATE_NEGATIVE_PROMPT,
      image: imageUrl,
      strength: 0.3, // 0.25–0.45 → lower = more identity preserved
      guidance_scale: 6.5, // 5–7 keeps prompt influence without drifting identity
      num_inference_steps: 28, // 24–32 often enough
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
