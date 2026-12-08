function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

function contrast(a: number, b: number): number {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Picks black or white text, whichever has the higher WCAG contrast on the given #rrggbb background. */
export function readableTextColor(background: string): '#000000' | '#ffffff' {
  const l = luminance(background);
  return contrast(l, 0) >= contrast(l, 1) ? '#000000' : '#ffffff';
}
