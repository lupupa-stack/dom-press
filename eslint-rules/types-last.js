function isType(node) {
  if (node.type === 'TSTypeAliasDeclaration' || node.type === 'TSInterfaceDeclaration') return true
  if (node.type !== 'ExportNamedDeclaration' && node.type !== 'ExportAllDeclaration'
    && node.type !== 'ExportDefaultDeclaration') return false
  if (node.exportKind === 'type') return true
  if (node.declaration) return isType(node.declaration)

  return node.specifiers?.length > 0
    && node.specifiers.every((specifier) => specifier.exportKind === 'type')
}

export default {
  meta: {
    type: 'suggestion',
    docs: { description: 'Place module type declarations and type exports after runtime code.' },
    fixable: 'code',
    schema: [],
    messages: { order: 'Place type declarations and type exports at the bottom of the file, after runtime code.' },
  },
  create(context) {
    const source = context.sourceCode

    return {
      Program(program) {
        const nodes = program.body
        const misplaced = nodes.filter((node, index) => isType(node)
          && nodes.slice(index + 1).some((next) => !isType(next) && next.type !== 'ImportDeclaration'))
        if (!misplaced.length) return

        context.report({
          node: misplaced[0],
          messageId: 'order',
          fix(fixer) {
            // Import ordering has its own rule. Do not move a late import below runtime code.
            let started = false
            for (const node of nodes) {
              if (node.type === 'ImportDeclaration' && started) return null
              if (node.type !== 'ImportDeclaration') started = true
            }

            const body = nodes.filter((node) => node.type !== 'ImportDeclaration')
            const starts = body.map((node) => node.range[0])
            body.forEach((node, index) => {
              const previous = index ? body[index - 1] : nodes[nodes.indexOf(node) - 1]
              const comments = source.getCommentsBefore(node).filter((comment) => {
                if (previous) return comment.loc.start.line > previous.loc.end.line
                // Preserve file headers; a leading JSDoc belongs to its declaration.
                return comment.type === 'Block' && comment.value.startsWith('*')
                  && !/@license|@preserve|@file|@copyright|eslint/.test(comment.value)
              })
              if (comments.length) starts[index] = comments[0].range[0]
            })
            const last = body[body.length - 1]
            const trailing = source.getCommentsAfter(last)
              .filter((comment) => comment.loc.start.line === last.loc.end.line)
            const end = trailing.length ? trailing[trailing.length - 1].range[1] : last.range[1]
            const region = source.text.slice(starts[0], end)
            // Moving scoped lint directives could change which code they control.
            if (/\/[/*][^\n]*eslint-(?:disable|enable)/.test(region)) return null

            const chunks = body.map((node, index) => ({
              type: isType(node),
              first: source.text[node.range[0]],
              text: source.text.slice(starts[index], starts[index + 1] ?? end).trim(),
            }))
            const ordered = [...chunks.filter((chunk) => !chunk.type), ...chunks.filter((chunk) => chunk.type)]

            const output = ordered.map((chunk, index) => {
              // Type removal must not turn two statements into a call or property access through ASI.
              const needsSeparator = index > 0 && !chunk.type && '([`/+-'.includes(chunk.first)

              return `${needsSeparator ? ';\n' : ''}${chunk.text}`
            }).join('\n\n')

            return fixer.replaceTextRange([starts[0], end], output)
          },
        })
      },
    }
  },
}
