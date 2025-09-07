import sharp from "sharp";

const { WATERMARK_TEXT = "AI Rasta", WATERMARK_OPACITY = 0.35 } = process.env;

export async function addWatermark(inputBuffer) {
  const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="200">
    <style>
      .t { font: 48px sans-serif; fill: white; opacity: ${Number(
        WATERMARK_OPACITY
      )}; }
    </style>
    <text x="0" y="60" class="t">${escapeXml(WATERMARK_TEXT)}</text>
  </svg>`;

  const overlay = Buffer.from(svg);
  const img = sharp(inputBuffer).jpeg({ quality: 92 });

  const { width, height } = await img.metadata();
  const left = Math.max(20, Math.floor((width || 1200) * 0.03));
  const top = Math.max(20, Math.floor((height || 1200) * 0.92));

  return await img
    .composite([{ input: overlay, top, left }])
    .jpeg({ quality: 92 })
    .toBuffer();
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
