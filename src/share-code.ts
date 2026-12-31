import { createStructuredAppend } from '@kubohiroya/qrcode-structured-append';

/** Shows the address of this page as a QR code, without anything that was added to it on the way here. */
export function drawShareCode(): void {
  const [symbol] = createStructuredAppend(new URL('.', location.href).href, {
    level: 'M',
    maxVersion: 40,
  });
  const share = document.getElementById('share-code');
  if (symbol && share) share.innerHTML = symbol.toSvg();
}
