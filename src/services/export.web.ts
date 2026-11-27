import * as Clipboard from 'expo-clipboard';
import type { Order } from '@/types';
import { buildOrdersCsv } from './exportShared';

export { buildOrdersCsv, orderSummaryText } from './exportShared';

/** Browsers cannot share a local file URI, so download the CSV with an anchor click. */
export async function shareOrdersCsv(orders: Order[], name = 'nextorder-orders.csv'): Promise<boolean> {
  if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
  try {
    const csv = buildOrdersCsv(orders);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}

export async function copyText(text: string): Promise<void> {
  await Clipboard.setStringAsync(text);
}
