// NestJS 12 and a few other packages ship only ES modules, which Jest can
// `require` only on Node 24.9+. This turns them into CommonJS for the tests.
// The MongoDB driver is CommonJS but loads `os` with `import()`, which fails in
// Jest too. The packages are listed in `transformIgnorePatterns` in package.json.
const crypto = require('crypto');
const swc = require('@swc/core');

const OPTIONS = {
    swcrc: false,
    configFile: false,
    jsc: {
        parser: { syntax: 'ecmascript' },
        target: 'es2022',
        keepClassNames: true,
    },
    module: { type: 'commonjs', ignoreDynamic: false },
    sourceMaps: 'inline',
};

module.exports = {
    process(source, filename) {
        return swc.transformSync(source, { ...OPTIONS, filename });
    },
    getCacheKey(source, filename) {
        return crypto
            .createHash('sha256')
            .update([source, filename, swc.version, JSON.stringify(OPTIONS)].join('\0'))
            .digest('hex');
    },
};
