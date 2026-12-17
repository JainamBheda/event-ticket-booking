import { afterEach, describe, expect, it, vi } from 'vitest';
import { saveFile } from './download';

describe('saveFile', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('clicks a temporary download link for the file, then releases it', () => {
    vi.useFakeTimers();
    const createObjectURL = vi.fn().mockReturnValue('blob:csv-1');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });
    const clicked: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this);
      expect(this.isConnected).toBe(true);
    });
    const blob = new Blob(['a,b'], { type: 'text/csv' });

    saveFile(blob, 'platform-wallet-2030-01-01.csv');

    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(clicked).toHaveLength(1);
    expect(clicked[0].href).toBe('blob:csv-1');
    expect(clicked[0].download).toBe('platform-wallet-2030-01-01.csv');
    expect(clicked[0].isConnected).toBe(false);
    expect(revokeObjectURL).not.toHaveBeenCalled();

    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:csv-1');
  });
});
