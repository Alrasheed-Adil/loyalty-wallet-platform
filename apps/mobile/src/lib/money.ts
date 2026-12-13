const CURRENCY = 'SAR';

function assertHalalas(halalas: number): void {
  if (!Number.isSafeInteger(halalas)) throw new RangeError(`Money must be a whole number of halalas, got ${halalas}`);
}

/**
 * 123456 → "SAR 1,234.56". Integer maths only (no `/ 100` floats), so amounts never pick up rounding errors,
 * and no dependence on the device's Intl data, which differs between Hermes builds and Android versions.
 */
export function formatMoney(halalas: number): string {
  assertHalalas(halalas);
  const sign = halalas < 0 ? '-' : '';
  const abs = Math.abs(halalas);
  const riyals = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fraction = (abs % 100).toString().padStart(2, '0');
  return `${sign}${CURRENCY} ${riyals}.${fraction}`;
}

/** For wallet activity: always shows the direction, "+SAR 5.00" or "−SAR 5.00" (a true minus sign). */
export function formatSignedMoney(halalas: number): string {
  assertHalalas(halalas);
  if (halalas === 0) return formatMoney(0);
  return `${halalas > 0 ? '+' : '−'}${formatMoney(Math.abs(halalas))}`;
}

/** How much checkout will take from the wallet and from the card. Mirrors the API's "wallet first" rule. */
export function splitPayment(totalHalalas: number, walletBalanceHalalas: number, useWallet: boolean) {
  assertHalalas(totalHalalas);
  assertHalalas(walletBalanceHalalas);
  const fromWallet = useWallet ? Math.max(0, Math.min(walletBalanceHalalas, totalHalalas)) : 0;
  return { fromWallet, byCard: totalHalalas - fromWallet };
}
