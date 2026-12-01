import { SpiritGardenHome } from '@/features/portfolio/components/landing/SpiritGardenHome'
import { getHeroSeason } from '@/features/portfolio/site/homeStats'

export const metadata = {
  title: 'SpiritGarden · 数字庭院',
  description: '个人技术主页，代码与美学交织的数字庭院。',
}

export default async function HomePage() {
  return <SpiritGardenHome heroSeason={getHeroSeason()} />
}
