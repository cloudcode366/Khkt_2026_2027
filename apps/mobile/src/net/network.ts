import NetInfo from '@react-native-community/netinfo';
import { useSyncExternalStore } from 'react';

/**
 * Trạng thái mạng của app = mạng thật (NetInfo) VÀ không bật "giả lập mất mạng".
 * Nút giả lập giúp demo offline mà không cần tắt Wi-Fi (Expo Go cần Wi-Fi để tải bundle).
 */
let deviceConnected = true;
let forcedOffline = false;
const listeners = new Set<() => void>();
let started = false;

function emit() {
  listeners.forEach((l) => l());
}

export function startNetworkMonitor(): void {
  if (started) return;
  started = true;
  NetInfo.addEventListener((state) => {
    // isInternetReachable có thể là null lúc mới khởi động → coi như có mạng
    const next = state.isConnected !== false && state.isInternetReachable !== false;
    if (next !== deviceConnected) {
      deviceConnected = next;
      emit();
    }
  });
}

export function isOnline(): boolean {
  return deviceConnected && !forcedOffline;
}

export function isForcedOffline(): boolean {
  return forcedOffline;
}

export function setForcedOffline(value: boolean): void {
  forcedOffline = value;
  emit();
}

export function subscribeNetwork(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribeNetwork, isOnline, isOnline);
}

export function useForcedOffline(): boolean {
  return useSyncExternalStore(subscribeNetwork, isForcedOffline, isForcedOffline);
}
