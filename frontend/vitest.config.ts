// frontend/vitest.config.ts
// 单测统一入口:
//  - 同时覆盖纯函数 (*.test.ts) 与 React 组件 (*.test.tsx)
//  - 默认 jsdom 环境:组件测试需要 DOM;纯函数测试在 jsdom 下同样可跑(node globals 全保留)。
//    如某测试明确需要 node only,可在文件顶部加 `// @vitest-environment node` 注解覆盖。
//  - resolve.alias @ → src,与 vite.config.ts 一致;不在这里复用 vite.config 是为了避免拉入
//    tailwindcss / proxy / backend-port 探测等只服务 dev/build 的副作用。
//  - **react/react-dom 一律指向 monorepo 根的那一份**:
//    被提升到根的依赖(radix/dnd-kit/react-markdown/lucide/...)在 vitest 里默认外置,
//    其内部 import 'react' 走 Node 原生解析,总会落到根 node_modules。源码若解析到别处的副本
//    (例如某个 workspace 目录下嵌套了一份),就是「两份 React」→ invalid hook call。
//    所以这里把源码里的 react 全部别名到根的那一份,并在加载配置时校验它的大版本:
//    各 workspace 的 react 声明必须一致(目前统一 ^19),否则 npm 会把旧版本提升到根,
//    测试大面积变红却难以定位 —— 不如启动时直接报错说明原因。
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';

const MIN_REACT_MAJOR = 19;
const requireFromRoot = createRequire(new URL('../package.json', import.meta.url));

/** 解析某个包在 monorepo 根的安装目录(统一成正斜杠,与 vite 内部的路径形式一致),并校验 react 的大版本 */
function resolveRootPackage(packageName: string): string {
  const packageJsonPath = requireFromRoot.resolve(`${packageName}/package.json`);
  const { version } = JSON.parse(readFileSync(packageJsonPath, 'utf-8')) as { version: string };
  const majorVersion = Number.parseInt(version, 10);
  if (majorVersion < MIN_REACT_MAJOR) {
    throw new Error(
      `[vitest] monorepo 根的 ${packageName} 是 ${version},单测要求 ${MIN_REACT_MAJOR} 及以上。` +
        '通常是某个 workspace 声明了不同的 react 版本并被 npm 提升到根,或本地 lockfile 还留着旧版本的解析结果;' +
        '请统一各 package.json 的 react / react-dom 声明,再删除 node_modules 后重新 npm install。',
    );
  }
  return dirname(packageJsonPath).replace(/\\/g, '/');
}

const rootReact = resolveRootPackage('react');
const rootReactDOM = resolveRootPackage('react-dom');

export default defineConfig({
  resolve: {
    alias: [
      { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
      // 注意:vite alias 字符串替换 semantics:replacement 是字符串,匹配整体被替换。
      // 用"精确"和"前缀"两条分别覆盖 react 与 react/*,保证 react/jsx-runtime、
      // react/jsx-dev-runtime、react-dom/client、react-dom/cjs/... 都被改写到根的那一份。
      { find: /^react$/, replacement: rootReact },
      { find: /^react\/(.+)$/, replacement: `${rootReact}/$1` },
      { find: /^react-dom$/, replacement: rootReactDOM },
      { find: /^react-dom\/(.+)$/, replacement: `${rootReactDOM}/$1` },
    ],
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    setupFiles: ['./src/test/setup.ts'],
  },
});
