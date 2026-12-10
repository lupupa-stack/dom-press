import { isObservable } from 'rxjs'
import type { Observable } from 'rxjs'
import type { Node } from '@/src/index.js'

let sequence = 0

const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)

const primitive = (value: unknown): value is Primitive => ['string', 'number', 'boolean'].includes(typeof value)

export function defineVars<T extends object>(defaults: T) {
  const prefix = `--html-token-${sequence++}`
  const walk = (object: object, path: string[], refs: boolean): Record<string, unknown> =>
    Object.fromEntries(Object.entries(object).map(([key, value]) => {
      const parts = [...path, key]

      return [key,
        value !== null && typeof value === 'object'
          ? walk(value, parts, refs)
          : refs ? `var(${prefix}-${parts.join('-')})` : value]
    }))
  type Refs<U> = { [K in keyof U]: U[K] extends object ? Refs<U[K]> : string }
  type Values<U> = { [K in keyof U]: U[K] extends object ? Values<U[K]> : Primitive }

  return {
    refs: walk(defaults, [], true) as Refs<T>,
    values(values: Values<T> = defaults as Values<T>) {
      const result: Record<string, Primitive> = {}
      const visit = (object: object, path: string[]) => {
        for (const [key, value] of Object.entries(object)) {
          const parts = [...path, key]
          if (value !== null && typeof value === 'object') visit(value, parts)
          else if (primitive(value)) result[`${prefix}-${parts.join('-')}`] = value
        }
      }

      visit(values, [])

      return result
    },
  }
}

const registries = new WeakMap<Document, Map<string, {
  element: HTMLStyleElement
  name: string
  count: number
}>>()

export const css = (description: CssDescription): Node => (parent, _before, scope) => {
  const fields: Observable<Primitive>[] = []
  const variablePrefix = '--html-dynamic'
  const compile = (object: CssDescription, selector: string): string => {
    let declarations = ''
    let nested = ''
    for (const [key, value] of Object.entries(object)) {
      if (key === 'states' || key === 'pseudo') {
        for (const [state, child] of Object.entries(value)) {
          nested += compile(child as CssDescription, `${selector}${key === 'pseudo' ? '::' : ':'}${kebab(state)}`)
        }
      } else if (key === 'media') {
        for (const rule of value as NonNullable<CssDescription['media']>) {
          const conditions: string[] = []
          for (const [feature, setting] of Object.entries(rule.when)) {
            if (typeof setting === 'object') {
              for (const [bound, size] of Object.entries(setting)) {
                conditions.push(`(${bound}-${feature}: ${typeof size === 'number' ? `${size}px` : size})`)
              }
            } else conditions.push(`(${kebab(feature)}: ${setting})`)
          }

          nested += `@media ${conditions.join(' and ')}{${compile(rule.style, selector)}}`
        }
      } else if (isObservable(value)) {
        const index = fields.push(value) - 1
        declarations += `${kebab(key)}:var(${variablePrefix}-${index});`
      } else if (primitive(value)) declarations += `${kebab(key)}:${String(value)};`
    }

    return `${declarations ? `${selector}{${declarations}}` : ''}${nested}`
  }

  const template = compile(description, '.HTML_PLACEHOLDER')
  const document = parent.ownerDocument
  let registry = registries.get(document)
  if (!registry) registries.set(document, registry = new Map())
  let entry = registry.get(template)
  if (!entry) {
    const name = `html-css-${sequence++}`
    const element = document.createElement('style')
    element.textContent = template.replaceAll('HTML_PLACEHOLDER', name).replaceAll(variablePrefix, `--${name}-dynamic`)
    document.head.append(element)
    entry = { element, name, count: 0 }
    registry.set(template, entry)
  }

  entry.count++
  parent.classList.add(entry.name)
  const localPrefix = `--${entry.name}-dynamic`
  const previous = fields.map((_, index) => parent.style.getPropertyValue(`${localPrefix}-${index}`))
  fields.forEach((field, index) => {
    const name = `${localPrefix}-${index}`
    parent.style.setProperty(name, 'initial')
    scope.add(field.subscribe({
      next(value) {
        if (primitive(value)) parent.style.setProperty(name, String(value))
      },
      error() {},
    }))
  })
  const acquired = entry
  scope.add(() => {
    parent.classList.remove(acquired.name)
    previous.forEach((value, index) => {
      const name = `${localPrefix}-${index}`
      if (value) parent.style.setProperty(name, value)
      else parent.style.removeProperty(name)
    })
    if (--acquired.count === 0) {
      acquired.element.remove()
      registry.delete(template)
    }
  })
}

type Primitive = string | number | boolean

type Field = Primitive | Observable<Primitive>

export interface MediaCondition {
  width?: {
    min?: number | string
    max?: number | string
  }
  height?: {
    min?: number | string
    max?: number | string
  }
  orientation?: 'portrait'
    | 'landscape'
  prefersColorScheme?: 'light'
    | 'dark'
  prefersReducedMotion?: 'reduce'
    | 'no-preference'
}

type Properties = Partial<Record<Exclude<keyof CSSStyleDeclaration,
  number
  | 'length'
  | 'parentRule'
  | 'cssText'
  | 'getPropertyValue'
  | 'getPropertyPriority'
  | 'setProperty'
  | 'removeProperty'
  | 'item'>, Field>>

export type CssDescription = Properties & {
  states?: Record<string, CssDescription>
  pseudo?: Record<string, CssDescription>
  media?: {
    when: MediaCondition
    style: CssDescription
  }[]
}
