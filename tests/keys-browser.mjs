/* global document, window, KeyboardEvent, CompositionEvent, FocusEvent */
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ headless: true })
  const page = await browser.newPage()
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`)
  const result = await page.evaluate(async () => {
    const { keys } = await import('/src/keys/index.ts')
    const { mount, boundary, div } = await import('/src/index.ts')
    const { Subscription, Subject } = await import('/node_modules/rxjs/dist/esm/index.js')
    let assertions = 0
    const check = (condition, message) => {
      assertions++
      if (!condition) throw new Error(message)
    }
    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
    const scopes = []
    const setup = (pattern, options = {}, element = document.createElement('div'), node) => {
      if (!element.isConnected) document.body.append(element)
      element.tabIndex = 0
      let calls = 0
      let last
      const errors = []
      const scope = new Subscription()
      scopes.push(scope)
      ;(node ?? keys(pattern, (event) => {
        calls++
        last = event
      }, options))(element, null, scope, (error) => errors.push(error))
      const send = (key, code = key, extra = {}, type = 'keydown', target = element) => {
        const event = new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true, ...extra })
        target.dispatchEvent(event)
        return event
      }
      return {
        element,
        scope,
        errors,
        send,
        get calls() {
          return calls
        },
        get last() {
          return last
        },
        tap(key, code = key, extra = {}, target = element) {
          const event = send(key, code, extra, 'keydown', target)
          send(key, code, extra, 'keyup', target)
          return event
        },
      }
    }
    const calls = []
    const enabledBindings = new Subject()
    const bindings = setup(null, {}, undefined, keys([
      { key: 'a', callback: (event) => calls.push(event.key) },
      { code: 'KeyA', callback: () => calls.push('code') },
      { sequence: [{ key: 'a' }, { key: 'b' }], callback: () => calls.push('sequence') },
      { held: ['KeyQ', 'KeyW'], callback: () => calls.push('held') },
      { code: 'KeyS', mod: true, callback: () => calls.push('save') },
    ], { enabled: enabledBindings, repeat: true }))
    enabledBindings.next(true)
    bindings.tap('a', 'KeyA')
    bindings.tap('b', 'KeyB')
    check(calls.join() === 'a,code,sequence', 'individual callbacks in order with independent sequence')
    bindings.send('q', 'KeyQ')
    bindings.send('w', 'KeyW')
    check(calls.at(-1) === 'held', 'individual held callback')
    bindings.element.dispatchEvent(new FocusEvent('focusout'))
    bindings.send('a', 'KeyA')
    bindings.send('a', 'KeyA', { repeat: true })
    check(calls.slice(-4).join() === 'a,code,a,code', 'individual simple repeat')
    const bindingMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform)
    bindings.tap('s', 'KeyS', { metaKey: bindingMac, ctrlKey: !bindingMac })
    check(calls.at(-1) === 'save', 'individual platform modifier')
    enabledBindings.next(false)
    const beforeDisabled = calls.length
    bindings.tap('a', 'KeyA')
    check(calls.length === beforeDisabled, 'individual disabled')
    bindings.scope.unsubscribe()
    check(enabledBindings.observers.length === 0, 'individual enabled cleanup')
    const independentCalls = []
    const independent = setup(null, {}, undefined, keys([
      { sequence: [{ key: 'a' }, { key: 'b' }], callback: () => independentCalls.push('ab') },
      { sequence: [{ key: 'b' }], callback: () => independentCalls.push('b') },
      { held: ['KeyQ', 'KeyW'], callback: () => independentCalls.push('qw') },
      { held: ['KeyW', 'KeyQ'], callback: () => independentCalls.push('wq') },
    ]))
    independent.tap('a', 'KeyA')
    independent.tap('b', 'KeyB')
    independent.send('q', 'KeyQ')
    independent.send('w', 'KeyW')
    check(independentCalls.join() === 'ab,b,qw,wq', 'overlapping sequences and chords each fire once in order')
    independent.element.dispatchEvent(new FocusEvent('focusout'))
    independent.tap('a', 'KeyA')
    independent.element.dispatchEvent(new CompositionEvent('compositionstart'))
    independent.element.dispatchEvent(new CompositionEvent('compositionend'))
    independent.tap('b', 'KeyB')
    check(
      independentCalls.slice(-1).join() === 'b' && independentCalls.length === 5,
      'individual composition resets sequence progress',
    )
    independent.tap('a', 'KeyA')
    independent.element.dispatchEvent(new FocusEvent('focusout'))
    independent.tap('b', 'KeyB')
    check(independentCalls.length === 6, 'individual focusout resets sequence progress')
    let closing
    const closingCalls = []
    closing = setup(null, {}, undefined, keys([
      {
        key: 'x',
        callback: () => {
          closingCalls.push(1)
          closing.scope.unsubscribe()
        },
      },
      { key: 'x', callback: () => closingCalls.push(2) },
    ]))
    closing.tap('x', 'KeyX')
    check(closingCalls.join() === '1', 'scope closure stops remaining callbacks')
    const failingCalls = []
    const failing = setup(null, {}, undefined, keys([
      {
        key: 'x',
        callback: () => {
          throw new Error('individual')
        },
      },
      { key: 'x', callback: () => failingCalls.push(2) },
    ]))
    failing.tap('x', 'KeyX')
    check(
      failing.errors[0]?.message === 'individual' && failingCalls.length === 1,
      'callback errors reported and remaining handlers continue with open scope',
    )
    const mutableBindings = [{ key: 'z', callback: () => calls.push('snapshot') }]
    const mutableOptions = { repeat: true }
    const snapshotted = keys(mutableBindings, mutableOptions)
    mutableBindings[0].key = 'x'
    mutableBindings[0].callback = () => calls.push('mutated')
    mutableOptions.repeat = false
    const snapshot = setup(null, {}, undefined, snapshotted)
    snapshot.send('z', 'KeyZ')
    snapshot.send('z', 'KeyZ', { repeat: true })
    check(calls.slice(-2).join() === 'snapshot,snapshot', 'individual patterns callbacks and options snapshotted')
    const basic = setup([{ key: 'Enter' }, { key: 'Enter', shift: true }])
    check(
      basic.tap('Enter', 'Enter', { shiftKey: true }).defaultPrevented && basic.calls === 1,
      'OR fires once; unspecified modifiers',
    )
    check(basic.last instanceof KeyboardEvent, 'original event passed')
    const split = setup({ key: 'Enter', shift: false })
    split.tap('Enter', 'Enter', { shiftKey: true })
    check(split.calls === 0, 'false modifier excludes Shift')
    split.tap('Enter')
    check(split.calls === 1, 'false modifier accepts released Shift')
    const exact = setup([{ key: 'a' }, { key: ' ' }, { code: 'KeyZ', alt: true }])
    exact.tap('A', 'KeyA')
    exact.tap('a', 'KeyA')
    exact.tap(' ', 'Space')
    exact.tap('я', 'KeyZ', { altKey: true })
    check(exact.calls === 3, 'case, space and physical code')
    const mod = setup({ code: 'KeyS', mod: true })
    const mac = /Mac|iPhone|iPad|iPod/.test(navigator.platform)
    mod.tap('s', 'KeyS', { metaKey: mac, ctrlKey: !mac })
    mod.tap('s', 'KeyS', { metaKey: !mac, ctrlKey: mac })
    check(mod.calls === 1, 'platform mod')
    const repeated = setup({ code: 'ArrowDown' }, { repeat: true })
    repeated.send('ArrowDown')
    repeated.send('ArrowDown', 'ArrowDown', { repeat: true })
    check(repeated.calls === 2, 'simple repeats enabled')
    const noRepeat = setup({ code: 'ArrowDown' })
    noRepeat.send('ArrowDown')
    noRepeat.send('ArrowDown', 'ArrowDown', { repeat: true })
    check(noRepeat.calls === 1, 'simple repeats disabled')
    const held = setup({ held: ['KeyQ', 'KeyW'], shift: true }, { repeat: true })
    check(!held.send('q', 'KeyQ').defaultPrevented, 'held prefix not suppressed')
    held.send('w', 'KeyW')
    check(
      held.send('Shift', 'ShiftLeft', { shiftKey: true }).defaultPrevented && held.calls === 1,
      'modifier last completes held',
    )
    held.send('W', 'KeyW', { shiftKey: true, repeat: true })
    check(held.calls === 1, 'held never repeats')
    held.send('w', 'KeyW', { shiftKey: true }, 'keyup')
    held.send('W', 'KeyW', { shiftKey: true })
    check(held.calls === 2, 'held reentry')
    const extra = setup({ held: ['KeyQ', 'KeyW'] })
    extra.send('e', 'KeyE')
    extra.send('w', 'KeyW')
    extra.send('q', 'KeyQ')
    check(extra.calls === 0, 'extra ordinary key prevents held')
    extra.element.dispatchEvent(new Event('blur'))
    extra.send('q', 'KeyQ', {}, 'keyup')
    extra.send('w', 'KeyW', {}, 'keyup')
    extra.send('e', 'KeyE', {}, 'keyup')
    extra.send('w', 'KeyW')
    extra.send('q', 'KeyQ')
    check(extra.calls === 1, 'reverse held order')
    const seq = setup({ sequence: [{ key: 'a' }, { key: 'a' }, { key: 'b' }], timeout: 35 })
    check(seq.tap('a', 'KeyA').defaultPrevented, 'sequence prefix suppressed')
    seq.tap('a', 'KeyA')
    seq.tap('a', 'KeyA')
    seq.tap('b', 'KeyB')
    check(seq.calls === 1, 'longest overlapping prefix preserved after mismatch')
    seq.tap('a', 'KeyA')
    await delay(55)
    seq.tap('a', 'KeyA')
    seq.tap('b', 'KeyB')
    check(seq.calls === 1, 'sequence timeout')
    const overlap = setup({ sequence: [{ key: 'a' }, { key: 'b' }, { key: 'a' }] })
    for (const key of ['a', 'b', 'a', 'b', 'a']) overlap.tap(key, `Key${key.toUpperCase()}`)
    check(overlap.calls === 2, 'overlap after completion')
    const step = setup({ sequence: [{ key: 'a' }, { key: 'a' }] }, { repeat: true })
    step.send('a', 'KeyA')
    step.send('a', 'KeyA', { repeat: true })
    check(step.calls === 0, 'repeat does not advance sequence')
    step.send('a', 'KeyA', {}, 'keyup')
    step.tap('Shift', 'ShiftLeft')
    step.tap('a', 'KeyA')
    check(step.calls === 1, 'modifier does not reset sequence')
    const editable = setup({ key: 'a' })
    const input = document.createElement('input')
    editable.element.append(input)
    editable.tap('a', 'KeyA', {}, input)
    const content = document.createElement('div')
    content.contentEditable = 'true'
    const span = document.createElement('span')
    content.append(span)
    editable.element.append(content)
    editable.tap('a', 'KeyA', {}, span)
    check(editable.calls === 0, 'editable targets and descendants ignored')
    const allowed = setup({ key: 'a' }, { allowInEditable: true }, editable.element)
    allowed.tap('a', 'KeyA', {}, input)
    check(allowed.calls === 1, 'editable opt in')
    const ime = setup({ key: 'a' })
    ime.tap('a', 'KeyA', { isComposing: true })
    ime.element.dispatchEvent(new CompositionEvent('compositionstart'))
    ime.tap('a', 'KeyA')
    ime.element.dispatchEvent(new CompositionEvent('compositionend'))
    ime.tap('a', 'KeyA')
    check(ime.calls === 1, 'IME ignored until composition ends')
    const outer = setup({ key: 'Enter' })
    const innerElement = document.createElement('div')
    outer.element.append(innerElement)
    const inner = setup({ key: 'Enter' }, {}, innerElement)
    inner.tap('Enter')
    check(inner.calls === 1 && outer.calls === 0, 'nested defaultPrevented priority')
    const same = setup({ key: 'Enter' }, {}, innerElement)
    same.tap('Enter')
    check(same.calls === 0, 'same element listeners run in registration order')
    const enabled$ = new Subject()
    const enabled = setup({ sequence: [{ key: 'a' }, { key: 'b' }] }, { enabled: enabled$ })
    check(!enabled.tap('a', 'KeyA').defaultPrevented, 'disabled before first observable value')
    enabled$.next(true)
    enabled.tap('a', 'KeyA')
    enabled$.next(false)
    check(!enabled.tap('b', 'KeyB').defaultPrevented, 'disabled does not suppress')
    enabled$.next(true)
    enabled.tap('b', 'KeyB')
    check(enabled.calls === 0, 'disable resets sequence')
    enabled.tap('a', 'KeyA')
    enabled.tap('b', 'KeyB')
    check(enabled.calls === 1, 'reactivation starts fresh')
    enabled.scope.unsubscribe()
    check(enabled$.observers.length === 0, 'enabled subscription removed')
    for (const reset of ['focusout', 'window', 'hidden']) {
      const fixture = setup({ sequence: [{ key: 'a' }, { key: 'b' }] })
      fixture.tap('a', 'KeyA')
      if (reset === 'focusout') fixture.element.dispatchEvent(new FocusEvent('focusout'))
      if (reset === 'window') window.dispatchEvent(new Event('blur'))
      if (reset === 'hidden') {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true })
        document.dispatchEvent(new Event('visibilitychange'))
        delete document.hidden
      }
      fixture.tap('b', 'KeyB')
      check(fixture.calls === 0, `${reset} resets sequence`)
    }
    const inside = setup({ sequence: [{ key: 'a' }, { key: 'b' }] })
    const child = document.createElement('button')
    inside.element.append(child)
    inside.tap('a', 'KeyA')
    inside.element.dispatchEvent(new FocusEvent('focusout', { relatedTarget: child }))
    inside.tap('b', 'KeyB')
    check(inside.calls === 1, 'focus between descendants preserves state')
    const errors = setup(null, {}, undefined, keys({ key: 'x' }, () => {
      throw new Error('callback failure')
    }))
    errors.tap('x', 'KeyX')
    check(errors.errors[0]?.message === 'callback failure', 'callback error reported')
    let boundaryError
    const stop = mount(document.body, boundary(() => div(keys({ key: 'x' }, () => {
      throw new Error('boundary')
    })), (error$) => {
      error$.subscribe((error) => {
        boundaryError = error
      })
      return 'fallback'
    }))
    document.body.lastElementChild.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }))
    check(boundaryError?.message === 'boundary', 'boundary receives callback failure')
    stop.unmount()
    let sharedCalls = 0
    const shared = keys({ sequence: [{ key: 'a' }, { key: 'b' }] }, () => {
      sharedCalls++
    })
    const first = setup(null, {}, undefined, shared)
    const second = setup(null, {}, undefined, shared)
    first.tap('a', 'KeyA')
    second.tap('b', 'KeyB')
    check(sharedCalls === 0, 'mount state independent')
    first.tap('b', 'KeyB')
    first.scope.unsubscribe()
    first.tap('a', 'KeyA')
    first.tap('b', 'KeyB')
    check(sharedCalls === 1, 'unmount removes listeners')
    const remount = setup(null, {}, first.element, shared)
    remount.tap('b', 'KeyB')
    check(sharedCalls === 1, 'remount starts fresh')
    const frame = document.createElement('iframe')
    document.body.append(frame)
    const foreign = setup({ key: 'Enter' }, {}, frame.contentDocument.body)
    foreign.tap('Enter')
    check(foreign.calls === 1, 'iframe ownerDocument')
    const frameSeq = setup({ sequence: [{ key: 'a' }, { key: 'b' }] }, {}, frame.contentDocument.body)
    frameSeq.tap('a', 'KeyA')
    frame.contentWindow.dispatchEvent(new Event('blur'))
    frameSeq.tap('b', 'KeyB')
    check(frameSeq.calls === 0, 'iframe window blur')
    // The platform must come from the mounted window, including foreign windows.
    for (const platform of ['MacIntel', 'Win32']) {
      Object.defineProperty(frame.contentWindow.navigator, 'platform', { configurable: true, value: platform })
      const platformMod = setup({ code: 'KeyS', mod: true }, {}, frame.contentDocument.createElement('div'))
      const isMac = platform === 'MacIntel'
      platformMod.tap('s', 'KeyS', { metaKey: isMac, ctrlKey: !isMac })
      platformMod.tap('s', 'KeyS', { metaKey: !isMac, ctrlKey: isMac })
      check(platformMod.calls === 1, `owner window platform ${platform}`)
      platformMod.scope.unsubscribe()
    }
    const both = setup([{ held: ['KeyQ', 'KeyW'] }, { sequence: [{ key: 'a' }, { key: 'b' }], timeout: 5 }])
    both.send('q', 'KeyQ')
    await delay(20)
    both.send('w', 'KeyW')
    check(both.calls === 1, 'sequence expiry preserves held presses')
    const long = setup({ sequence: [{ key: 'a' }, { key: 'b' }], timeout: Number.MAX_VALUE })
    long.tap('a', 'KeyA')
    await delay(20)
    long.tap('b', 'KeyB')
    check(long.calls === 1, 'large finite timeout does not overflow RxJS timer')
    const interval = setup({ sequence: [{ key: 'a' }, { key: 'b' }, { key: 'c' }], timeout: 80 })
    interval.tap('a', 'KeyA')
    await delay(50)
    interval.tap('b', 'KeyB')
    await delay(50)
    interval.tap('c', 'KeyC')
    check(interval.calls === 1, 'timeout measures adjacent steps, not total time')
    const mutable = { sequence: [{ key: 'a' }, { key: 'b' }] }
    let copiedCalls = 0
    const copiedNode = keys(mutable, () => {
      copiedCalls++
    })
    mutable.sequence[1].key = 'c'
    const copied = setup(null, {}, undefined, copiedNode)
    copied.tap('a', 'KeyA')
    copied.tap('b', 'KeyB')
    check(copiedCalls === 1, 'patterns snapshotted at creation')
    const propagation = setup({ key: 'Enter' }, { stopPropagation: true, preventDefault: false })
    let bubbled = 0
    const observer = () => {
      bubbled++
    }
    document.body.addEventListener('keydown', observer)
    const stoppedEvent = propagation.tap('Enter')
    document.body.removeEventListener('keydown', observer)
    check(bubbled === 0 && !stoppedEvent.defaultPrevented, 'independent suppression options')
    const disabledHeld$ = new Subject()
    const disabledHeld = setup({ held: ['KeyQ', 'KeyW'] }, { enabled: disabledHeld$ })
    disabledHeld$.next(true)
    disabledHeld.send('q', 'KeyQ')
    disabledHeld$.next(false)
    disabledHeld$.next(true)
    disabledHeld.send('w', 'KeyW')
    check(disabledHeld.calls === 0, 'disabling clears held presses')
    let listeners = 0
    let timers = 0
    const originalAdd = EventTarget.prototype.addEventListener
    const originalRemove = EventTarget.prototype.removeEventListener
    const originalInterval = window.setInterval
    const originalClear = window.clearInterval
    EventTarget.prototype.addEventListener = function (...args) {
      listeners++
      return originalAdd.apply(this, args)
    }
    EventTarget.prototype.removeEventListener = function (...args) {
      listeners--
      return originalRemove.apply(this, args)
    }
    window.setInterval = function (...args) {
      timers++
      return originalInterval.apply(this, args)
    }
    window.clearInterval = function (...args) {
      timers--
      return originalClear.apply(this, args)
    }
    try {
      const resources = setup({ sequence: [{ key: 'a' }, { key: 'b' }] })
      resources.tap('a', 'KeyA')
      check(listeners > 0 && timers === 1, 'mounted subscriptions own listeners and timeout')
      resources.scope.unsubscribe()
      check(listeners === 0 && timers === 0, 'unmount releases every listener and pending timeout')
    } finally {
      EventTarget.prototype.addEventListener = originalAdd
      EventTarget.prototype.removeEventListener = originalRemove
      window.setInterval = originalInterval
      window.clearInterval = originalClear
    }
    const invalid = [
      [{ held: [] }, 'nonempty'], [{ held: ['KeyQ', 'KeyQ'] }, 'duplicate'],
      [{ sequence: [] }, 'nonempty'], [{ key: 'a', code: 'KeyA' }, 'exactly one'],
      [{ code: 'KeyAA' }, 'unknown code'], [{ held: ['KeyAA'] }, 'unknown code'],
      [{ key: 'a', mod: true, ctrl: false }, 'conflicts'],
      ...[-1, Infinity, NaN, null].map((timeout) => [{ sequence: [{ key: 'a' }], timeout }, 'timeout']),
      [{ sequence: [{ held: ['KeyA'] }] }, 'steps'], [[], 'alternatives'],
    ]
    for (const [pattern, message] of invalid) {
      let error
      try {
        keys(pattern, () => {})
      } catch (caught) {
        error = caught
      }
      check(error?.message.includes(message), `creation validation: ${message}`)
    }
    for (const scope of scopes) scope.unsubscribe()
    return assertions
  })
  assert.ok(result >= 45)
  // Real browser key events, including key repeat and modifier ordering.
  await page.evaluate(async () => {
    const { keys } = await import('/src/keys/index.ts')
    const { mount, div, prop } = await import('/src/index.ts')
    window.realCalls = 0
    window.realStop = mount(document.body, div(
      prop('id', 'real-keys'),
      prop('tabIndex', 0),
      keys({ held: ['KeyQ', 'KeyW'], shift: true }, () => {
        window.realCalls++
      }),
    ))
    document.querySelector('#real-keys').focus()
  })
  await page.keyboard.down('q')
  await page.keyboard.down('w')
  await page.keyboard.down('Shift')
  assert.equal(await page.evaluate(() => window.realCalls), 1)
  await page.keyboard.up('w')
  await page.keyboard.down('w')
  await page.keyboard.down('w')
  assert.equal(await page.evaluate(() => window.realCalls), 2)
  await page.keyboard.up('q')
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  await page.evaluate(() => window.realStop.unmount())
  console.log(`keys: ${result} browser assertions and real keyboard checks passed`)
} finally {
  await browser?.close()
  await server.close()
}
