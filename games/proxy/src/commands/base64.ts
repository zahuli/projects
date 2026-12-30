import type { Command } from '../types';
import { fail, inputs, noInput, ok, options } from './util';

export default {
  name: 'base64',
  async run(args, ctx) {
    const o = options('base64', args, 'd', '', ['--decode']);
    if (o.error) return o.error;
    const none = noInput('base64', o.rest, ctx);
    if (none) return none;
    const { list, err } = inputs('base64', o.rest, ctx);
    if (err) return fail(err);
    const text = list.map((f) => f.text).join('');
    if (o.flags.has('d') || o.flags.has('decode')) {
      const clean = text.replace(/\s+/g, '');
      if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4) return fail('base64: invalid input');
      return ok(new TextDecoder().decode(Uint8Array.from(atob(clean), (c) => c.charCodeAt(0))));
    }
    let bytes = '';
    for (const b of new TextEncoder().encode(text)) bytes += String.fromCharCode(b);
    return ok(btoa(bytes).replace(/.{1,76}/g, '$&\n'));
  },
} satisfies Command;
