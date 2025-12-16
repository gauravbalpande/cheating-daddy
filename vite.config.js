const path = require('path');
const react = require('@vitejs/plugin-react');

module.exports = {
    root: path.resolve(__dirname, 'src/renderer'),
    base: './',
    plugins: [react()],
    build: {
        outDir: path.resolve(__dirname, 'src/renderer-dist'),
        emptyOutDir: true,
    },
    resolve: {
        alias: {
            '@': path.resolve(__dirname, 'src'),
        },
    },
    server: {
        port: 5173,
        strictPort: true,
    },
};


