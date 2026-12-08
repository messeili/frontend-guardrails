import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

interface IndexEntry {
  id: string
  type: 'story' | 'docs'
  tags?: string[]
}

// Built by `pnpm build-storybook`. Opt a story out with tags: ['!visual'].
const index = JSON.parse(
  readFileSync('storybook-static/index.json', 'utf8')
) as { entries: Record<string, IndexEntry> }

const stories = Object.values(index.entries).filter(
  (e) => e.type === 'story' && e.tags?.includes('!visual') !== true
)

for (const story of stories) {
  for (const theme of ['light', 'dark']) {
    test(`${story.id} (${theme})`, async ({ page }) => {
      await page.goto(
        `/iframe.html?id=${story.id}&viewMode=story&globals=theme:${theme}`
      )
      await page.waitForLoadState('networkidle')
      await expect(page.locator('#storybook-root')).toHaveScreenshot(
        `${story.id}-${theme}.png`
      )
    })
  }
}
