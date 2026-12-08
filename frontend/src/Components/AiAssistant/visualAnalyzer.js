/**
 * Extracts dominant outfit colors and brightness directly from image pixels
 * using an offscreen HTML5 canvas (never reads the file name).
 * Also converts formats like AVIF into JPEG for wider Vision API compatibility.
 */
export function classifyRgbPixel(r, g, b) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const diff = max - min;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;

  if (lum < 55 && diff < 40) return "black";
  if (lum > 218 && diff < 28) return "white";
  if (diff < 36) {
    if (r >= g && g >= b && lum >= 145) return "beige";
    return lum < 120 ? "black" : "beige";
  }

  // Hue in degrees [0..360)
  let hue = 0;
  if (max === r) hue = ((g - b) / diff) % 6;
  else if (max === g) hue = (b - r) / diff + 2;
  else hue = (r - g) / diff + 4;
  hue = Math.round(hue * 60);
  if (hue < 0) hue += 360;

  if (hue >= 15 && hue < 45) {
    return lum > 150 ? "beige" : "red";
  }
  if (hue >= 45 && hue < 75) return "yellow";
  if (hue >= 75 && hue < 165) return "green";
  if (hue >= 165 && hue < 255) return "blue";
  if (hue >= 255 && hue < 305) return "purple";
  if (hue >= 305 && hue < 345) return "pink";
  return lum > 170 && diff < 90 ? "pink" : "red";
}

export async function analyzeImagePixels(file) {
  if (
    !file ||
    typeof document === "undefined" ||
    typeof Image === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return { uploadFile: file, visualFeatures: null };
  }

  const size = 48;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext?.("2d");
  if (!ctx) {
    return { uploadFile: file, visualFeatures: null };
  }

  const objectUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Image decode timeout")), 1500);
      const imageEl = new Image();
      imageEl.onload = () => {
        clearTimeout(timer);
        resolve(imageEl);
      };
      imageEl.onerror = () => {
        clearTimeout(timer);
        reject(new Error("Image decode failed"));
      };
      imageEl.src = objectUrl;
    });

    ctx.drawImage(img, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);

    const colorCounts = {};
    let totalLum = 0;
    let sampled = 0;

    // Focus on center 65% where the outfit typically sits, ignoring outer background margins
    for (let y = 8; y < 40; y += 1) {
      for (let x = 8; x < 40; x += 1) {
        const idx = (y * size + x) * 4;
        const alpha = data[idx + 3];
        if (alpha < 128) continue;

        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        totalLum += lum;
        sampled += 1;

        const bucket = classifyRgbPixel(r, g, b);
        colorCounts[bucket] = (colorCounts[bucket] || 0) + 1;
      }
    }

    if (sampled === 0) {
      return { uploadFile: file, visualFeatures: null };
    }

    const sortedColors = Object.entries(colorCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([color]) => color)
      .slice(0, 2);

    const avgLum = totalLum / sampled;
    const brightness = avgLum < 90 ? "dark" : avgLum > 175 ? "light" : "medium";

    let uploadFile = file;
    if (/avif/i.test(file.type || "") && typeof canvas.toBlob === "function") {
      const jpegBlob = await new Promise((resolve) =>
        canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.9)
      );
      if (jpegBlob) {
        uploadFile = new File([jpegBlob], "look.jpg", { type: "image/jpeg" });
      }
    }

    return {
      uploadFile,
      visualFeatures: {
        colors: sortedColors,
        brightness,
      },
    };
  } catch (_) {
    return { uploadFile: file, visualFeatures: null };
  } finally {
    URL.revokeObjectURL?.(objectUrl);
  }
}
