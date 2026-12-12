const maxSide = 1600;

async function decode(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // Older Safari: decode through an <img>, which also applies the EXIF orientation.
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return image;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

/** Scales a phone photo down to at most 1600 px on its longest side and saves it as JPEG. */
export async function resizeImage(file: Blob): Promise<Blob> {
  const image = await decode(file);
  const width = image.width;
  const height = image.height;
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Deze foto kan niet worden verkleind.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  if ("close" in image) image.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Deze foto kan niet worden verkleind."))),
      "image/jpeg",
      0.85,
    ),
  );
}
