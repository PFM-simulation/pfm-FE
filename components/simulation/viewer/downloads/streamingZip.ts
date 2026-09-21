import { safeArchivePath } from './zipStore';
import type { DownloadChunkWriter } from '@/lib/downloads/chunks';

const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

/** ZIP32 STORE with data descriptors; retain directory metadata only, never file bodies. */
export class StreamingZip {
  private offset = 0;
  private directory: Uint8Array<ArrayBuffer>[] = [];
  private paths = new Set<string>();
  private active = false;
  private finished = false;

  constructor(private readonly write: DownloadChunkWriter) {}

  private async emit(bytes: Uint8Array<ArrayBuffer>): Promise<void> {
    if (this.offset + bytes.length > 0xffffffff) throw new Error('ZIP32 파일 크기 한도를 초과했습니다.');
    await this.write(bytes); this.offset += bytes.length;
  }

  async add(path: string, produce: (write: DownloadChunkWriter) => Promise<void>): Promise<void> {
    const name = new TextEncoder().encode(safeArchivePath(path));
    if (this.finished || this.active || this.paths.has(path) || this.paths.size >= 65535 || name.length > 65535) throw new Error('ZIP 파일 목록이 올바르지 않습니다.');
    this.active = true; this.paths.add(path);
    const start = this.offset;
    const header = new Uint8Array(30), view = new DataView(header.buffer);
    view.setUint32(0, 0x04034b50, true); view.setUint16(4, 20, true); view.setUint16(6, 0x808, true);
    view.setUint16(12, 33, true); view.setUint16(26, name.length, true);
    let crc = 0xffffffff, size = 0;
    try {
      await this.emit(header); await this.emit(name);
      await produce(async bytes => {
        if (size + bytes.length > 0xffffffff) throw new Error('ZIP32 파일 크기 한도를 초과했습니다.');
        for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
        size += bytes.length;
        await this.emit(bytes);
      });
      crc = (crc ^ 0xffffffff) >>> 0;
      const descriptor = new Uint8Array(16), descriptorView = new DataView(descriptor.buffer);
      descriptorView.setUint32(0, 0x08074b50, true); descriptorView.setUint32(4, crc, true);
      descriptorView.setUint32(8, size, true); descriptorView.setUint32(12, size, true);
      await this.emit(descriptor);
      const central = new Uint8Array(46), centralView = new DataView(central.buffer);
      centralView.setUint32(0, 0x02014b50, true); centralView.setUint16(4, 20, true); centralView.setUint16(6, 20, true);
      centralView.setUint16(8, 0x808, true); centralView.setUint16(14, 33, true); centralView.setUint32(16, crc, true);
      centralView.setUint32(20, size, true); centralView.setUint32(24, size, true); centralView.setUint16(28, name.length, true);
      centralView.setUint32(42, start, true);
      this.directory.push(central, name);
    } catch (error) { this.finished = true; throw error; }
    finally { this.active = false; }
  }

  async finish(): Promise<void> {
    if (this.finished || this.active) throw new Error('ZIP 저장 상태가 올바르지 않습니다.');
    this.finished = true;
    const start = this.offset;
    for (const bytes of this.directory) await this.emit(bytes);
    const end = new Uint8Array(22), view = new DataView(end.buffer);
    view.setUint32(0, 0x06054b50, true); view.setUint16(8, this.paths.size, true); view.setUint16(10, this.paths.size, true);
    view.setUint32(12, this.offset - start, true); view.setUint32(16, start, true);
    await this.emit(end); this.directory = [];
  }
}
