/**
 * @jest-environment node
 */
import path from 'path';
import fs from 'fs';
import globby from 'globby';
import findCacheDir from 'find-cache-dir';
import webpack from 'webpack';

jest.setTimeout(60 * 1000);
// use source code
jest.mock('@goji/webpack-plugin', () => jest.requireActual('../../index.ts'));

describe('hoist', () => {
  test('full project', async () => {
    const basedir = path.join(__dirname, 'fixtures', 'hoist');
    const outputPath = findCacheDir({
      name: `test-nohoist`,
      cwd: __dirname,
    })!;
    expect(outputPath).toBeDefined();
    // eslint-disable-next-line import/no-extraneous-dependencies, global-require
    const { getWebpackConfig } = require('@goji/cli/dist/cjs/config/webpack.config');
    // eslint-disable-next-line import/no-extraneous-dependencies, global-require
    const babelConfig = require('@goji/cli/dist/cjs/config/babel.config');
    const webpackConfig = getWebpackConfig({
      basedir,
      outputPath,
      target: 'wechat',
      nodeEnv: 'production',
      babelConfig,
      nohoist: {
        enable: true,
        maxPackages: Infinity,
      },
      cssUnit: 'to-px',
    });
    const compiler = webpack(webpackConfig);
    await new Promise<webpack.Stats | undefined>((resolve, reject) => {
      compiler.run((err, stats) => {
        if (err) {
          reject(err);
          return;
        }
        if (stats?.hasErrors()) {
          reject(new Error(stats.compilation.errors[0].toString()));
          return;
        }
        resolve(stats);
      });
    });
    await new Promise<undefined>(resolve => {
      compiler.close(() => resolve(undefined));
    });
    // checks
    const findAllFiles = async (content: string) => {
      const found: Array<string> = [];
      // eslint-disable-next-line no-restricted-syntax
      for (const file of await globby('**/*.js', { cwd: outputPath })) {
        // eslint-disable-next-line no-await-in-loop
        const source = await fs.promises.readFile(path.join(outputPath, file), 'utf8');
        if (source.includes(content)) {
          found.push(file);
        }
      }
      return found.sort();
    };

    // internal
    expect(await findAllFiles('this is internalA')).toEqual([
      path.posix.join('packageA', '_goji_commons.js'),
    ]);

    // independent should works
    expect(await findAllFiles('this is sharedTop')).toEqual([
      path.posix.join('_goji_commons.js'),
      path.posix.join('packageIndependent', '_goji_commons.js'),
    ]);

    // can nohoist
    expect(await findAllFiles('this is sharedA')).toEqual([
      path.posix.join(
        'packageA',
        '_goji_nohoist_ff2643de53ea9d153b61aebfbc33bf898fc70525cd1a310d1b77e91f2e3c7ebd.js',
      ),
      path.posix.join(
        'packageB',
        '_goji_nohoist_ff2643de53ea9d153b61aebfbc33bf898fc70525cd1a310d1b77e91f2e3c7ebd.js',
      ),
    ]);

    // nohoist can work with independent
    expect(await findAllFiles('this is sharedB')).toEqual([
      path.posix.join(
        'packageA',
        '_goji_nohoist_422804a4264f180279c5d813fe9ea6b0a1040c3908aa7da7ff5339f69063411f.js',
      ),
      path.posix.join(
        'packageB',
        '_goji_nohoist_422804a4264f180279c5d813fe9ea6b0a1040c3908aa7da7ff5339f69063411f.js',
      ),
      path.posix.join(
        'packageIndependent',
        '_goji_nohoist_422804a4264f180279c5d813fe9ea6b0a1040c3908aa7da7ff5339f69063411f.js',
      ),
    ]);
  });
});
