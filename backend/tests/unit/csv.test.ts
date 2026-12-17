import { describe, expect, it } from 'vitest';
import { toCsv } from '../../src/http/csv';

describe('toCsv', () => {
  it('writes a byte order mark, a header and one CRLF-terminated line per row', () => {
    expect(toCsv(['a', 'b'], [['x', 1], ['y', 2]])).toBe('\uFEFFa,b\r\nx,1\r\ny,2\r\n');
  });

  it('quotes cells with commas, quotes or line breaks, doubling the quotes', () => {
    expect(toCsv(['v'], [['a,b'], ['say "hi"'], ['two\nlines'], ['cr\rhere']])).toBe(
      '\uFEFFv\r\n"a,b"\r\n"say ""hi"""\r\n"two\nlines"\r\n"cr\rhere"\r\n',
    );
  });

  it('leaves empty cells for nulls and writes numbers as they are, negatives included', () => {
    expect(toCsv(['a', 'b', 'c'], [[null, -1499, 49.99]])).toBe('\uFEFFa,b,c\r\n,-1499,49.99\r\n');
  });

  it.each(['=1+1', '+1', '-1', '@SUM(A1)', '\tx', '\rx'])('stops text such as %j from running as a formula', (text) => {
    const line = toCsv(['v'], [[text]]).split('\r\n')[1];

    expect(line.replace(/^"|"$/g, '').startsWith(`'${text[0]}`)).toBe(true);
  });
});
