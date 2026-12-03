import * as esbuild from 'esbuild';
await esbuild.build({
  entryPoints: ['calc/src/tfaengine.ts'], bundle: true, format: 'iife', globalName: 'TFAEngine', outfile: 'engine.js', minify: true,
  tsconfig: 'calc/tsconfig.json', loader: { '.png': 'empty', '.webp': 'empty', '.svg': 'empty' },
  alias: { axios: './stub.js', 'next/image': './stub.js', 'react': './stub.js', 'localforage': './stub.js' },
  nodePaths: ['node_modules'], logLevel: 'warning', target: 'es2020', define: { 'process.env.NODE_ENV': '"production"', 'process.env': '{}' },
});
