/**
 * @jest-environment node
 */
import path from 'path';
import fs from 'fs';
import findCacheDir from 'find-cache-dir';
import webpack from 'webpack';
import { GojiSingletonRuntimeWebpackPlugin } from '../singleton';
import { RUNTIME_FILE_NAME } from '../../constants/paths';

describe('GojiSingletonRuntimeWebpackPlugin', () => {
  // webpack < 5.114.0 follows `output.environment`, later versions always use `var`
  test.each(['var', 'let', 'const'])('replaces `%s __webpack_module_cache__`', async keyword => {
    const outputPath = findCacheDir({ name: `test-singleton-${keyword}`, cwd: __dirname })!;
    const compiler = webpack({
      mode: 'none',
      entry: path.join(__dirname, 'fixtures', 'hoist', 'src', 'sharedTop.ts'),
      output: { path: outputPath },
      optimization: { runtimeChunk: { name: RUNTIME_FILE_NAME } },
      plugins: [
        {
          apply: ({ hooks }) =>
            hooks.thisCompilation.tap('test', compilation => {
              webpack.javascript.JavascriptModulesPlugin.getCompilationHooks(
                compilation,
              ).renderMain.tap(
                'test',
                source =>
                  new webpack.sources.RawSource(
                    source
                      .source()
                      .toString()
                      .replace(/\w+ (?=__webpack_module_cache__ = {};)/, `${keyword} `),
                  ),
              );
            }),
        },
        new GojiSingletonRuntimeWebpackPlugin({
          target: 'wechat',
          nodeEnv: 'production',
          maxDepth: 5,
          minimize: false,
          nohoist: { enable: false, maxPackages: 1 },
        }),
      ],
    });
    await new Promise<void>((resolve, reject) => {
      compiler.run((err, stats) => {
        const error = err ?? stats?.compilation.errors[0];
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
    });
    const source = await fs.promises.readFile(
      path.join(outputPath, `${RUNTIME_FILE_NAME}.js`),
      'utf8',
    );

    expect(source).toMatch(/var __webpack_module_cache__ = \w+\.__gojiWebpackModuleCache;/);
    expect(source).not.toContain('__webpack_module_cache__ = {};');
  });
});
