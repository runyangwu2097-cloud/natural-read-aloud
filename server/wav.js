export function wav(chunks, sampleRate) {
  const gap = Math.round(sampleRate / 10);
  const length = chunks.reduce((total, chunk) => total + chunk.length, 0) + gap * (chunks.length - 1);
  const output = Buffer.alloc(44 + length * 2);
  output.write("RIFF", 0);
  output.writeUInt32LE(output.length - 8, 4);
  output.write("WAVEfmt ", 8);
  output.writeUInt32LE(16, 16);
  output.writeUInt16LE(1, 20);
  output.writeUInt16LE(1, 22);
  output.writeUInt32LE(sampleRate, 24);
  output.writeUInt32LE(sampleRate * 2, 28);
  output.writeUInt16LE(2, 32);
  output.writeUInt16LE(16, 34);
  output.write("data", 36);
  output.writeUInt32LE(length * 2, 40);
  let offset = 44;
  for (const chunk of chunks) {
    for (const sample of chunk) {
      output.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sample)) * 32767), offset);
      offset += 2;
    }
    offset += gap * 2;
  }
  return output;
}
