import { languages } from '@codemirror/language-data';
import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import python from 'highlight.js/lib/languages/python';
import bash from 'highlight.js/lib/languages/bash';
import json from 'highlight.js/lib/languages/json';
import css from 'highlight.js/lib/languages/css';
import xml from 'highlight.js/lib/languages/xml';
import sql from 'highlight.js/lib/languages/sql';
import yaml from 'highlight.js/lib/languages/yaml';
import rust from 'highlight.js/lib/languages/rust';
import type { QmxModule } from '../kernel/types';

hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('js', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('ts', typescript);
hljs.registerLanguage('python', python);
hljs.registerLanguage('py', python);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('sh', bash);
hljs.registerLanguage('json', json);
hljs.registerLanguage('css', css);
hljs.registerLanguage('html', xml);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('yaml', yaml);
hljs.registerLanguage('yml', yaml);
hljs.registerLanguage('rust', rust);
hljs.registerLanguage('rs', rust);

const codeHighlightModule: QmxModule = {
  manifest: {
    id: 'code-highlight',
    name: '多语言代码高亮',
    version: '1.0.0',
    author: 'Qmarkdownx Core',
    description: '按需加载多语言语法解析器，为编辑器围栏代码块与阅读模式提供精准语法高亮。',
    category: 'syntax',
    weightHint: '懒加载 language-data + hljs'
  },
  setup(ctx) {
    ctx.registerMarkdownLanguages(async () => languages);
    ctx.registerReaderHooks({
      highlightCode(code, lang) {
        if (lang && hljs.getLanguage(lang)) {
          return hljs.highlight(code, { language: lang }).value;
        }
        return null;
      }
    });
  }
};

export default codeHighlightModule;
