/**
 * 画布/运行记录共用的防抖保存协调器。
 *
 * 之前 persistence.ts 与 runPersistence.ts 是两份逐行重复的实现，只有泛型类型不同；
 * 这里收敛成唯一实现，两个业务模块只保留带类型的薄包装，避免修一处漏一处。
 */
export interface SaveState {
  pending: boolean
  error: Error | null
}

export interface SaveCoordinator<T> {
  schedule: (value: T) => void
  retry: () => void
  flush: () => Promise<void>
  dispose: () => void
  getState: () => SaveState
}

export function createSaveCoordinator<T>(
  save: (value: T) => Promise<{ error: Error | null }>,
  delayMs = 450,
  onStateChange?: (state: SaveState) => void,
): SaveCoordinator<T> {
  let timer: ReturnType<typeof setTimeout> | null = null
  // 用包装对象而不是 T | null，避免把合法的 null 值误判成“没有待保存内容”。
  let latest: { value: T } | null = null
  let requestSequence = 0
  let disposed = false
  let state: SaveState = { pending: false, error: null }

  const setState = (next: SaveState) => {
    state = next
    onStateChange?.(next)
  }

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  const send = async (value: T, sequence: number) => {
    let result: { error: Error | null }
    try {
      result = await save(value)
    } catch (error) {
      // 保存函数理论上返回 { error }，但网络层仍可能直接抛错；统一转成错误态，避免未处理的 rejection。
      result = { error: error instanceof Error ? error : new Error('保存失败。') }
    }
    // 旧请求的响应不能覆盖新请求的状态（哪怕新请求已经发出、结果还没回来）。
    if (disposed || sequence !== requestSequence) return
    setState({ pending: false, error: result.error })
  }

  /**
   * React StrictMode 在开发环境会执行一次“挂载 → 清理 → 再挂载”，清理时本轮已 dispose。
   * 只要组件再次发起保存，就说明它仍在工作，重新激活状态回写；真实卸载后不会再有 schedule。
   */
  const revive = () => {
    disposed = false
  }

  const flush = async () => {
    clearTimer()
    if (!latest || disposed) return
    const sequence = requestSequence
    await send(latest.value, sequence)
  }

  return {
    schedule(value) {
      revive()
      latest = { value }
      requestSequence += 1
      setState({ pending: true, error: null })
      clearTimer()
      timer = setTimeout(() => { timer = null; void send(value, requestSequence) }, delayMs)
    },
    retry() {
      if (!latest) return
      revive()
      requestSequence += 1
      setState({ pending: true, error: null })
      void send(latest.value, requestSequence)
    },
    flush,
    dispose() {
      disposed = true
      clearTimer()
    },
    getState() {
      return state
    },
  }
}
