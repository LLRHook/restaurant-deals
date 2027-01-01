import { Script } from 'node:vm';

// Package the three known, local modules into one isolated script. Check
// their syntax during the build. No dynamic loading on a file:// origin.
export function bundleScripts(read) {
  const scripts = ['render.js', 'pickup.js', 'app.js'].map(name =>
    read(name).replace(/^import \{[\s\w,]*\} from '\.\/(?:render|pickup)\.js';\r?$/gm, '')
      .replace(/^export (?=function )/gm, '')
  );
  const source = "(function () {\n'use strict';\n" + scripts.join('\n') + '\n})();';
  new Script(source);
  return source;
}

export function offlinePage(html, read, source = bundleScripts(read)) {
  const icon = 'data:image/svg+xml;base64,' + Buffer.from(read('favicon.svg')).toString('base64');
  let page = html.replaceAll('./favicon.svg', icon)
    .replace('<head>', '<head>\n  <meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; base-uri \'none\'; connect-src \'none\'">')
    .replace(' <a href="./valueledger.html" download>Download the offline directory</a>', '')
    .replace('<script type="module" src="./app.js"></script>',
      () => '<script>\n' + source.replace(/<\/script/gi, '<\\/script') + '\n</script>');
  for (const file of ['styles.css', 'pickup.css']) {
    page = page.replace('<link rel="stylesheet" href="./' + file + '" />',
      () => '<style>\n' + read(file) + '\n</style>');
  }
  if (/<(?:script|link|img)\b[^>]*(?:src|href)="\.\//i.test(page)) {
    throw new Error('A local dependency is missing from the offline page');
  }
  return page;
}
