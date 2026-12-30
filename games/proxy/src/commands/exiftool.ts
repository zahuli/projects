import type { Command } from '../types';
import { basename, byteLength } from '../shell/vfs';
import { fail, message, ok } from './util';

export default {
  name: 'exiftool',
  async run(args, ctx) {
    const files = args.filter((a) => !a.startsWith('-'));
    if (files.length !== args.length) return fail('exiftool: option not supported in this simulation');
    if (!files.length) return fail('Syntax:  exiftool FILE');
    let out = '';
    let err = '';
    for (const f of files) {
      try {
        const n = ctx.fs.file(f);
        const size = n.size ?? byteLength(ctx.fs.env.content(n));
        const jpg = /\.jpe?g$/i.test(f);
        const fields: Record<string, string> = {
          'ExifTool Version Number': '12.40',
          'File Name': basename(ctx.fs.abs(f)),
          'File Size': size > 1e6 ? `${(size / 1048576).toFixed(1)} MiB` : size > 1024 ? `${(size / 1024).toFixed(0)} KiB` : `${size} bytes`,
          'File Modification Date/Time': (n.mtime ?? '').replace('T', ' ').replace(/^(\d+)-(\d+)-/, '$1:$2:'),
          'File Type': jpg ? 'JPEG' : 'TXT',
          'MIME Type': jpg ? 'image/jpeg' : 'text/plain',
          ...n.exif,
        };
        if (files.length > 1) out += `======== ${f}\n`;
        out += Object.entries(fields).map(([k, v]) => `${k.padEnd(32)}: ${v}\n`).join('');
        ctx.emit({ type: 'fileRead', host: ctx.host.hostname, path: ctx.fs.abs(f) });
      } catch (e) { err += message(e) === 'No such file or directory' ? `Error: File not found - ${f}\n` : `Error: ${message(e)} - ${f}\n`; }
    }
    return err ? fail(err, 1, out) : ok(out);
  },
} satisfies Command;
