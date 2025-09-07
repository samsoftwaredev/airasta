import React, { useMemo, useRef, useState, useEffect } from "react";
import {
  Box,
  Button,
  Container,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Typography,
  Slider,
  Paper,
  LinearProgress,
  TextField,
} from "@mui/material";
import axios from "axios";
import heic2any from "heic2any";

const MAX_SIDE = 2048;
const MAX_BYTES = 8 * 1024 * 1024;

export default function App() {
  const [ageOk, setAgeOk] = useState(localStorage.getItem("age_ok") === "1");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [length, setLength] = useState(50);
  const [thickness, setThickness] = useState(50);
  const [color, setColor] = useState("#2f2f2f");
  const [processing, setProcessing] = useState(false);
  const [resultUrl, setResultUrl] = useState("");
  const [remaining, setRemaining] = useState(null);
  const [whatsApp, setWhatsApp] = useState("");

  useEffect(() => {
    axios
      .get("/api/remaining", { withCredentials: true })
      .then((r) => setRemaining(r.data.remaining))
      .catch(() => {});
    axios.get("/api/remaining", { withCredentials: true });
  }, []);

  const handleAge = (ok) => {
    if (ok) {
      localStorage.setItem("age_ok", "1");
      setAgeOk(true);
    } else {
      alert("Debes tener 16 años o más para usar esta app.");
    }
  };

  async function onFileChange(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    const converted = await ensureJpegAndResize(f);
    if (converted.size > MAX_BYTES) {
      alert("La imagen sigue siendo muy grande (>8MB) después de optimizarla.");
      return;
    }
    setFile(converted);
    setPreview(URL.createObjectURL(converted));
  }

  async function onProcess() {
    if (!file) return;
    if (remaining === 0) {
      alert(
        "Has alcanzado el límite de 3 intentos por día en este dispositivo."
      );
      return;
    }
    setProcessing(true);
    setResultUrl("");
    try {
      const fd = new FormData();
      fd.append("image", file);
      fd.append("length", String(length));
      fd.append("thickness", String(thickness));
      fd.append("color", color);
      const r = await axios.post("/api/process", fd, { withCredentials: true });
      setResultUrl(r.data.imageUrl);
      // refresh remaining
      const rem = await axios.get("/api/remaining", { withCredentials: true });
      setRemaining(rem.data.remaining);
    } catch (err) {
      alert(err?.response?.data?.error || "Error al procesar la imagen");
    } finally {
      setProcessing(false);
    }
  }

  const bookHref = useMemo(() => {
    const base = "https://wa.me";
    const num = whatsApp || "";
    const msg = encodeURIComponent(
      "Hola, me gustó mi estilo de rastas generado en AI Rasta. ¡Quiero agendar!"
    );
    return num ? `${base}/${num}?text=${msg}` : "#";
  }, [whatsApp]);

  return (
    <Container maxWidth="sm" sx={{ py: 4 }}>
      <BrandHeader />
      {!ageOk && <AgeDialog onChoose={handleAge} />}

      <Paper
        elevation={3}
        sx={{
          p: 3,
          mt: 2,
          borderRadius: 3,
          background: "linear-gradient(135deg, #0d1f1a 0%, #1d3b30 100%)",
        }}
      >
        <Typography variant="h6" sx={{ color: "#f7f7f7", mb: 1 }}>
          Sube tu foto
        </Typography>
        <Typography variant="body2" sx={{ color: "#cfe5dd", mb: 2 }}>
          Máx. {MAX_SIDE}px por lado, hasta 8MB. HEIC se convierte
          automáticamente.
        </Typography>

        <input type="file" accept="image/*,.heic" onChange={onFileChange} />
        {preview && (
          <Box sx={{ mt: 2, display: "flex", justifyContent: "center" }}>
            <img
              src={preview}
              alt="preview"
              style={{ maxWidth: "100%", borderRadius: 12 }}
            />
          </Box>
        )}

        <Box sx={{ mt: 3 }}>
          <Typography sx={{ color: "#f7f7f7" }}>Largo de las rastas</Typography>
          <Slider value={length} onChange={(_, v) => setLength(v)} />
          <Typography sx={{ color: "#f7f7f7" }}>
            Grosor de las rastas
          </Typography>
          <Slider value={thickness} onChange={(_, v) => setThickness(v)} />
          <Typography sx={{ color: "#f7f7f7" }}>Color</Typography>
          <TextField
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            sx={{ mt: 1, width: 120, background: "#fff", borderRadius: 1 }}
          />
        </Box>

        <Box sx={{ mt: 3, display: "flex", gap: 2, alignItems: "center" }}>
          <Button
            disabled={!file || processing}
            variant="contained"
            onClick={onProcess}
          >
            Generar estilo
          </Button>
          {processing && (
            <Box sx={{ flex: 1 }}>
              <LinearProgress />
            </Box>
          )}
          {remaining !== null && (
            <Typography sx={{ ml: "auto", color: "#cfe5dd" }}>
              Intentos hoy: {remaining}/3
            </Typography>
          )}
        </Box>
      </Paper>

      {resultUrl && (
        <Paper elevation={2} sx={{ p: 3, mt: 3, borderRadius: 3 }}>
          <Typography variant="h6">Tu resultado</Typography>
          <Box sx={{ mt: 2, display: "flex", justifyContent: "center" }}>
            <img
              src={resultUrl}
              alt="resultado"
              style={{ maxWidth: "100%", borderRadius: 12 }}
            />
          </Box>
          <Box sx={{ mt: 2, display: "flex", gap: 1, alignItems: "center" }}>
            <TextField
              label="Número de WhatsApp (solo dígitos)"
              value={whatsApp}
              onChange={(e) => setWhatsApp(e.target.value.replace(/\D/g, ""))}
            />
            <Button
              disabled={!whatsApp}
              variant="outlined"
              href={bookHref}
              target="_blank"
            >
              Reservar por WhatsApp
            </Button>
          </Box>
        </Paper>
      )}

      <FooterLinks />
    </Container>
  );
}

/** Age gate dialog */
function AgeDialog({ onChoose }) {
  return (
    <Dialog open>
      <DialogTitle>Confirmación de edad</DialogTitle>
      <DialogContent>
        <Typography>¿Tienes 16 años o más?</Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => onChoose(false)}>No</Button>
        <Button variant="contained" onClick={() => onChoose(true)}>
          Sí
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function BrandHeader() {
  return (
    <Box sx={{ textAlign: "center" }}>
      <Typography
        variant="h3"
        sx={{
          fontWeight: 800,
          letterSpacing: 0.5,
          background: "linear-gradient(90deg,#d2a93a,#4bbd76)",
          WebkitBackgroundClip: "text",
          color: "transparent",
        }}
      >
        AI Rasta
      </Typography>
      <Typography sx={{ color: "#567", mt: 1 }}>
        Sube tu foto · Prueba tus rastas · Reserva por WhatsApp
      </Typography>
    </Box>
  );
}

function FooterLinks() {
  return (
    <Box sx={{ mt: 4, textAlign: "center", color: "#667" }}>
      <a href="/tos" style={{ marginRight: 12 }}>
        Términos
      </a>
      <a href="/privacy">Privacidad</a>
    </Box>
  );
}

/** Util: HEIC->JPEG + resize to MAX_SIDE */
async function ensureJpegAndResize(file) {
  const isHeic =
    /\.heic$/i.test(file.name) ||
    file.type === "image/heic" ||
    file.type === "image/heif";
  let blob = file;

  if (isHeic) {
    const converted = await heic2any({
      blob: file,
      toType: "image/jpeg",
      quality: 0.92,
    });
    blob = converted instanceof Blob ? converted : converted[0];
  }

  const img = await blobToImage(blob);
  const { canvas, mime } = drawResized(img, MAX_SIDE);
  const quality = 0.9;
  const outBlob = await new Promise((res) =>
    canvas.toBlob(res, "image/jpeg", quality)
  );
  return new File([outBlob], "upload.jpg", { type: "image/jpeg" });
}

function blobToImage(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = reject;
    img.src = url;
  });
}

function drawResized(img, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(img, 0, 0, w, h);
  return { canvas, mime: "image/jpeg" };
}
