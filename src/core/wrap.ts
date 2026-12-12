/** Pure text line-wrapper preserving paragraphs and clipping gracefully with an ellipsis. */
export function wrapText(
  text: string,
  maxWidth: number,
  measure: (segment: string) => number,
  maxLines?: number,
): string[] {
  const clean = text.replace(/\r\n/g, '\n').trim();
  if (!clean) return [];

  const paragraphs = clean.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      if (lines.length > 0) lines.push('');
      continue;
    }

    const words = trimmed.split(/\s+/);
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (measure(candidate) <= maxWidth) {
        current = candidate;
      } else {
        if (current) {
          lines.push(current);
          current = word;
        } else {
          // Hard-split single overlong word
          let chunk = '';
          for (const ch of word) {
            if (measure(chunk + ch) <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        }
      }
    }

    if (current) lines.push(current);
  }

  if (maxLines !== undefined && lines.length > maxLines) {
    const sliced = lines.slice(0, maxLines);
    let last = sliced[maxLines - 1].replace(/[.,;:!?—-]+$/, '');
    while (last.length > 1 && measure(`${last}…`) > maxWidth) {
      last = last.slice(0, -1).trimEnd();
    }
    sliced[maxLines - 1] = `${last}…`;
    return sliced;
  }

  return lines;
}
