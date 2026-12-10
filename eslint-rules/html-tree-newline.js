const builders = new Set([
  'html', 'head', 'body', 'div', 'span', 'button', 'ul', 'li',
  'input', 'label', 'form', 'a', 'fragment', 'tag', 'when', 'match',
  'each', 'boundary',
])

export default {
  meta: {
    type: 'layout',
    docs: { description: 'Place HTML tree arguments on separate lines.' },
    fixable: 'whitespace',
    schema: [],
    messages: { newline: 'Place HTML tree arguments and the closing parenthesis on separate lines.' },
  },
  create(context) {
    const source = context.sourceCode
    const bindings = new Map()

    function importedName(identifier) {
      let scope = source.getScope(identifier)
      while (scope) {
        const variable = scope.set.get(identifier.name)
        if (variable) return bindings.get(variable)
        scope = scope.upper
      }
    }

    function builderName(callee) {
      if (callee.type === 'Identifier') return importedName(callee)
      if (callee.type === 'MemberExpression' && !callee.computed
        && callee.object.type === 'Identifier' && callee.property.type === 'Identifier'
        && importedName(callee.object) === '*') return callee.property.name
    }

    return {
      ImportDeclaration(node) {
        if (!['@/src/index.js', 'dom-press'].includes(node.source.value)) return
        for (const specifier of node.specifiers) {
          const [variable] = source.getDeclaredVariables(specifier)
          if (specifier.type === 'ImportSpecifier') {
            bindings.set(variable, specifier.imported.name ?? specifier.imported.value)
          }
          if (specifier.type === 'ImportNamespaceSpecifier') bindings.set(variable, '*')
        }
      },
      CallExpression(node) {
        if (!builders.has(builderName(node.callee)) || node.arguments.length === 0) return
        // A single literal or stream remains compact; nested calls expose the tree.
        if (node.arguments.length === 1 && node.arguments[0].type !== 'CallExpression') return
        const opening = source.getTokenAfter(node.callee, (token) => token.value === '(')
        const closing = source.getLastToken(node)
        const argumentsStart = node.arguments.map((argument) => [
          source.getTokenBefore(argument), source.getFirstToken(argument),
        ])
        const pairs = [...argumentsStart, [source.getTokenBefore(closing), closing]]
        const missing = pairs.filter(([previous, next]) => previous.loc.end.line === next.loc.start.line)
        if (!missing.length) return
        context.report({
          node,
          messageId: 'newline',
          fix(fixer) {
            const indent = source.lines[opening.loc.start.line - 1].match(/^\s*/)[0]
            return missing.map(([previous, next]) => {
              const padding = next === closing ? indent : `${indent}  `
              const range = [previous.range[1], next.range[0]]
              if (/^\s*$/.test(source.text.slice(...range))) return fixer.replaceTextRange(range, `\n${padding}`)
              return fixer.insertTextBefore(next, `\n${padding}`)
            })
          },
        })
      },
    }
  },
}
