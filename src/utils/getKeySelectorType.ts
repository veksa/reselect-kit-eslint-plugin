import ts from 'typescript';
import { getKeySelector } from './getKeySelector';

/**
 * The type of the key selector given to the second call of a cached selector
 * creator: the argument itself when it is a function, the way reselect-kit
 * accepts it (`creator(...)(keySelector)`), or its `keySelector` property when
 * it is an options object.
 *
 * `undefined` when there is no key selector, `null` when there is one whose
 * type cannot be told: a `keySelector` read off a union of options objects
 * has no declaration of its own.
 */
export const getKeySelectorType = (
  callExpression: ts.CallExpression,
  typeChecker: ts.TypeChecker,
): ts.Type | null | undefined => {
  const [argument] = callExpression.arguments;

  if (argument === undefined) {
    return undefined;
  }

  const argumentType = typeChecker.getTypeAtLocation(argument);

  if (argumentType.getCallSignatures().length > 0) {
    return argumentType;
  }

  const keySelector = getKeySelector(typeChecker.getPropertiesOfType(argumentType));

  if (keySelector === undefined) {
    return undefined;
  }

  if (keySelector.valueDeclaration === undefined) {
    return null;
  }

  return typeChecker.getTypeOfSymbolAtLocation(keySelector, keySelector.valueDeclaration);
};
