import { Window } from "happy-dom"

const browser = new Window({ url: "http://localhost/" })
const browserGlobals = browser as unknown as Record<string, unknown>

const globalKeys = [
  "document",
  "navigator",
  "location",
  "localStorage",
  "sessionStorage",
  "HTMLElement",
  "Element",
  "Node",
  "DocumentFragment",
  "SVGElement",
  "Event",
  "CustomEvent",
  "MouseEvent",
  "KeyboardEvent",
  "FocusEvent",
  "MutationObserver",
  "getComputedStyle",
  "requestAnimationFrame",
  "cancelAnimationFrame",
] as const

for (const key of globalKeys) {
  Object.defineProperty(globalThis, key, {
    configurable: true,
    writable: true,
    value: browserGlobals[key],
  })
}

Object.defineProperty(globalThis, "window", {
  configurable: true,
  writable: true,
  value: browser,
})

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true
