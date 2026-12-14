import { keys } from '@/src/keys/index'
import type { Code, Key, KeysPattern } from '@/src/keys/index'

// Compiled by typecheck; never imported by a runtime entry point.
const key: Key = 'ф'
const code: Code = 'NumpadEnter'
const pattern = [
  { key }, { code }, { held: ['KeyQ', 'KeyW'] }, { sequence: [{ key: ' ' }] },
] as const satisfies KeysPattern
keys(pattern, (event: KeyboardEvent) => event.preventDefault())
keys({ key: 'Enter', shift: false }, () => {}, { enabled: true })
// @ts-expect-error Code is a closed union.
keys({ code: 'KeyAA' }, () => {})
// @ts-expect-error held uses Code too.
keys({ held: ['KeyAA'] }, () => {})
// @ts-expect-error key and code are exclusive.
keys({ key: 'a', code: 'KeyA' }, () => {})
// @ts-expect-error mod conflicts with explicit ctrl, including false.
keys({ key: 'a', mod: true, ctrl: false }, () => {})
// @ts-expect-error mod conflicts with meta.
keys({ code: 'KeyS', mod: false, meta: true }, () => {})
// @ts-expect-error Sequence steps are simple patterns.
keys({ sequence: [{ held: ['KeyA'] }] }, () => {})
// @ts-expect-error Sequence options do not allow modifiers.
keys({ sequence: [{ key: 'a' }], shift: true }, () => {})
// @ts-expect-error Only enabled is reactive.
keys({ key: 'a' }, () => {}, { repeat: { subscribe() {} } })

keys([
  { key: 'ArrowDown', callback: (event) => event.preventDefault() },
  {
    code: 'KeyS',
    mod: true,
    callback: (event) => {
      const typed: KeyboardEvent = event
      typed.preventDefault()
    },
  },
  { held: ['KeyQ', 'KeyW'], callback: () => {} },
  { sequence: [{ key: 'g' }, { key: 'g' }], callback: () => {} },
], { repeat: true })
// @ts-expect-error Individual callbacks are required.
keys([{ key: 'a' }])
// @ts-expect-error Individual patterns retain exclusive fields.
keys([{ key: 'a', code: 'KeyA', callback: () => {} }])
// @ts-expect-error Individual mod conflicts with ctrl.
keys([{ code: 'KeyS', mod: true, ctrl: false, callback: () => {} }])
// @ts-expect-error Nested sequences remain invalid.
keys([{ sequence: [{ held: ['KeyA'] }], callback: () => {} }])
