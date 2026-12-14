import { resource, text } from '@/src/index'
import type { Node, ResourceContext, ResourceOptions } from '@/src/index'

const options: ResourceOptions<{
  id: number
}> = {
  create: () => ({ id: 1 }),
  dispose: (value) => {
    const id: number = value.id
    void id
  },
}
const node: Node = resource(options)(({ value }) => text(String(value.id)))
const context: ResourceContext<number> = { value: 1 }
resource({ create: () => context.value, dispose: (value) => value.toFixed() })(() => node)
resource({
  create: () => undefined,
  dispose: (value) => {
    const typed: undefined = value
    void typed
  },
})(() => '')
resource({ create: () => 'id', dispose: () => {} })(({ value }) => {
  // @ts-expect-error Resource retains its inferred value type.
  const number: number = value

  return String(number)
})
// @ts-expect-error Dispose must accept the created value.
resource({ create: () => 42, dispose: (value: string) => value.toUpperCase() })
