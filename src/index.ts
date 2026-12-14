import { BehaviorSubject, Observable, Subscription, isObservable, of, combineLatest, map, distinctUntilChanged } from 'rxjs'

const stream = <T>(value: Value<T>): Observable<T> => isObservable(value) ? value : of(value)

const listen = <T>(value: Value<T>,
  scope: Subscription,
  report: (error: unknown) =>
  void,
  next: (value: T) =>
  void) =>
  scope.add(stream(value)
    .subscribe({
      next: (value) => {
        try {
          next(value)
        } catch (error) {
          report(error)
        }
      },
      error: report,
    }))

const children = (
  items: Child[],
  parent: HTMLElement,
  before: ChildNode
    | null,
  scope: Subscription,
  report: (error: unknown) =>
  void,
) =>
  items.forEach((item) => {
    if (!scope.closed) (typeof item === 'function' ? item : text(item))(parent, before, scope, report)
  })

/** Owns one independently created value per mount, without adding a DOM wrapper. */
export const resource = <T>({ create, dispose }: ResourceOptions<T>) =>
  (build: (context: ResourceContext<T>) => Child): Node => (parent, before, scope, report) => {
    if (scope.closed) return
    const owner = new Subscription()
    const effects = new Subscription()
    const safely = (action: () => void) => {
      try {
        action()
      } catch (error) {
        report(error)
      }
    }

    owner.add(() => safely(() => effects.unsubscribe()))
    scope.add(owner)
    try {
      const value = create()
      try {
        if (!owner.closed) children([build({ value })], parent, before, effects, report)
      } finally {
        // Register after building: a reentrant close must finish child effects before disposal.
        // Subscription.add also runs immediately when creation/building already closed the owner.
        owner.add(() => safely(() => dispose(value)))
      }
    } catch (error) {
      safely(() => owner.unsubscribe())
      report(error)
    }
  }

/** Joins all parts into one text node; updates when any observable part changes. */
export const text = (...parts: Value<string>[]): Node => (parent, before, scope, report) => {
  const node = parent.ownerDocument.createTextNode('')

  parent.insertBefore(node, before)
  scope.add(() => node.remove())

  const value = parts.length
    ? combineLatest(parts.map(stream)).pipe(map((values) => values.join('')))
    : of('')

  listen(value, scope, report, (value) => {
    node.data = value
  })
}

export const fragment = (...items: Child[]): Node =>
  (
    parent,
    before,
    scope,
    report,
  ) =>
    children(
      items,
      parent,
      before,
      scope,
      report,
    )

export const tag = <K extends keyof HTMLElementTagNameMap>(name: K,
  ...items: Child[]): Node =>
  (
    parent,
    before,
    scope,
    report,
  ) => {
    const element = parent.ownerDocument.createElement(name)

    parent.insertBefore(element, before)
    scope.add(() => element.remove())
    children(items, element, null, scope, report)
  }

export const div = (...items: Child[]) => tag('div', ...items)

export const span = (...items: Child[]) => tag('span', ...items)

export const button = (...items: Child[]) => tag('button', ...items)

export const ul = (...items: Child[]) => tag('ul', ...items)

export const li = (...items: Child[]) => tag('li', ...items)

export const input = (...items: Child[]) => tag('input', ...items)

export const label = (...items: Child[]) => tag('label', ...items)

export const form = (...items: Child[]) => tag('form', ...items)

export const a = (...items: Child[]) => tag('a', ...items)

export const html = (...items: Child[]): Node =>
  (
    parent,
    _before,
    scope,
    report,
  ) =>
    children(
      items,
      parent.ownerDocument.documentElement,
      null,
      scope,
      report,
    )

export const head = (...items: Child[]): Node =>
  (
    parent,
    _before,
    scope,
    report,
  ) =>
    children(
      items,
      parent.ownerDocument.head,
      null,
      scope,
      report,
    )

export const body = (...items: Child[]): Node =>
  (
    parent,
    _before,
    scope,
    report,
  ) =>
    children(
      items,
      parent.ownerDocument.body,
      null,
      scope,
      report,
    )

export const title = (value: Value<string>): Node => (parent, _before, scope, report) => {
  const previous = parent.ownerDocument.title

  scope.add(() => {
    parent.ownerDocument.title = previous
  })

  listen(value, scope, report, (value) => {
    parent.ownerDocument.title = value
  })
}

export const attr = (
  name: string,
  value: Value<string
  | null>,
): Node =>
  (
    parent,
    _before,
    scope,
    report,
  ) =>
    listen(
      value,
      scope,
      report,
      (value) => {
        if (value === null) parent.removeAttribute(name)
        else parent.setAttribute(name, value)
      },
    )

export const prop = (
  name: string,
  value: Value<unknown>,
): Node =>
  (
    parent,
    _before,
    scope,
    report,
  ) =>
    listen(
      value,
      scope,
      report,
      (value) => {
        Reflect.set(parent, name, value)
      },
    )

export const classToggle = (
  name: string,
  value: Value<boolean>,
): Node =>
  (
    parent,
    _before,
    scope,
    report,
  ) =>
    listen(
      value,
      scope,
      report,
      (value) => {
        parent.classList.toggle(name, value)
      },
    )

export const className = (value: Value<string>): Node => (parent, _before, scope, report) => {
  let previous: string[] = []

  listen(value, scope, report, (value) => {
    parent.classList.remove(...previous)

    previous = value.split(/\s+/)
      .filter(Boolean)

    parent.classList.add(...previous)
  })
}

export const style = (values: Record<string,
  Value<StylePrimitive>>
  | Observable<Record<string,
    Value<StylePrimitive>>>): Node =>
  (
    parent,
    _before,
    scope,
  ) => {
    const previous = new Map<string, string>()
    let fields = new Subscription()
    scope.add(() => {
      fields.unsubscribe()
      for (const [name, value] of previous) {
        if (value) parent.style.setProperty(name, value)
        else parent.style.removeProperty(name)
      }
    })
    scope.add(stream(values).subscribe({
      next(object) {
        fields.unsubscribe()
        fields = new Subscription()
        for (const [name, value] of previous) {
          if (value) parent.style.setProperty(name, value)
          else parent.style.removeProperty(name)
        }

        for (const [key, field] of Object.entries(object)) {
          const name = key.startsWith('--') ? key : key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)
          if (!previous.has(name)) previous.set(name, parent.style.getPropertyValue(name))
          fields.add(stream(field).subscribe({
            next(value) {
              if (['string', 'number', 'boolean'].includes(typeof value)) parent.style.setProperty(name, String(value))
            },
            error() {},
          }))
        }
      },
      error() {},
    }))
  }

export const ref = <T extends HTMLElement = HTMLElement>(callback: (element: T | null) => void): Node => (
  parent,
  _before,
  scope,
) => {
  callback(parent as T)
  scope.add(() => callback(null))
}

export const on = <K extends keyof HTMLElementEventMap>(name: K,
  callback: (event: HTMLElementEventMap[K]) => void,
  options?: AddEventListenerOptions): Node => (
  parent,
  _before,
  scope,
  report,
) => {
  const listener = (event: Event) => {
    try {
      callback(event as HTMLElementEventMap[K])
    } catch (error) {
      report(error)
    }
  }

  parent.addEventListener(name, listener, options)
  scope.add(() => parent.removeEventListener(name, listener, options))
}

export const when = (
  condition: Value<boolean>,
  yes: () => Child,
  no?: () => Child,
): Node => (
  parent,
  before,
  scope,
  report,
) => {
  const marker = parent.ownerDocument.createComment('when')

  parent.insertBefore(marker, before)
  scope.add(() => marker.remove())

  let branch = new Subscription()

  scope.add(() => branch.unsubscribe())

  listen(stream(condition)
    .pipe(distinctUntilChanged()), scope, report, (value) => {
    branch.unsubscribe()
    branch = new Subscription()

    const factory = value ? yes : no

    if (factory) children([factory()], parent, marker, branch, report)
  })
}

export const match = <T extends string | number>(value: Value<T>,
  branches: Partial<Record<T,
    () => Child>>,
  fallback?: () => Child): Node => (
  parent,
  before,
  scope,
  report,
) => {
  const marker = parent.ownerDocument.createComment('match')

  parent.insertBefore(marker, before)

  let branch = new Subscription()

  scope.add(() => {
    branch.unsubscribe()
    marker.remove()
  })

  listen(stream(value)
    .pipe(distinctUntilChanged()), scope, report, (value) => {
    branch.unsubscribe()
    branch = new Subscription()

    const factory = branches[value] ?? fallback

    if (factory) children([factory()], parent, marker, branch, report)
  })
}

export function mount(target: Document | HTMLElement, node: Node, options: {
  onError?: (error: unknown) => void
} = {}) {
  const scope = new Subscription()
  const report = options.onError ?? ((error: unknown) => globalThis.reportError(error))

  try {
    node(target.nodeType === 9 ? (target as Document).documentElement : target as HTMLElement, null, scope, report)
  } catch (error) {
    scope.unsubscribe()
    report(error)
  }

  return { unmount: () => scope.unsubscribe() }
}

export function each<T>(values: Value<readonly T[]>, spec: {
  key: (value: T) => string | number
  render: (value: BehaviorSubject<T>) => Child
}): Node

export function each<T>(values: Value<readonly BehaviorSubject<T>[]>, spec: {
  render: (value: BehaviorSubject<T>) => Child
}): Node

export function each(values: Value<readonly unknown[]>, spec: {
  key?: (value: unknown) => string | number
  render: (value: BehaviorSubject<unknown>) => Child
}): Node {
  return (parent, before, scope, report) => {
    const marker = parent.ownerDocument.createComment('each')

    parent.insertBefore(marker, before)

    const entries = new Map<unknown, {
      start: Comment
      end: Comment
      scope: Subscription
      subject?: BehaviorSubject<unknown>
      value: unknown
    }>()

    scope.add(() => {
      for (const entry of entries.values()) {
        entry.scope.unsubscribe()
        entry.subject?.complete()
      }

      ;
      entries.clear()
      marker.remove()
    })

    listen(values, scope, report, (rows) => {
      if (!spec.key && rows.some((value) => !(value instanceof BehaviorSubject)))
        throw new Error('each requires BehaviorSubject items when key is omitted')

      const keys = rows.map((value) => spec.key ? spec.key(value) : value)

      if (new Set(keys).size !== keys.length) throw new Error('Duplicate each key')

      const active = new Set(keys)

      for (const [key, entry] of entries) if (!active.has(key)) {
        entry.scope.unsubscribe()
        entry.subject?.complete()
        entries.delete(key)
      }

      rows.forEach((value, index) => {
        const key = keys[index]
        let entry = entries.get(key)

        if (!entry) {
          const start = parent.ownerDocument.createComment('row')
          const end = parent.ownerDocument.createComment('/row')

          parent.insertBefore(start, marker)
          parent.insertBefore(end, marker)

          const rowScope = new Subscription()

          rowScope.add(() => {
            let node: ChildNode | null = start

            while (node) {
              const next: ChildNode | null = node.nextSibling

              node.remove()

              if (node === end) break
              node = next
            }
          })

          const subject = spec.key ? new BehaviorSubject(value) : undefined

          entry = { start, end, scope: rowScope, subject, value }
          entries.set(key, entry)
          children([spec.render(subject ?? value as BehaviorSubject<unknown>)], parent, end, rowScope, report)
        } else if (entry.subject && entry.value !== value) {
          entry.value = value
          entry.subject.next(value)
        }

        let node: ChildNode | null = entry.start

        while (node) {
          const next: ChildNode | null = node.nextSibling

          parent.insertBefore(node, marker)

          if (node === entry.end) break
          node = next
        }
      })
    })
  }
}

// Errors from the fallback belong to the enclosing boundary.
export const boundary = (
  build: () => Child,
  fallback: (error$: Observable<unknown>) => Child,
): Node => (
  parent,
  before,
  scope,
  report,
) => {
  const marker = parent.ownerDocument.createComment('boundary')

  parent.insertBefore(marker, before)

  const content = new Subscription()
  const replacement = new Subscription()

  scope.add(() => {
    content.unsubscribe()
    replacement.unsubscribe()
    marker.remove()
  })

  let failed = false
  let building = true
  let failure: unknown

  const showError = () => {
    if (scope.closed) return

    try {
      children([fallback(of(failure))], parent, marker, replacement, report)
    } catch (error) {
      replacement.unsubscribe()
      report(error)
    }
  }

  const fail = (error: unknown) => {
    if (failed || scope.closed) return
    failed = true
    failure = error

    try {
      content.unsubscribe()
    } catch (cleanupError) {
      report(cleanupError)
    }

    if (!building) showError()
  }

  try {
    children([build()], parent, marker, content, fail)
  } catch (error) {
    fail(error)
  }

  building = false

  if (failed) showError()
}

export const canvas = (source: CanvasSource, ...items: Child[]): Node => (parent, before, scope, report) => {
  const element = parent.ownerDocument.createElement('canvas')

  parent.insertBefore(element, before)
  scope.add(() => element.remove())
  children(items, element, null, scope, report)

  if (!scope.closed) scope.add(source.connect(element, report))
}

type StylePrimitive = string | number | boolean

export type Value<T> = T | Observable<T>

export type Node = (parent: HTMLElement,
  before: ChildNode | null,
  scope: Subscription,
  report: (error: unknown) => void) => void

export type Child = Node | string | Observable<string>

/** A rendering backend supplies lifecycle only; HTML has no graphics dependency. */
export interface CanvasSource {
  connect(canvas: HTMLCanvasElement, report: (error: unknown) => void): () => void
}

export interface ResourceOptions<T> {
  readonly create: () => T
  readonly dispose: (value: T) => void
}

export interface ResourceContext<T> {
  readonly value: T
}
