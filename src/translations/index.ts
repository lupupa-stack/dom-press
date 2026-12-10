import { BehaviorSubject, distinctUntilChanged, map } from 'rxjs'
import type { Observable } from 'rxjs'

/** Arguments are plain values; only language changes are reactive. */
export function createTranslations<D extends Dictionary, L extends string>(
  dictionaries: Record<L, D & Shape<D>>,
  initialLocale: NoInfer<L>,
) {
  const locale$ = new BehaviorSubject(initialLocale)
  const messages = Object.fromEntries(Object.entries(dictionaries[initialLocale]).map(([key, value]) => {
    const translate = (args: never[]) => locale$.pipe(
      distinctUntilChanged(),
      map((locale) => {
        const message = dictionaries[locale][key]

        return typeof message === 'function' ? message(...args) : message
      }),
    )

    return [key, typeof value === 'function' ? (...args: never[]) => translate(args) : translate([])]
  })) as Messages<D>

  return {
    messages,
    get locale(): L {
      return locale$.value
    },
    setLocale(locale: L) {
      if (!Object.hasOwn(dictionaries, locale)) throw new Error(`Unknown locale: ${locale}`)
      locale$.next(locale)
    },
    dispose: () => locale$.complete(),
  }
}

type Message = string | ((...args: never[]) => string)

type Dictionary = Record<string, Message>

type Shape<D extends Dictionary> = {
  [K in keyof D]: D[K] extends (...args: infer A) => string ? (...args: A) => string : string
}

export type Messages<D extends Dictionary> = {
  [K in keyof D]: D[K] extends (...args: infer A) => string ? (...args: A) => Observable<string> : Observable<string>
}
