/* global document */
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
    const { resource, mount, when, each, text, fragment } = await import('/src/index.ts')
    const { Subscription, Observable, BehaviorSubject } = await import('/node_modules/rxjs/dist/esm/index.js')
    let assertions = 0
    const check = (condition, message) => {
      assertions++
      if (!condition) throw new Error(message)
    }
    const element = document.createElement('div')
    document.body.append(element)
    const errors = []
    const report = (error) => errors.push(error)
    let creates = 0
    const disposed = []
    const owned = resource({ create: () => ++creates, dispose: (value) => disposed.push(value) })
    const view = owned(({ value }) => String(value))
    check(creates === 0, 'resource and tree description are lazy')
    const first = mount(element, view)
    const second = mount(element, view)
    check(creates === 2 && element.textContent === '12', 'independent mounts without wrappers')
    first.unmount()
    first.unmount()
    second.unmount()
    check(disposed.join() === '1,2' && element.childNodes.length === 0, 'idempotent disposal and DOM cleanup')
    const closed = new Subscription()
    closed.unsubscribe()
    view(element, null, closed, report)
    check(creates === 2, 'closed scope does not create')

    const order = []
    const shown = new BehaviorSubject(true)
    const lazy = (name, value) => new Observable((subscriber) => {
      order.push(`subscribe ${name}`)
      subscriber.next(value)
      return () => order.push(`unsubscribe ${name}`)
    })
    let builds = 0
    const conditional = resource({
      create: () => {
        order.push('create')
        return { id: ++builds }
      },
      dispose: () => order.push('dispose'),
    })(({ value }) => fragment(
      text(lazy('text', String(value.id))),
      each(lazy('each', ['row']), { key: (row) => row, render: (row) => text(row) }),
    ))
    const conditionalMount = mount(element, when(shown, () => conditional))
    check(order.join() === 'create,subscribe text,subscribe each', 'only children subscribe to lazy data')
    shown.next(false)
    check(
      order.slice(-3).join() === 'unsubscribe text,unsubscribe each,dispose',
      'children unsubscribe before disposal',
    )
    shown.next(true)
    check(builds === 2 && element.textContent === '2row', 'conditional branch recreates resource')
    conditionalMount.unmount()

    const run = (node, scope = new Subscription()) => {
      node(element, null, scope, report)
      return scope
    }
    let unexpectedDispose = 0
    run(resource({
      create: () => {
        throw new Error('create')
      },
      dispose: () => unexpectedDispose++,
    })(() => 'bad'))
    check(errors.at(-1)?.message === 'create' && unexpectedDispose === 0, 'create failure never disposes')
    let released = 0
    run(resource({ create: () => undefined, dispose: () => released++ })(() => {
      throw new Error('build')
    }))
    check(errors.at(-1)?.message === 'build' && released === 1, 'build failure disposes even undefined value')
    const cleanup = run(resource({
      create: () => null,
      dispose: () => {
        throw new Error('dispose')
      },
    })(() => 'ok'))
    cleanup.unsubscribe()
    check(
      errors.at(-1)?.message === 'dispose' && element.textContent === '',
      'dispose failure reported after DOM cleanup',
    )
    const failureOrder = []
    run(resource({ create: () => 0, dispose: () => failureOrder.push('dispose') })(() => (_p, _b, scope) => {
      scope.add(() => {
        failureOrder.push('cleanup 1')
        throw new Error('cleanup')
      })
      scope.add(() => failureOrder.push('cleanup 2'))
      throw new Error('child')
    }))
    check(failureOrder.join() === 'cleanup 1,cleanup 2,dispose', 'cleanup failure does not cancel other steps')
    check(
      errors.at(-1)?.message === 'child' && errors.at(-2)?.errors[0]?.message === 'cleanup',
      'child and cleanup errors reported',
    )

    for (const phase of ['create', 'build', 'child']) {
      const scope = new Subscription()
      const steps = []
      let built = false
      const node = resource({
        create: () => {
          if (phase === 'create') scope.unsubscribe()
          return 42
        },
        dispose: (value) => {
          steps.push(`dispose ${value}`)
          scope.unsubscribe()
        },
      })(() => {
        built = true
        if (phase === 'build') scope.unsubscribe()
        return (_p, _b, effects) => {
          effects.add(() => steps.push('early effect'))
          scope.unsubscribe()
          effects.add(() => steps.push('late effect'))
        }
      })
      run(node, scope)
      scope.unsubscribe()
      check(
        steps.at(-1) === 'dispose 42' && steps.filter((step) => step === 'dispose 42').length === 1,
        `${phase}: reentrant closure releases exactly once after effects`,
      )
      check(built === (phase !== 'create'), `${phase}: stopped creation skips builder`)
      if (phase === 'child') {
        check(steps.join() === 'early effect,late effect,dispose 42', 'late effects precede dispose')
      }
    }
    const closedBuilder = resource({ create: () => 0, dispose: () => {} })(() => {
      throw new Error('unexpected build')
    })
    closedBuilder(element, null, closed, report)
    check(!errors.some((error) => error.message === 'unexpected build'), 'closed scope skips builder')
    element.remove()
    return assertions
  })
  assert.ok(result >= 20)
  console.log(`resource: ${result} browser assertions passed`)
} finally {
  await browser?.close()
  await server.close()
}
