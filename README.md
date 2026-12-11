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
import { css, defineVars } from '@lupupa/dom-press/styles'
import { createTranslations } from '@lupupa/dom-press/translations'
```

The root entry provides the DOM API. Styles and translations are optional modules with separate entry points. The package provides ES modules and TypeScript declarations for browser applications.

## Usage

```ts
import { div, text, mount } from '@lupupa/dom-press'

const app = mount(document.body, div(text('Hello from DOM Press')))

// Release DOM nodes, event handlers, and subscriptions when finished.
app.unmount()
```

## Development

```sh
npm ci
npm run lint
npm run typecheck
npm run build
npm pack --dry-run
```

Source imports use the internal `@/` alias. Published JavaScript and declarations do not require alias configuration in consuming applications. RxJS remains an external dependency of the build.

## Status

The API is under development. Known limitations include contextual event/property typing, exhaustive matching, ref timing, cleanup of partially built branches, and restoration of existing document element properties on unmount. The subject-list form of `each` currently checks `instanceof BehaviorSubject` and requires the same RxJS class instance as the library; support for multiple RxJS copies is pending. Inline styles and stylesheet streams currently do not report stream errors through the mount error handler.

## License

MIT. See [LICENSE](./LICENSE).
