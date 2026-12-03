import type * as React from 'react'
import type { NexusApi } from '../../preload'

declare global {
  namespace JSX {
    type Element = React.JSX.Element
    type IntrinsicElements = React.JSX.IntrinsicElements
    type ElementType = React.JSX.ElementType
  }

  interface Window {
    nexus: NexusApi
  }
}

export {}