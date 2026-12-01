"use client"

import * as React from "react"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"
import {
  getNextTheme,
  shouldAnimateThemeChange,
  THEME_TRANSITION_DURATION_MS,
} from "./themeToggleLogic"

export function ThemeToggle() {
  const { setTheme, resolvedTheme } = useTheme()
  const shouldReduceMotion = useReducedMotion() === true
  const transitionTimerRef = React.useRef<number | null>(null)
  const activeTheme = resolvedTheme === "dark" ? "dark" : "light"

  React.useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) window.clearTimeout(transitionTimerRef.current)
      document.documentElement.classList.remove("sg-theme-transitioning")
    }
  }, [])

  function handleToggle() {
    if (shouldAnimateThemeChange(shouldReduceMotion)) {
      const root = document.documentElement
      root.classList.add("sg-theme-transitioning")
      if (transitionTimerRef.current !== null) window.clearTimeout(transitionTimerRef.current)
      transitionTimerRef.current = window.setTimeout(() => {
        root.classList.remove("sg-theme-transitioning")
        transitionTimerRef.current = null
      }, THEME_TRANSITION_DURATION_MS)
    }
    setTheme(getNextTheme(activeTheme))
  }

  return (
    <>
      <motion.button
      type="button"
      onClick={handleToggle}
      className="sg-theme-toggle"
      whileTap={shouldReduceMotion ? undefined : { scale: 0.92 }}
      aria-label="Toggle theme"
      >
        <AnimatePresence initial={false} mode="wait">
          <motion.span
            key={activeTheme}
            className="absolute inset-0 flex items-center justify-center"
            initial={shouldReduceMotion ? false : { opacity: 0, rotate: -90, scale: 0.55 }}
            animate={{ opacity: 1, rotate: 0, scale: 1 }}
            exit={shouldReduceMotion ? undefined : { opacity: 0, rotate: 90, scale: 0.55 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
          >
            {activeTheme === "dark" ? (
              <Moon className="sg-theme-toggle__icon" aria-hidden />
            ) : (
              <Sun className="sg-theme-toggle__icon" aria-hidden />
            )}
          </motion.span>
        </AnimatePresence>
        <span className="sr-only">Toggle theme</span>
      </motion.button>
    </>
  )
}
