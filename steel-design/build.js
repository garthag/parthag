/* Builds dist/SteelDesigner.html – a single self-contained file (all CSS & JS
 * inlined) that runs offline by double-click on any PC. Usage: node build.js
 */
'use strict';
var fs = require('fs'), path = require('path');
var dir = __dirname, html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, function (m, f) { return '<style>\n' + fs.readFileSync(path.join(dir, f), 'utf8') + '\n</style>'; });
html = html.replace(/<script src="([^"]+)"><\/script>/g, function (m, f) { return '<script>\n' + fs.readFileSync(path.join(dir, f), 'utf8').replace(/<\/script/gi, '<\\/script') + '\n</script>'; });
var stamp = new Date().toISOString().slice(0, 10);
html = html.replace('<title>', '<!-- IS Steel Designer – single-file build ' + stamp + ' -->\n<title>');
fs.mkdirSync(path.join(dir, 'dist'), { recursive: true });
fs.writeFileSync(path.join(dir, 'dist', 'SteelDesigner.html'), html);
console.log('dist/SteelDesigner.html', Math.round(html.length / 1024) + ' KB');
