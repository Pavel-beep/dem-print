import { formatFromName, MeshParseError, parseAndAnalyze } from '../lib/mesh-parse';

interface MeshRequest {
  id: number;
  name: string;
  buffer: ArrayBuffer;
}

interface WorkerScope {
  onmessage: ((event: MessageEvent<MeshRequest>) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
}

const ctx = self as unknown as WorkerScope;

ctx.onmessage = (event) => {
  const { id, name, buffer } = event.data;
  try {
    const format = formatFromName(name);
    if (!format) throw new MeshParseError('parse');
    const result = parseAndAnalyze(buffer, format);
    ctx.postMessage({ id, ok: true, result }, [result.vertices.buffer, result.indices.buffer]);
  } catch (error) {
    const code = error instanceof MeshParseError ? error.code : 'parse';
    ctx.postMessage({ id, ok: false, code });
  }
};
