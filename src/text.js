const sentenceBoundaries = new Intl.Segmenter(undefined, { granularity: "sentence" });
const wordBoundaries = new Intl.Segmenter(undefined, { granularity: "word" });

export function* speechSegments(text) {
  for (const { segment } of sentenceBoundaries.segment(text.replace(/\s+/gu, " ").trim())) {
    if (segment.length <= 120) {
      if (segment.trim()) yield segment.trim();
      continue;
    }
    let buffer = "";
    for (const { segment: word } of wordBoundaries.segment(segment)) {
      if (buffer.length + word.length > 120 && buffer.trim()) {
        yield buffer.trim();
        buffer = "";
      }
      const characters = Array.from(word);
      while (characters.length > 120) yield characters.splice(0, 120).join("");
      buffer += characters.join("");
    }
    if (buffer.trim()) yield buffer.trim();
  }
}
