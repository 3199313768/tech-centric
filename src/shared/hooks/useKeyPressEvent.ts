'use client'

import { useEffect, useRef } from 'react'

type KeyFilter = string | ((event: KeyboardEvent) => boolean)
type KeyEventHandler = (event: KeyboardEvent) => void

function matchesKey(filter: KeyFilter, event: KeyboardEvent) {
  return typeof filter === 'function' ? filter(event) : event.key === filter
}

/**
 * 全局按键监听（替代 react-use 的 useKeyPressEvent）。
 *
 * - `key` 可以是键名（如 `'Escape'`）或自定义判定函数（如 `Cmd/Ctrl + K`）。
 * - 通过 ref 保存最新回调与判定函数，窗口监听只注册一次，卸载时自动解绑。
 * - 与 react-use 的语义保持一致：keydown / keyup 都只在匹配时触发。
 */
export function useKeyPressEvent(
  key: KeyFilter,
  keydown?: KeyEventHandler,
  keyup?: KeyEventHandler,
) {
  const keyRef = useRef(key)
  const keydownRef = useRef(keydown)
  const keyupRef = useRef(keyup)

  useEffect(() => {
    keyRef.current = key
    keydownRef.current = keydown
    keyupRef.current = keyup
  })

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (matchesKey(keyRef.current, event)) keydownRef.current?.(event)
    }
    const handleKeyUp = (event: KeyboardEvent) => {
      if (matchesKey(keyRef.current, event)) keyupRef.current?.(event)
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
    }
  }, [])
}
