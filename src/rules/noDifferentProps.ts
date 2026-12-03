import { getKeySelectorType } from '../utils/getKeySelectorType';
import { areParametersDifferent, isSubsetOf } from '../utils/areParametersDifferent';
import { getPropSelectorText } from '../utils/getPropSelectorText';
import { isCachedSelectorCreator } from '../utils/isCachedSelectorCreator';
import { ParameterInfo, getParametersFromProps } from '../utils/getParametersFromProps';
import { getImportFix } from '../utils/getImportFix';
import { getSelectorProps } from '../utils/getSelectorProps';
import { getCachedSelectorProps } from '../utils/getCachedSelectorProps';
import { getCommaTokenFix } from '../utils/getCommaTokenFix';
import { getKeySelectorFix } from '../utils/getKeySelectorFix';
import { AST_NODE_TYPES, TSESLint } from '@typescript-eslint/utils';
import { getParserServices } from '@typescript-eslint/utils/eslint-utils';

type MessageIds = 'different-props';
type Options = [{ composer?: string }?];

export const defaultComposer = 'stringComposeKeySelectors';

type IRule = TSESLint.RuleModule<MessageIds, Options>;

/**
 * Optionality has to be printed, not just compared.
 *
 * `typeToString` only spells out the `undefined` of an optional prop under
 * `strictNullChecks` - a project that compiles without it prints `stopLoss?:
 * number` as plain `number`. Leaving the question mark out there would report a
 * selector and a key selector that differ in nothing but optionality with two
 * sides that read exactly alike, which looks like the rule misfiring.
 */
const getParametersText = (parameters: ParameterInfo[]) => {
  const parametersString = parameters
    .map((prop) => ` ${prop.name}${prop.isOptional ? '?' : ''}: ${prop.typeString} `)
    .join(';');

  return `{${parametersString}}`;
};

export enum Errors {
  DifferentProps = 'different-props',
}

const meta: IRule['meta'] = {
  docs: {
    description: 'Cached selector and key selector must have same props.',
  },
  fixable: 'code',
  messages: {
    [Errors.DifferentProps]:
      'Cached selector and key selector must have same props. selector parameters = {{selectorParameters}}, key selector parameters = {{keySelectorParameters}}',
  },
  schema: [
    {
      type: 'object',
      properties: {
        composer: {
          type: 'string',
        },
      },
      additionalProperties: false,
    },
  ],
  type: 'problem',
};

const create: IRule['create'] = (context) => {
  // Which helper the autofix reaches for when a selector needs more than one
  // prop composed into its key.
  const [{ composer = defaultComposer } = {}] = context.options;

  const sourceCode = context.sourceCode;
  const { esTreeNodeToTSNodeMap, program } = getParserServices(context);
  const typeChecker = program.getTypeChecker();

  return {
    CallExpression(callExpression) {
      const tsNode = esTreeNodeToTSNodeMap.get(callExpression);

      if (isCachedSelectorCreator(tsNode, typeChecker)) {
        const keySelectorType = getKeySelectorType(tsNode, typeChecker);

        if (keySelectorType) {
          const keySelectorProps = getSelectorProps(keySelectorType, typeChecker);
          const cachedSelectorProps = getCachedSelectorProps(tsNode, typeChecker);

          const selectorParameters = getParametersFromProps(cachedSelectorProps, typeChecker);
          const keySelectorParameters = getParametersFromProps(keySelectorProps, typeChecker);

          if (areParametersDifferent(selectorParameters, keySelectorParameters, typeChecker)) {
            // A key selector reading every prop of the selector and more keys
            // the cache on something the selector does not declare: either a
            // mistake, or a cache dimension on purpose. Rewriting it to the
            // selector's props would silently merge those entries, so this
            // case is reported but not fixed.
            const addsProps = isSubsetOf(selectorParameters, keySelectorParameters, typeChecker);

            context.report({
              messageId: Errors.DifferentProps,
              node: callExpression.arguments[0],
              data: {
                selectorParameters: getParametersText(selectorParameters),
                keySelectorParameters: getParametersText(keySelectorParameters),
              },
              fix(fixer: any) {
                if (addsProps) {
                  return null;
                }

                const argument = callExpression.arguments[0];

                // Not a subset, so the selector has at least one prop.
                const propSelectors = selectorParameters.map(getPropSelectorText);
                const isComposedSelector = propSelectors.length > 1;
                const composedPropSelector = isComposedSelector
                  ? `${composer}(\n        ${propSelectors.join(',\n        ')}\n    )`
                  : propSelectors[0];

                if (argument.type === AST_NODE_TYPES.ObjectExpression) {
                  const commaTokenFix = getCommaTokenFix(fixer, argument, sourceCode);

                  const keySelectorFix = getKeySelectorFix(
                    fixer,
                    argument,
                    sourceCode,
                    composedPropSelector,
                  );

                  const specifierNames = ['createPropSelector'];
                  if (isComposedSelector) {
                    specifierNames.push(composer);
                  }

                  const importFix = getImportFix(
                    fixer,
                    callExpression,
                    'reselect-kit',
                    specifierNames,
                  );

                  return [commaTokenFix, keySelectorFix, importFix];
                }

                return null;
              },
            });
          }
        }
      }
    },
  };
};

export const noDifferentPropsRule: IRule = {
  meta,
  create,
  defaultOptions: [],
};
