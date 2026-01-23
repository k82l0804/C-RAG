const esbuild = require('esbuild');
const path = require('path');

const production = process.argv.includes('--production');
const watch = process.argv.includes('--watch');

/** @type {import('esbuild').BuildOptions} */
const buildOptions = {
    entryPoints: ['./src/extension.ts'],
    bundle: true,
    outfile: './out/extension.js',
    external: [
        'vscode',  // VS Code API is provided at runtime
    ],
    format: 'cjs',
    platform: 'node',
    target: 'node20',
    sourcemap: !production,
    minify: production,
    treeShaking: true,

    // Handle native modules - LanceDB uses native bindings
    loader: {
        '.node': 'copy',  // Copy .node native modules
    },

    // Resolve paths
    resolveExtensions: ['.ts', '.js', '.json'],

    // Log level
    logLevel: 'info',
};

async function build() {
    try {
        if (watch) {
            const ctx = await esbuild.context(buildOptions);
            await ctx.watch();
            console.log('Watching for changes...');
        } else {
            await esbuild.build(buildOptions);
            console.log('Build complete!');
        }
    } catch (err) {
        console.error('Build failed:', err);
        process.exit(1);
    }
}

build();
