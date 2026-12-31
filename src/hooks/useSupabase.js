// 已改为 Context 单例：所有组件/hook 共享同一个 supabase 客户端和 authUser（全局只 getSession 一次）。
// 保持原 import 路径不变，避免改动所有调用方。
export { useSupabase } from '../context/SupabaseContext';
