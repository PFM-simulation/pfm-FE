import '@testing-library/jest-dom'
import React from 'react'
import { beforeEach, vi } from 'vitest'

type MockMotionElementProps = Record<string, unknown> & {
  children?: React.ReactNode
}

type MockNextImageProps = React.ImgHTMLAttributes<HTMLImageElement>

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_PFM_API_URL', 'https://pfm.example.com')
})

if (!Element.prototype.hasPointerCapture) {
  Element.prototype.hasPointerCapture = () => false
}

if (!Element.prototype.setPointerCapture) {
  Element.prototype.setPointerCapture = () => {}
}

if (!Element.prototype.releasePointerCapture) {
  Element.prototype.releasePointerCapture = () => {}
}

if (!globalThis.ResizeObserver) {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {}
}

const mockMotionElement =
  (tag: keyof React.JSX.IntrinsicElements) =>
  function MockMotionElement({ children, ...props }: MockMotionElementProps) {
    return React.createElement(tag, props, children)
  }

vi.mock('framer-motion', async () => {
  const actual = await vi.importActual('framer-motion')
  return {
    ...actual,
    motion: {
      div: mockMotionElement('div'),
      span: mockMotionElement('span'),
      p: mockMotionElement('p'),
      button: mockMotionElement('button'),
      a: mockMotionElement('a'),
      img: mockMotionElement('img'),
      ul: mockMotionElement('ul'),
      li: mockMotionElement('li'),
      nav: mockMotionElement('nav'),
      section: mockMotionElement('section'),
      article: mockMotionElement('article'),
      header: mockMotionElement('header'),
      footer: mockMotionElement('footer'),
      main: mockMotionElement('main'),
    },
    AnimatePresence: ({ children }: { children?: React.ReactNode }) => children,
  }
})

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))

vi.mock('next/image', () => ({
  default: function MockNextImage({ alt = '', ...props }: MockNextImageProps) {
    return React.createElement('img', { ...props, alt })
  },
}))
