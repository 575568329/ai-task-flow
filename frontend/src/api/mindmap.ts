// frontend/src/api/mindmap.ts
// 思维导图模块 HTTP 客户端。复用 http 封装（自动 /api 前缀 + 错误 toast）。
import { http } from './http';
import type {
  MindmapCreateDTO,
  MindmapDocDTO,
  MindmapListResponse,
  MindmapUpdateDTO,
} from '@ai-task-flow/shared';

export const mindmapApi = {
  /** 列表（仅 meta，nodeCount 冗余存储不解析 nodes） */
  list: () => http.get<MindmapListResponse>('/mindmaps'),
  /** 新建（含默认根节点）。silent：不弹错误提示，由调用方说明 */
  create: (dto: MindmapCreateDTO, silent?: boolean) =>
    http.post<MindmapDocDTO>('/mindmaps', dto, silent),
  /** 获取完整文档（含 nodes/edges/viewport） */
  get: (id: string) => http.get<MindmapDocDTO>(`/mindmaps/${id}`),
  /** 部分更新（乐观锁：传 expectedVersion；冲突 409 由 http 拦截器 toast） */
  update: (id: string, dto: MindmapUpdateDTO, silent?: boolean) =>
    http.patch<MindmapDocDTO>(`/mindmaps/${id}`, dto, silent),
  /** 硬删（撤销靠调用方在删除前留的快照） */
  remove: (id: string, silent?: boolean) => http.delete<void>(`/mindmaps/${id}`, silent),
  /** 复制（新 id + 标题加" 副本"） */
  duplicate: (id: string) => http.post<MindmapDocDTO>(`/mindmaps/${id}/duplicate`),
};
