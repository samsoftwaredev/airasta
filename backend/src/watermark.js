import sharp from "sharp";

export async function addWatermark(inputBuffer) {
  const text = process.env.WATERMARK_TEXT ?? "AI Rasta";
  const opacity = Number(process.env.WATERMARK_OPACITY ?? 0.35);

  // Read base size (auto-rotate + keep alpha)
  const base = sharp(inputBuffer).rotate().ensureAlpha();
  const { width: bw, height: bh } = await base.metadata();
  if (!bw || !bh) throw new Error("Invalid input image");

  // Padding and dynamic sizing
  const pad = Math.max(8, Math.round(Math.min(bw, bh) * 0.02)); // ~2% pad
  const fontSize = Math.max(12, Math.round(bw * 0.04)); // ~4% of width
  let ow = Math.max(1, bw - pad * 2); // overlay width fits inside
  let oh = Math.max(1, Math.round(fontSize * 1.6)); // overlay height fits text

  // If the image is extremely short, clamp overlay height
  if (oh + pad * 2 > bh) {
    // shrink font to fit height
    const scale = (bh - pad * 2) / oh;
    const newFont = Math.max(
      10,
      Math.floor(fontSize * Math.max(0.2, Math.min(1, scale)))
    );
    oh = Math.max(1, Math.round(newFont * 1.6));
  }

  // Build a right-sized SVG (no fixed 1200x200!)
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${ow}" height="${oh}">
      <style>
        .t { font: ${fontSize}px sans-serif; fill: white; opacity: ${opacity}; }
      </style>
      <text x="0" y="${Math.round(fontSize * 1.2)}" class="t">${escapeXml(
    text
  )}</text>
    </svg>`;

  const overlay = Buffer.from(svg);

  // Place bottom-left with padding; guaranteed to fit
  const left = pad;
  const top = Math.max(0, bh - oh - pad);

  const out = await base
    .composite([{ input: overlay, left, top }])
    .jpeg({ quality: 92 })
    .toBuffer();

  return out;
}

function escapeXml(str) {
  return String(str).replace(
    /[<>&'"]/g,
    (c) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        "'": "&apos;",
        '"': "&quot;",
      }[c])
  );
}
