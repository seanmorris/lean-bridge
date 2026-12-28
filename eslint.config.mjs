/**
 * Configures repository-wide JavaScript style, documentation, globals, and lint exceptions.
 *
 * @file
 */

// @ts-check

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import js from '@eslint/js';
import globals from 'globals';
import jsdocPlugin, { jsdoc } from 'eslint-plugin-jsdoc';
import { recommended as smNoSaccadeRecommended } from 'sm-no-saccade-style';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import { installedReleaseStyle } from './scripts/lib/installed-release-style.mjs';

// Only the exact generated shared loader is minified. Keep handwritten
// gallery code and any unrecognized or modified files under normal lint.
const galleryRecord = new URL('./demos/lean-dijkstra/runtime/package-info.json', import.meta.url);
const galleryLoader = existsSync(galleryRecord)
	? Object.entries(JSON.parse(readFileSync(galleryRecord, 'utf8')).digests)
		.filter(([path, digest]) => {
			if(!/^shared\/gallery-[\w-]{8}\.mjs$/u.test(path)) return false;
			const file = new URL('./demos/' + path, import.meta.url);
			return existsSync(file) && createHash('sha256').update(readFileSync(file)).digest('hex') === digest;
		}).map(([path]) => 'demos/' + path)
	: [];

const sourceFiles = ['**/*.{js,mjs,cjs,ts,tsx,mts,cts}'];
// A signature parameter or a constructor parameter property is not an
// unused JavaScript binding. Check fixture declarations as TypeScript too.
const typedBindings = {
	'no-unused-vars': 'off'
	, '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }]
};
const browserFiles = [
	'demos/{gallery,shared/{site-nav,proof-viewer}}.mjs'
	, 'demos/lean-*/workbench.mjs'
	, 'demos/lean-backoff/worker.mjs'
	, 'demos/lean-yaml/{engine,worker}.mjs'
	, 'demos/lean-dijkstra/{app,runtime}.mjs'
	, 'demos/lean-flood-fill/{app,runtime}.mjs'
	, 'demos/lean-union-find/{app,runtime}.mjs'
	, 'demos/lean-topological-sort/{app,runtime}.mjs'
	, 'demos/lean-aho-corasick/{app,runtime}.mjs'
	, 'demos/lean-lru-cache/{app,runtime}.mjs'
	, 'demos/lean-a-star/{app,runtime}.mjs'
	, 'demos/lean-tarjan/{app,runtime}.mjs'
	, 'demos/lean-token-bucket/{app,runtime}.mjs'
	, 'demos/lean-dinic/{app,runtime}.mjs'
	, 'demos/lean-myers/{app,runtime}.mjs'
	, 'demos/lean-sweep-and-prune/{app,runtime}.mjs'
	, 'scripts/test-browser-package-consumer.mjs'
	, 'tests/fixtures/browser-consumer/**/*.{js,mjs}'
	, 'tests/fixtures/javascript-ledger/{react,worker}.mjs'
	, 'tests/fixtures/javascript-once-callback/page.mjs'
	, 'tests/fixtures/javascript-parked-reader/{page,worker}.mjs'
	, 'tests/fixtures/javascript-wasm-callback-io/react.mjs'
	, 'tests/fixtures/documentation/consumers/browser/main.js'
	, 'tests/fixtures/type-corpus/consumers/browser/*.mjs'
	, 'tests/fixtures/browser-refinements/*.mjs'
	, 'tests/helpers/type-corpus-browser.mjs'
];
const generatedSourceTemplateFiles = [
	'scripts/test-managed-native-bindings.mjs'
	, 'scripts/test-managed-registry-consumers.mjs'
	, 'scripts/test-native-consumers.mjs'
	, 'src/analyze/lean-project.mjs'
	, 'src/backends/c/generate.mjs'
	, 'src/backends/javascript/generate.mjs'
	, 'src/backends/php/php-wasm.mjs'
	, 'src/backends/python/generate.mjs'
	, 'src/backends/rust/generate.mjs'
	, 'tests/documentation.test.mjs'
	, 'tests/release-install-gate.test.mjs'
];
const documentedDeclarationContexts = [
	'ArrowFunctionExpression'
	, 'ClassDeclaration'
	, 'ClassExpression'
	, 'FunctionDeclaration'
	, 'FunctionExpression'
	, 'MethodDefinition'
	, 'PropertyDefinition'
	, 'TSAbstractMethodDefinition'
	, 'TSAbstractPropertyDefinition'
	, 'TSCallSignatureDeclaration'
	, 'TSConstructSignatureDeclaration'
	, 'TSDeclareFunction'
	, 'TSEnumDeclaration'
	, 'TSIndexSignature'
	, 'TSInterfaceDeclaration'
	, 'TSMethodSignature'
	, 'TSModuleDeclaration'
	, 'TSPropertySignature'
	, 'TSTypeAliasDeclaration'
];

const exportedArrowRequirements = {
	ArrowFunctionExpression: true
	, ClassDeclaration: false
	, ClassExpression: false
	, FunctionDeclaration: false
	, FunctionExpression: false
	, MethodDefinition: false
};

export default [
	{
		ignores: [
			'**/node_modules/**'
			, '.codex-sdl-probe.*/**'
			, '.lean-bridge-docker-nix/**'
			, '.toolchains/**'
			, 'build/**'
			, 'site/.react-router/**'
			, 'site-smgen/dist/**'
			, 'site-smgen/constraints/bundle/**'
			, 'coverage/**'
			, 'docs/**'
			, 'demos/lean-dijkstra/runtime/lean-dijkstra.mjs'
			, 'demos/lean-flood-fill/runtime/lean-flood-fill.mjs'
			, 'demos/lean-union-find/runtime/lean-union-find.mjs'
			, 'demos/lean-topological-sort/runtime/lean-topological-sort.mjs'
			, 'demos/lean-aho-corasick/runtime/lean-aho-corasick.mjs'
			, 'demos/lean-lru-cache/runtime/lean-lru-cache.mjs'
			, 'demos/lean-a-star/runtime/lean-a-star.mjs'
			, 'demos/lean-tarjan/runtime/lean-tarjan.mjs'
			, 'demos/lean-token-bucket/runtime/lean-token-bucket.mjs'
			, 'demos/lean-dinic/runtime/lean-dinic.mjs'
			, 'demos/lean-myers/runtime/lean-myers.mjs'
			, 'demos/lean-sweep-and-prune/runtime/lean-sweep-and-prune.mjs'
			, 'demos/lean-tutte/runtime/lean-tutte.mjs'
			, 'demos/lean-{backoff,discount,life,matching,policy,ring,rendezvous,voxel}/runtime/lean-*.mjs'
			, ...galleryLoader
			, 'result*/**'
		]
	}
	, js.configs.recommended
	, installedReleaseStyle
	, ...smNoSaccadeRecommended
	, jsdoc({
		config: 'flat/recommended'
		, rules: {
			// Left-rail object commas place member JSDoc between a property colon and its value.
			'jsdoc/check-alignment': 'off'
			, 'jsdoc/require-file-overview': ['error', {
				tags: {
					file: {
						initialCommentsOnly: true
						, mustExist: true
						, preventDuplicates: true
					}
				}
			}]
			, 'jsdoc/no-undefined-types': ['warn', {
				definedTypes: []
			}]
			, 'jsdoc/informative-docs': 'error'
			, 'jsdoc/no-blank-block-descriptions': 'error'
			, 'jsdoc/no-blank-blocks': 'error'
			, 'jsdoc/reject-any-type': 'off'
			, 'jsdoc/require-description': ['error', {
				contexts: documentedDeclarationContexts
			}]
			, 'jsdoc/require-description-complete-sentence': 'error'
			, 'jsdoc/require-param-description': 'error'
			, 'jsdoc/require-param-type': 'off'
			, 'jsdoc/require-returns': 'off'
			, 'jsdoc/require-yields': 'off'
			, 'jsdoc/tag-lines': ['error', 'never', {
				startLines: 1
			}]
			, 'jsdoc/require-jsdoc': ['error', {
				checkAllFunctionExpressions: true
				, enableFixer: false
				, exemptEmptyConstructors: false
				, exemptEmptyFunctions: false
				, require: {
					ArrowFunctionExpression: false
					, ClassDeclaration: true
					, ClassExpression: true
					, FunctionDeclaration: true
					, FunctionExpression: true
					, MethodDefinition: true
				}
				, contexts: [
					'PropertyDefinition'
					, 'TSAbstractMethodDefinition'
					, 'TSAbstractPropertyDefinition'
					, 'TSCallSignatureDeclaration'
					, 'TSConstructSignatureDeclaration'
					, 'TSDeclareFunction'
					, 'TSEnumDeclaration'
					, 'TSIndexSignature'
					, 'TSInterfaceDeclaration'
					, 'TSMethodSignature'
					, 'TSModuleDeclaration'
					, 'TSPropertySignature'
					, 'TSTypeAliasDeclaration'
				]
			}]
		}
	})
	, {
		plugins: {
			'jsdoc-exported-arrow': jsdocPlugin
		}
		, rules: {
			'jsdoc-exported-arrow/require-jsdoc': ['error', {
				enableFixer: false
				, publicOnly: {
					ancestorsOnly: false
					, cjs: true
					, esm: true
					, window: false
				}
				, require: exportedArrowRequirements
			}]
		}
	}
	, {
		files: sourceFiles
		, languageOptions: {
			ecmaVersion: 'latest'
			, globals: {
				...globals.nodeBuiltin
			}
			, sourceType: 'module'
		}
	}
	, {
		files: ['**/*.{cjs,cts}']
		, languageOptions: {
			globals: {
				...globals.node
			}
			, sourceType: 'commonjs'
		}
	}
	, {
		files: browserFiles
		, languageOptions: {
			globals: {
				...globals.browser
				, ...globals.worker
			}
		}
	}
	, {
		files: generatedSourceTemplateFiles
		, rules: {
			// These files contain source text for other languages and runtimes.
			'no-useless-escape': 'off'
		}
	}
	, {
		files: ['src/adoption/toolchain-preflight.mjs']
		, rules: {
			// TypeScript validates the richer checked-JavaScript types used by this module.
			'jsdoc/no-undefined-types': 'off'
			, 'jsdoc/valid-types': 'off'
		}
	}
	, {
		files: ['tests/fixtures/**/*.{ts,mts,cts,tsx}', 'integrations/guarantees/**/*.mts', 'demos/lean-topological-sort/dependencies/index.d.ts']
		, languageOptions: { parser: tseslint.parser }
		, plugins: { '@typescript-eslint': tseslint.plugin }
		, rules: typedBindings
	}
	, {
		files: ['integrations/guarantees/consumers/worker.mts']
		, languageOptions: { globals: { self: 'readonly', DedicatedWorkerGlobalScope: 'readonly' } }
	}
	, {
		files: ['site/**/*.{ts,tsx}', 'site/**/*.d.mts', 'demos/**/*.d.mts', 'integrations/vite/*.d.mts', 'tests/fixtures/component-consumer/**/*.{ts,tsx}', 'tests/fixtures/documentation/consumers/**/*.{ts,tsx}', 'tests/fixtures/javascript-{ledger,threaded-host,wasm-callback-io}/*.mts']
		, languageOptions: {
			parser: tseslint.parser
			, globals: { ...globals.browser }
		}
		, plugins: { '@typescript-eslint': tseslint.plugin, 'react-hooks': reactHooks }
		, settings: { jsdoc: { mode: 'typescript' } }
		, rules: {
			...typedBindings
			, 'no-undef': 'off'
			, 'react-hooks/rules-of-hooks': 'error'
			, 'react-hooks/exhaustive-deps': 'error'
			, 'jsdoc/no-undefined-types': 'off'
			, 'jsdoc/require-param': 'off'
			, 'jsdoc/require-jsdoc': ['error', {
				enableFixer: false
				, require: { FunctionDeclaration: true, ClassDeclaration: true }
			}]
		}
	}
];
