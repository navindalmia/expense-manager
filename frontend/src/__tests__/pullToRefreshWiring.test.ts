import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (screen: string): string => readFileSync(resolve(__dirname, '../screens', screen), 'utf8');

describe('pull to refresh wiring', () => {
  it.each(['HomeScreen.tsx', 'ExpenseListScreen.tsx'])('should give the %s list a refresh control', (screen) => {
    expect(read(screen)).toMatch(/refreshControl=\{pullToRefresh\(/);
  });
});
