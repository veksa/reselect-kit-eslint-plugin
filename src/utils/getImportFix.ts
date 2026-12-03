import { AST_NODE_TYPES, TSESLint, TSESTree } from '@typescript-eslint/utils';
import { getImportDeclaration } from './getImportDeclaration';

const isValueSpecifier = (
  specifier: TSESTree.ImportClause,
): specifier is TSESTree.ImportSpecifier =>
  specifier.type === AST_NODE_TYPES.ImportSpecifier && specifier.importKind !== 'type';

/**
 * Makes `specifierNames` available under their own names from `sourceValue`.
 *
 * Names are added to an existing value import of the module, after its last
 * named specifier, so its aliases, `type` modifiers and default import stay as
 * written. A name counts as present only when it is bound under that very
 * name: `createPropSelector as prop` does not make `createPropSelector`
 * callable. Without a value import with named specifiers to extend, a new
 * import is added at the top of the file.
 */
export const getImportFix = (
  fixer: TSESLint.RuleFixer,
  node: TSESTree.Node,
  sourceValue: string,
  specifierNames: string[],
) => {
  const importNode = getImportDeclaration(node, sourceValue);
  const valueSpecifiers =
    importNode === undefined || importNode.importKind === 'type'
      ? []
      : importNode.specifiers.filter(isValueSpecifier);
  const lastSpecifier = valueSpecifiers[valueSpecifiers.length - 1] as
    | TSESTree.ImportSpecifier
    | undefined;

  const boundNames = valueSpecifiers.map((specifier) => specifier.local.name);
  const missingNames = specifierNames.filter((name) => !boundNames.includes(name));

  if (lastSpecifier !== undefined) {
    return fixer.insertTextAfter(lastSpecifier, missingNames.map((name) => `, ${name}`).join(''));
  }

  return fixer.insertTextBeforeRange(
    [0, 0],
    `import {${missingNames.join(', ')}} from '${sourceValue}';\n`,
  );
};
