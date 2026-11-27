import { File, Paths, EncodingType } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';
import type { Order } from '@/types';
import { buildOrdersCsv } from './exportShared';

export { buildOrdersCsv, orderSummaryText } from './exportShared';

export async function shareOrdersCsv(orders: Order[], name = 'nextorder-orders.csv'): Promise<boolean> {
  try {
    const file = new File(Paths.cache, name);
    if (file.exists) file.delete();
    await file.write(buildOrdersCsv(orders), { encoding: EncodingType.UTF8 });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, {
        mimeType: 'text/csv',
        dialogTitle: 'Export orders',
        UTI: 'public.comma-separated-values-text',
      });
    }
    return true;
  } catch {
    return false;
  }
}

export async function copyText(text: string): Promise<void> {
  await Clipboard.setStringAsync(text);
}
