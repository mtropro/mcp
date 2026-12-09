import ts from "typescript";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

function initializerFor(filePath, constant) {
  const source = ts.createSourceFile(filePath, readFileSync(filePath, "utf8"), ts.ScriptTarget.ES2022, true);
  const declaration = source.statements
    .filter(ts.isVariableStatement)
    .flatMap((node) => [...node.declarationList.declarations])
    .find((node) => ts.isIdentifier(node.name) && node.name.text === constant);
  if (!declaration?.initializer) throw new Error(`Missing ${constant} in ${filePath}`);
  const initializer = declaration.initializer;
  return ts.isAsExpression(initializer) ? initializer.expression : initializer;
}

function readScopeArray(node, source) {
  if (!ts.isArrayLiteralExpression(node) || !node.elements.every(ts.isStringLiteral)) {
    throw new Error(`Expected an array of scope names in ${source}`);
  }
  return node.elements.map((element) => element.text);
}

export function readRouteScopes(coreAppPath, accessControlPath) {
  const routeScopePath = resolve(dirname(coreAppPath), "libs/api-key-route-scopes.generated.ts");
  const table = initializerFor(routeScopePath, "API_KEY_ROUTE_SCOPES");
  if (!ts.isObjectLiteralExpression(table)) throw new Error(`Invalid Core scope table in ${routeScopePath}`);

  const scopes = new Map();
  for (const entry of table.properties) {
    if (!ts.isPropertyAssignment(entry) || !ts.isStringLiteral(entry.name)) {
      throw new Error(`Invalid route entry in ${routeScopePath}`);
    }

    const route = entry.name.text;
    const value = entry.initializer;
    scopes.set(route, value.kind === ts.SyntaxKind.NullKeyword ? null : readScopeArray(value, route));
  }

  const accessActions = readScopeArray(initializerFor(accessControlPath, "ACCESS_ACTIONS"), accessControlPath);
  const routeActions = [...scopes.values()].flatMap((value) => value ?? []);
  return { scopes, accessActions: [...new Set([...accessActions, ...routeActions])].sort() };
}
