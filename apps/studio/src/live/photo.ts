export type Photo = { src: string; /** Small enough for a model to look at. */ small: string; w: number; h: number };

async function read(blob: Blob): Promise<Photo> {
  const image = await createImageBitmap(blob);
  const scaled = (most: number, quality: number) => {
    const k = Math.min(1, most / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [Math.max(1, Math.round(image.width * k)), Math.max(1, Math.round(image.height * k))];
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#fff";
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.drawImage(image, 0, 0, canvas.width, canvas.height);
    return { src: canvas.toDataURL("image/jpeg", quality), w: canvas.width, h: canvas.height };
  };
  try {
    return { ...scaled(1100, 0.84), small: scaled(420, 0.72).src };
  } finally {
    image.close();
  }
}

export const fromFile = (file: Blob) => read(file);
/** A photo of a page, small enough to be sent and large enough to be read. */
export async function smaller(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file);
  const k = Math.min(1, 2400 / Math.max(image.width, image.height));
  const canvas = new OffscreenCanvas(Math.round(image.width * k), Math.round(image.height * k));
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#fff";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.convertToBlob({ type: "image/jpeg", quality: 0.88 });
}
export async function fromWeb(url: string, signal: AbortSignal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Picture ${res.status}`);
  return read(await res.blob());
}
