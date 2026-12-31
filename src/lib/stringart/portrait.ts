export type FaceRegion = { x: number; y: number; width: number; height: number };

/** Alternativa local conservadora: regiões contíguas de pele, não reconhecimento de identidade. */
export function findSkinRegion(data: Uint8ClampedArray, width: number, height: number): FaceRegion | null {
  const skin = new Uint8Array(width * height);
  for (let i = 0; i < skin.length; i++) {
    const r = data[i * 4] ?? 0, g = data[i * 4 + 1] ?? 0, b = data[i * 4 + 2] ?? 0;
    skin[i] = Number(r > 65 && r > g * 1.08 && r > b * 1.15 && g > b * 0.9 && r - g < 95 && Math.max(r, g, b) - Math.min(r, g, b) > 18);
  }
  let result: FaceRegion | null = null, best = 0;
  for (let i = 0; i < skin.length; i++) {
    if (!skin[i]) continue;
    const queue = [i]; skin[i] = 0;
    let left = width, right = 0, top = height, bottom = 0;
    for (let k = 0; k < queue.length; k++) {
      const pixel = queue[k]!, x = pixel % width, y = Math.floor(pixel / width);
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
      for (const next of [x > 0 ? pixel - 1 : -1, x < width - 1 ? pixel + 1 : -1, pixel - width, pixel + width]) {
        if (next >= 0 && next < skin.length && skin[next]) { skin[next] = 0; queue.push(next); }
      }
    }
    const w = right - left + 1, h = bottom - top + 1;
    if (queue.length < width * height * 0.003 || w / h < 0.35 || w / h > 1.8 || h > height * 0.55) continue;
    const score = queue.length * (1 - top / height * 0.6) * (queue.length / (w * h));
    if (score > best) { best = score; result = { x: left / width, y: top / height, width: w / width, height: h / height }; }
  }
  return result;
}

/** Máscara suave do enquadramento do retrato: não pretende ser segmentação semântica. */
export function portraitMask(x: number, y: number): number {
  const head = Math.hypot((x - 0.5) / 0.29, (y - 0.40) / 0.37);
  const shoulders = Math.hypot((x - 0.5) / 0.40, (y - 0.91) / 0.35);
  const distance = Math.min(head, shoulders);
  return Math.max(0, Math.min(1, (1.28 - distance) / 0.35));
}
