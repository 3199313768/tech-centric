/** 资源条目的领域类型：UI 与种子数据都从这里引用，避免 UI 反向依赖 data 目录。 */
export interface ResourceItem {
  id: string
  name: string
  url: string
  description?: string
  category: string
  tags?: string[]
  createdAt: number
  isPinned?: boolean
  clickCount?: number
}
