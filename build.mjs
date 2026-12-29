import * as esbuild from 'esbuild';
await esbuild.build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'es2020', outfile: 'www/game.js', legalComments: 'eof',
  nodePaths: process.env.NODE_PATH ? [process.env.NODE_PATH] : [], alias: process.env.THREE_DIR ? { three: process.env.THREE_DIR } : {} });
console.log('www/game.js pronto');
