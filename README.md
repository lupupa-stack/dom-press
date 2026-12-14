# DOM Press

Declarative DOM powered by RxJS. Build elements, reactive text, keyed lists, conditional branches, and event handlers without JSX or a virtual DOM.

## Installation

```sh
npm install @lupupa/dom-press
```

RxJS is installed automatically as a dependency.

## Entry points

```ts
import { div, text, mount } from '@lupupa/dom-press'
import { keys } from '@lupupa/dom-press/keys'
import { css, defineVars } from '@lupupa/dom-press/styles'
import { createTranslations } from '@lupupa/dom-press/translations'
```

The root entry provides the DOM API. Keyboard bindings, styles, and translations are optional modules with separate entry points. The package provides ES modules and TypeScript declarations for browser applications.

## Usage

```ts
import { div, text, mount } from '@lupupa/dom-press'

const app = mount(document.body, div(text('Hello from DOM Press')))

// Release DOM nodes, event handlers, and subscriptions when finished.
app.unmount()
```

## Keyboard bindings

`keys(pattern, callback, options?)` attaches to its parent without creating HTML.
Set focus and `tabIndex` explicitly. The callback receives the original
`KeyboardEvent`; callbacks without arguments also work.

```ts
import { div, prop } from '@lupupa/dom-press'
import { keys } from '@lupupa/dom-press/keys'
import type { Key, Code, KeysPattern, KeysOptions } from '@lupupa/dom-press/keys'

const shortcuts = div(
  prop('tabIndex', 0),
  keys({ key: 'ArrowDown' }, (event: KeyboardEvent) => {
    console.log(event.key, event.code, event.shiftKey)
  }, { repeat: true }),
  keys({ code: 'KeyS', mod: true }, () => console.log('Save')),
  keys([{ key: 'Enter' }, { key: ' ' }], () => console.log('Activate')),
  keys({ held: ['KeyQ', 'KeyW'], shift: true }, () => console.log('Chord')),
  keys({ sequence: [{ key: 'g' }, { key: 'g' }], timeout: 800 }, () => console.log('Go')),
)
```

- `key` matches the exact, case-sensitive `KeyboardEvent.key`, including `' '`
  for space. `Key` suggests the standard named values and accepts arbitrary
  strings for every keyboard layout. This also means misspelled key names cannot
  be rejected by TypeScript. `code` uses the closed standard `Code` union and
  matches physical positions such as `KeyA` or `Space`.
- A simple pattern contains exactly one of `key` and `code`. Modifiers `ctrl`,
  `alt`, `shift`, `meta` accept booleans: omitted means unrestricted, `true`
  requires pressed, `false` requires released. `{ key: 'Enter' }` also matches
  Shift+Enter; use `shift: false` to separate them. `mod` checks Meta on Apple
  platforms and Ctrl elsewhere, using the mounted element's window. It cannot
  be combined with `ctrl` or `meta`. There are no string aliases such as `Ctrl+a`.
- A readonly array means alternatives (OR); matching several alternatives calls
  the callback once. Patterns and static options are copied when creating the node.
- `held` requires exactly the listed ordinary physical codes, in any order.
  Extra ordinary keys block matching; modifiers belong in separate fields and
  may be pressed last. The final keydown triggers once until the chord is
  released and completed again. Only observed presses are tracked.
- `sequence` accepts simple steps. `timeout` is the maximum gap between steps
  (default 1000 ms), a finite nonnegative number. Modifier presses do not reset
  progress; key repeats do not advance it. Wrong presses preserve matching
  suffixes, including overlaps after completion. Repeated steps require release.

Options default to `{ enabled: true, preventDefault: true,
stopPropagation: false, repeat: false, allowInEditable: false }`.
Only `enabled` accepts an RxJS observable. Until its first value it is disabled;
disabling clears progress and tracked presses, and reenabling starts fresh.
`repeat` applies only to simple patterns. `preventDefault` and `stopPropagation`
apply to matched simple patterns, every accepted sequence step, and the completing
keydown of a held chord. An unfinished sequence prefix can therefore suppress a
browser action.

Events bubble from descendants, excluding input, textarea, select and
contenteditable regions unless `allowInEditable` is true. Editable events and IME
input clear unfinished state. Already prevented events are ignored, giving nested
bindings priority. Independent `keys` nodes on the same element run in listener
registration order: with `preventDefault: true`, an earlier match prevents later
bindings from handling that event. With suppression disabled, overlapping bindings
may both fire. Prefer nonoverlapping bindings.

Leaving the parent focus region, window blur, a hidden document, disabling and
unmounting reset state. Moving focus between descendants preserves it. Every mount
has independent state; listeners, observable subscriptions and RxJS timeouts are
released on unmount. Callback exceptions use the same boundary/`onError` reporting
as `on`; returned promises are not awaited or given separate rejection handling.
Invalid patterns throw immediately at creation, before mounting.

The named values follow the W3C [key](https://www.w3.org/TR/uievents-key/)
and [code](https://www.w3.org/TR/uievents-code/) tables.

## Owned resources

`resource({ create, dispose })(build)` owns a value for each mount. Creation and
building are lazy; repeated mounts receive independent values. It adds no HTML
wrapper. The builder receives `{ value }`, with the type inferred from `create`.

A list can keep ownership, reactive reads, and actions separate (the `db`, `lists`
and `navigationService` below are application services):

```ts
import { map } from 'rxjs'
import { resource, div, each, text } from '@lupupa/dom-press'
import { keys } from '@lupupa/dom-press/keys'

const list = resource({
  create: () => db.entities.list.create(),
  dispose: (id) => db.entities.list.delete(id),
})

const view = list(({ value: id }) => div(
  each(lists.items(id), {
    key: (item) => item.id,
    render: (item$) => text(item$.pipe(map((item) => item.title))),
  }),
  keys([
    { key: 'ArrowDown', callback: () => navigationService.next(id) },
    { key: 'ArrowUp', callback: () => navigationService.previous(id) },
    { code: 'KeyS', mod: true, callback: () => lists.save(id) },
  ], { repeat: true }),
))
```

`lists.items(id)` returns an
Observable of rows; `each` and `text` own their subscriptions. Removing a conditional
branch unsubscribes those children before deleting the list. Showing it again
creates a new list. `resource` itself neither observes data nor tracks external deletion.

Resources can be any value, independent of a database:

```ts
const channel = resource({
  create: () => new BroadcastChannel('updates'),
  dispose: (value) => value.close(),
})
const view = channel(({ value }) => button(
  'Send',
  on('click', () => value.postMessage('refresh')),
))
```

Import `button` and `on` from `@lupupa/dom-press` for this example. Cleanup is
idempotent, including synchronous closure during creation or building. A failed
creation has nothing to dispose; successful creation always registers disposal.
Builder, child rendering and cleanup errors use the existing boundary/`onError`
reporting mechanism; a cleanup failure does not skip disposal.

`keys(bindings, options?)` accepts an array of `KeyBinding` objects, each an existing
single pattern plus a required `callback(event: KeyboardEvent)`. All matching
callbacks run once in declaration order; closing the scope stops the remaining
callbacks for that event. A reported callback error allows later callbacks while
the scope stays open. Options and patterns are copied at construction, including
nested sequence steps and held codes. Defaults, reset rules and filtering match
`keys(pattern, callback, options?)`; the original array form still means OR and
calls its shared callback once per event.

## Development

```sh
npm ci
npm run lint
npm run typecheck
npm run build
npx playwright install chromium
npm run test:browser
npm pack --dry-run
```

Source imports use the internal `@/` alias. Published JavaScript and declarations do not require alias configuration in consuming applications. RxJS remains an external dependency of the build.

## Status

The API is under development. Known limitations include contextual event/property typing, exhaustive matching, ref timing, cleanup of partially built branches, and restoration of existing document element properties on unmount. The subject-list form of `each` currently checks `instanceof BehaviorSubject` and requires the same RxJS class instance as the library; support for multiple RxJS copies is pending. Inline styles and stylesheet streams currently do not report stream errors through the mount error handler.

## License

MIT. See [LICENSE](./LICENSE).
