import { STORAGE_KEYS } from '../constants/storage';

// 数据存储工具函数
export { STORAGE_KEYS };

export function readStore(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function writeStore(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}
