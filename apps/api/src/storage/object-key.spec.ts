import { assertObjectKey } from './object-key.js';
import { StorageError } from './object-storage.js';

describe('assertObjectKey', () => {
  it.each([
    'smoke/0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b.txt',
    'agencies/0193a1b2/galleries/0193a1b3/originals/0193a1b4.jpg',
    'a',
    'file_name-1.v2.webp',
  ])('accepts "%s"', (key) => {
    expect(assertObjectKey(key)).toBe(key);
  });

  it.each([
    ['empty', ''],
    ['leading slash', '/smoke/a.txt'],
    ['trailing slash', 'smoke/'],
    ['double slash', 'smoke//a.txt'],
    ['dot segment', 'smoke/./a.txt'],
    ['dot-dot segment', 'agencies/../other/a.txt'],
    ['hidden-file segment', 'smoke/.env'],
    ['space', 'smoke/a b.txt'],
    ['percent', 'smoke/a%2Fb.txt'],
    ['backslash', 'smoke\\a.txt'],
    ['query', 'smoke/a.txt?x-id=PutObject'],
    ['non-ASCII', 'smoke/foto-añejo.jpg'],
    ['too long', `smoke/${'a'.repeat(512)}`],
  ])('rejects a key with %s', (_case, key) => {
    expect(() => assertObjectKey(key)).toThrow(StorageError);
  });

  it('never echoes the key in its error', () => {
    expect(() => assertObjectKey('agencies/../secret')).toThrow(/^Invalid object key\.$/);
  });
});
