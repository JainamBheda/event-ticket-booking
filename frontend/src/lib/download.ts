/** Browsers may still be reading the file after the click, so its object URL is released a little later. */
const REVOKE_DELAY_MS = 40_000;

/** Makes the browser save `blob` as a file called `filename` (the usual "Downloads" behaviour). */
export function saveFile(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}
