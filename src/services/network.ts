import * as Network from 'expo-network';

export async function isOnline(): Promise<boolean> {
  try {
    const state = await Network.getNetworkStateAsync();
    return Boolean(state.isConnected) && state.isInternetReachable !== false;
  } catch {
    return true; // fail open; individual requests will surface errors
  }
}

export type NetworkKind = 'wifi' | 'cellular' | 'ethernet' | 'none' | 'unknown';

export async function networkKind(): Promise<NetworkKind> {
  try {
    const type = String((await Network.getNetworkStateAsync()).type).toUpperCase();
    if (type.includes('WIFI')) return 'wifi';
    if (type.includes('CELLULAR')) return 'cellular';
    if (type.includes('ETHERNET')) return 'ethernet';
    if (type.includes('NONE')) return 'none';
    return 'unknown';
  } catch {
    return 'unknown';
  }
}
