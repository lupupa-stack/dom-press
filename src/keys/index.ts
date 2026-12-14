import { EMPTY, distinctUntilChanged, filter, fromEvent, isObservable, map, merge, of, scan, share, switchMap, timer } from 'rxjs'
import type { Node, Value } from '@/src/index'
import { codes } from '@/src/keys/values'
import type { Code, Key } from '@/src/keys/values'

const modifiers = [
  'Alt', 'AltGraph', 'CapsLock', 'Control', 'Fn', 'FnLock', 'Hyper', 'Meta',
  'NumLock', 'ScrollLock', 'Shift', 'Super', 'Symbol', 'SymbolLock',
]
const codeSet = new Set<string>(codes)

const isModifierCode = (code: string) =>
  /^(Shift|Control|Alt|Meta)(Left|Right)$/.test(code) || modifiers.includes(code)

const validate = (pattern: unknown, simple = false): Binding => {
  if (!pattern || typeof pattern !== 'object' || Array.isArray(pattern)) {
    throw new Error('keys: expected a pattern object')
  }

  const p = pattern as Record<string, unknown>
  const kinds = ['key', 'code', 'held', 'sequence'].filter((name) => name in p)
  if (kinds.length !== 1) throw new Error('keys: specify exactly one of key, code, held, sequence')
  const kind = kinds[0]
  const allowed = kind === 'sequence' ? ['sequence', 'timeout'] : [kind, 'ctrl', 'alt', 'shift', 'meta', 'mod']
  for (const name of Object.keys(p)) {
    if (!allowed.includes(name)) throw new Error(`keys: conflicting or unknown field ${name}`)
  }

  if ('mod' in p && ('ctrl' in p || 'meta' in p)) throw new Error('keys: mod conflicts with ctrl/meta')
  for (const name of ['ctrl', 'alt', 'shift', 'meta', 'mod']) {
    if (name in p && typeof p[name] !== 'boolean') throw new Error(`keys: ${name} must be boolean`)
  }

  if (simple && (kind === 'held' || kind === 'sequence')) throw new Error('keys: sequence steps must use key or code')
  if (kind === 'key' && typeof p.key !== 'string') throw new Error('keys: key must be a string')
  if (kind === 'code' && !codeSet.has(p.code as string)) throw new Error(`keys: unknown code ${String(p.code)}`)
  if (kind === 'held') {
    if (!Array.isArray(p.held) || !p.held.length) throw new Error('keys: held must be nonempty')
    if (new Set(p.held).size !== p.held.length) throw new Error('keys: duplicate held codes')
    for (const code of p.held) {
      if (!codeSet.has(code)) throw new Error(`keys: unknown code ${String(code)}`)
      if (isModifierCode(code)) {
        throw new Error('keys: held accepts ordinary keys; use modifier fields')
      }
    }

    return { ...p, held: [...p.held] } as HeldPattern
  }

  if (kind === 'sequence') {
    if (!Array.isArray(p.sequence) || !p.sequence.length) throw new Error('keys: sequence must be nonempty')
    const timeout = p.timeout === undefined ? 1000 : p.timeout
    if (typeof timeout !== 'number' || !Number.isFinite(timeout) || timeout < 0) {
      throw new Error('keys: timeout must be finite and nonnegative')
    }

    return { sequence: p.sequence.map((step) => validate(step, true)), timeout } as SequencePattern
  }

  return { ...p } as SimplePattern
}

const matchesModifiers = (p: Modifiers, e: KeyboardEvent, mac: boolean) =>
  (p.ctrl === undefined || p.ctrl === e.ctrlKey)
  && (p.alt === undefined || p.alt === e.altKey)
  && (p.shift === undefined || p.shift === e.shiftKey)
  && (p.meta === undefined || p.meta === e.metaKey)
  && (p.mod === undefined || p.mod === (mac ? e.metaKey : e.ctrlKey))

const matches = (p: SimplePattern, e: KeyboardEvent, mac: boolean) =>
  (p.key !== undefined ? p.key === e.key : p.code === e.code) && matchesModifiers(p, e, mac)

const fresh = (count: number): State => ({
  down: new Set(),
  progress: Array.from({ length: count }, () => []),
  held: [],
  accepted: false,
  hits: [],
})

/** Local keyboard bindings. Patterns and options are snapshotted at creation. */
export function keys(pattern: KeysPattern, callback: (event: KeyboardEvent) => void, options?: KeysOptions): Node

export function keys(bindings: readonly KeyBinding[], options?: KeysOptions): Node

export function keys(
  pattern: KeysPattern | readonly KeyBinding[],
  callbackOrOptions: ((event: KeyboardEvent) => void) | KeysOptions = {},
  legacyOptions: KeysOptions = {},
): Node {
  const shared = typeof callbackOrOptions === 'function' ? callbackOrOptions : undefined
  const options = shared ? legacyOptions : callbackOrOptions as KeysOptions
  const bindings = (Array.isArray(pattern) ? pattern : [pattern]).map((p) => {
    if (shared) return { pattern: validate(p), callback: shared }
    const { callback, ...binding } = p as KeyBinding
    if (typeof callback !== 'function') throw new Error('keys: callback must be a function')

    return { pattern: validate(binding), callback }
  })
  if (!bindings.length) throw new Error('keys: alternatives must be nonempty')
  const patterns = bindings.map((binding) => binding.pattern)
  const {
    enabled = true, preventDefault = true, stopPropagation = false, repeat = false, allowInEditable = false,
  } = options

  return (parent, _before, scope, report) => {
    if (scope.closed) return
    const document = parent.ownerDocument
    const window = document.defaultView
    const mac = /Mac|iPhone|iPad|iPod/.test(window?.navigator.platform ?? '')
    const reset$ = merge(
      fromEvent<FocusEvent>(parent, 'focusout').pipe(
        filter((e) => !e.relatedTarget || !parent.contains(e.relatedTarget as globalThis.Node)),
      ),
      fromEvent(document, 'visibilitychange').pipe(filter(() => document.hidden)),
      window ? fromEvent(window, 'blur') : EMPTY,
    ).pipe(map(() => null))
    const keyboard$ = merge(fromEvent<KeyboardEvent>(parent, 'keydown'), fromEvent<KeyboardEvent>(parent, 'keyup'))
    const enabled$ = isObservable(enabled) ? enabled : of(enabled)
    scope.add(enabled$.pipe(
      distinctUntilChanged(),
      switchMap((active) => {
        if (!active) return EMPTY
        const events$ = merge(
          keyboard$,
          reset$,
          fromEvent(parent, 'compositionstart').pipe(map(() => 'composition' as const)),
          fromEvent(parent, 'compositionend').pipe(map(() => null)),
        ).pipe(share())
        const timeout = Math.max(0, ...patterns.map((p) => p.sequence !== undefined ? p.timeout ?? 1000 : 0))
        // Idle expiry clears sequence progress only; held keys survive timeouts.
        // Each prefix also checks its own deadline on the next event.
        const expiry$ = patterns.some((p) => p.sequence !== undefined)
          ? events$.pipe(switchMap(() => timer(Math.min(timeout + 1, 2 ** 31 - 1))), map(() => 'expire' as const))
          : EMPTY

        return merge(events$, expiry$).pipe(scan((state: State, event): State => {
          if (!event) return fresh(patterns.length)
          if (event === 'composition') return { ...fresh(patterns.length), composing: true }
          if (event === 'expire') {
            const now = Date.now()

            return {
              ...state,
              progress: state.progress.map((prefixes, index) => prefixes.filter(
                (prefix) => now - prefix.time <= (patterns[index].timeout ?? 1000),
              )),
              accepted: false,
              hits: [],
            }
          }

          if (state.composing) return state
          const e = event
          const editable = e.composedPath().some((node) => {
            const element = node as HTMLElement

            return element.nodeType === 1
              && (['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName) || element.isContentEditable)
          })
          if (e.isComposing || e.keyCode === 229 || (!allowInEditable && editable)) return fresh(patterns.length)
          if (e.defaultPrevented) return fresh(patterns.length)
          const down = new Set(state.down)
          const id = e.code || e.key
          const repeated = e.repeat || down.has(id)
          const ordinary = !modifiers.includes(e.key) && !isModifierCode(e.code)
          if (e.type === 'keyup') down.delete(id)
          else down.add(id)
          const ordinaryDown = [...down].filter((code) => !isModifierCode(code))
          const hits: number[] = []
          let accepted = false
          const held: boolean[] = []
          const now = Date.now()
          const progress = patterns.map((p, index): Prefix[] => {
            if (p.held !== undefined) {
              const complete = p.held.length === ordinaryDown.length
                && p.held.every((code) => down.has(code)) && matchesModifiers(p, e, mac)
              held[index] = complete
              if (e.type === 'keydown' && !repeated && complete && !state.held[index]) {
                hits.push(index)
                accepted = true
              }

              return []
            }

            if (p.sequence !== undefined) {
              const prior = state.progress[index].filter((prefix) => now - prefix.time <= (p.timeout ?? 1000))
              if (e.type !== 'keydown' || repeated) return prior
              const candidates = [...prior, { length: 0, time: now }]
              const next = candidates
                .filter((prefix) => matches(p.sequence[prefix.length], e, mac))
                .map((prefix) => ({ length: prefix.length + 1, time: now }))
              if (next.length) accepted = true
              if (next.some((prefix) => prefix.length === p.sequence.length)) hits.push(index)
              if (!next.length && !ordinary) return prior

              return next.filter((prefix) => prefix.length < p.sequence.length)
            }

            if (e.type === 'keydown' && (!repeated || repeat) && matches(p, e, mac)) {
              hits.push(index)
              accepted = true
            }

            return []
          })

          return { down, held, progress, hits, accepted, event: e }
        }, fresh(patterns.length)))
      }),
    ).subscribe({
      next: (state) => {
        if (!state.accepted || !state.event) return
        if (preventDefault) state.event.preventDefault()
        if (stopPropagation) state.event.stopPropagation()
        const handlers = shared
          ? (state.hits.length ? [shared] : [])
          : state.hits.map((index) => bindings[index].callback)
        for (const handler of handlers) {
          if (scope.closed) break
          try {
            handler(state.event)
          } catch (error) {
            report(error)
          }
        }
      },
      error: report,
    }))
  }
}

type Modifiers = {
  readonly alt?: boolean
  readonly shift?: boolean
} & ({
  readonly mod?: boolean
  readonly ctrl?: never
  readonly meta?: never
} | {
  readonly mod?: never
  readonly ctrl?: boolean
  readonly meta?: boolean
})

export type SimplePattern = Modifiers & ({
  readonly key: Key
  readonly code?: never
} | {
  readonly code: Code
  readonly key?: never
}) & {
  readonly held?: never
  readonly sequence?: never
  readonly timeout?: never
}

export type HeldPattern = Modifiers & {
  readonly held: readonly Code[]
  readonly key?: never
  readonly code?: never
  readonly sequence?: never
  readonly timeout?: never
}

export type SequencePattern = {
  readonly sequence: readonly SimplePattern[]
  readonly timeout?: number
  readonly key?: never
  readonly code?: never
  readonly held?: never
  readonly ctrl?: never
  readonly meta?: never
  readonly mod?: never
  readonly alt?: never
  readonly shift?: never
}

type Binding = SimplePattern | HeldPattern | SequencePattern

export type KeyBinding = Binding & {
  readonly callback: (event: KeyboardEvent) => void
}

export type KeysPattern = Binding | readonly Binding[]

export interface KeysOptions {
  readonly enabled?: Value<boolean>
  readonly preventDefault?: boolean
  readonly stopPropagation?: boolean
  readonly repeat?: boolean
  readonly allowInEditable?: boolean
}

type Prefix = {
  length: number
  time: number
}

type State = {
  down: Set<string>
  progress: Prefix[][]
  held: boolean[]
  accepted: boolean
  hits: number[]
  composing?: boolean
  event?: KeyboardEvent
}

export type { Key, Code } from '@/src/keys/values'
