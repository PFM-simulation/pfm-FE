import { DOWNLOAD_MAX_BYTES, downloadSizeError } from '@/lib/api/downloadTransport';

const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});
function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
export function safeArchivePath(path: string): string {
  if (!path || path.startsWith('/') || /[:\\\x00-\x1f]/.test(path) || path.split('/').some(part => !part || part === '.' || part === '..')) throw new Error('원본 VTK 파일의 상대 경로를 확인할 수 없습니다.');
  return path;
}

/** Bounded, uncompressed ZIP: raw solver bytes and relative PVTR references are preserved. */
export class ZipStore {
  private parts: Blob[] = [];
  private directory: Blob[] = [];
  private paths = new Set<string>();
  private size = 0;
  private directorySize = 0;

  add(path: string, bytes: Uint8Array<ArrayBuffer>): void {
    const name = new TextEncoder().encode(safeArchivePath(path));
    if (name.length > 65535 || this.paths.size >= 65535 || this.paths.has(path)) throw new Error('ZIP 파일 목록이 올바르지 않습니다.');
    if (this.size + this.directorySize + bytes.length + name.length * 2 + 98 > DOWNLOAD_MAX_BYTES) throw downloadSizeError();
    const crc = crc32(bytes);
    const header = new Uint8Array(30), view = new DataView(header.buffer);
    view.setUint32(0, 0x04034b50, true); view.setUint16(4, 20, true); view.setUint16(6, 0x800, true);
    view.setUint16(12, 33, true); view.setUint32(14, crc, true); view.setUint32(18, bytes.length, true); view.setUint32(22, bytes.length, true); view.setUint16(26, name.length, true);
    const central = new Uint8Array(46), centralView = new DataView(central.buffer);
    centralView.setUint32(0, 0x02014b50, true); centralView.setUint16(4, 20, true); centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0x800, true); centralView.setUint16(14, 33, true); centralView.setUint32(16, crc, true);
    centralView.setUint32(20, bytes.length, true); centralView.setUint32(24, bytes.length, true); centralView.setUint16(28, name.length, true); centralView.setUint32(42, this.size, true);
    this.parts.push(new Blob([header, name, bytes])); this.directory.push(new Blob([central, name]));
    this.size += header.length + name.length + bytes.length; this.directorySize += central.length + name.length; this.paths.add(path);
  }

  finish(): Blob {
    const end = new Uint8Array(22), view = new DataView(end.buffer);
    view.setUint32(0, 0x06054b50, true); view.setUint16(8, this.paths.size, true); view.setUint16(10, this.paths.size, true);
    view.setUint32(12, this.directorySize, true); view.setUint32(16, this.size, true);
    return new Blob([...this.parts, ...this.directory, end], { type: 'application/zip' });
  }
}
