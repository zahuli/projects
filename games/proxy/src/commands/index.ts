import type { Command } from '../types';

const files = import.meta.glob<{ default?: Command }>('./*.ts', { eager: true });
/** Sve komande igre, po imenu. Nova komanda je samo novi fajl u ovom folderu. */
export const COMMANDS: Record<string, Command> = {};
for (const f of Object.values(files)) if (f.default) COMMANDS[f.default.name] = f.default;
