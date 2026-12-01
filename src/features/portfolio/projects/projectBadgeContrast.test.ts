import { describe, expect, it } from 'vitest'
import { readAllStyles } from '@/shared/styles/readAllStyles'

function readStyles() {
  return readAllStyles()
}

describe('project visibility badge contrast', () => {
  it('uses dark text for the public badge in dark theme', () => {
    const styles = readStyles()

    expect(styles).toContain('.dark .sg-project-card__badge--public {\n  color: var(--sg-cream);\n}')
  })
})
