import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { clearPrivatePaperCache, loadPrivatePaper, PaperIntegrityError, privatePaperKey } = await import('./private-paper');
const { sha256 } = await import('./bundle');

const text = '{"meta":{},"questions":[]}\n';
const entry = { slug: 'paper-2-set-b', sha256: sha256(text) } as never;

describe('loadPrivatePaper', () => {
  beforeEach(() => clearPrivatePaperCache());

  test('reads the subject/slug key and returns the parsed paper when the hash matches', async () => {
    const read = vi.fn(async () => text);
    expect(await loadPrivatePaper('igcse-maths-0580', entry, read)).toEqual({ meta: {}, questions: [] });
    expect(read).toHaveBeenCalledWith('predicted-papers/igcse-maths-0580/paper-2-set-b.json');
    expect(privatePaperKey('ib-maths-aa-hl', 'paper-1-set-b')).toBe('predicted-papers/ib-maths-aa-hl/paper-1-set-b.json');
  });

  test('refuses bytes that do not match the manifest hash', async () => {
    await expect(loadPrivatePaper('igcse-maths-0580', entry, async () => text.replace('[]', '[1]'))).rejects.toBeInstanceOf(PaperIntegrityError);
  });

  test('a missing object is undefined; a verified paper is cached by hash', async () => {
    expect(await loadPrivatePaper('igcse-maths-0580', entry, async () => undefined)).toBeUndefined();
    const read = vi.fn(async () => text);
    await loadPrivatePaper('igcse-maths-0580', entry, read);
    await loadPrivatePaper('igcse-maths-0580', entry, read);
    expect(read).toHaveBeenCalledTimes(1);
  });
});
