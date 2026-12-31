export function initTocSpy(container: ParentNode = document): void {
  if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return
  const sections = Array.from(container.querySelectorAll<HTMLElement>('.hk-section[id]'))
  const tocLinks = Array.from(container.querySelectorAll<HTMLAnchorElement>('.hk-toc-link'))
  if (sections.length === 0 || tocLinks.length === 0) return

  const setActive = (id: string) => {
    for (const link of tocLinks) {
      link.classList.toggle('is-active', link.dataset.tocId === id)
    }
  }

  setActive(sections[0]!.id)
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          setActive((entry.target as HTMLElement).id)
          break
        }
      }
    },
    { rootMargin: '-88px 0px -65% 0px' },
  )
  for (const section of sections) observer.observe(section)
}
