/**
 * Mandy Ligera (src/main/lite.ts): `pnpm --filter @chord/desktop package:ligera`. Everything Mandy's own package has, under
 * another identity, so both can be on one computer; and as a folder to unpack, for a server where you can't install.
 */
import type { Configuration } from 'electron-builder';
import base from './electron-builder.config';
import { LITE_APP_ID, LITE_NAME } from './src/main/lite-name';

const config: Configuration = {
  ...base,
  appId: LITE_APP_ID,
  productName: LITE_NAME,
  extraMetadata: { ...(base.extraMetadata as object), name: 'mandy-ligera', desktopName: `${LITE_APP_ID}.desktop` },
  directories: { ...base.directories, output: 'release-ligera' },
  artifactName: 'Mandy-Ligera-${version}-${os}-${arch}.${ext}',
  // It never looks for updates: Mandy's own would replace it.
  publish: null,
  linux: {
    ...base.linux,
    target: ['tar.gz'],
    executableName: 'mandy-ligera',
    // Not a browser to open other apps' links with: they'd go outside a profile.
    mimeTypes: [],
    extraFiles: [
      { from: 'build/linux/instalar-ligera.sh', to: 'instalar.sh' },
      { from: 'build/antidetect/512x512.png', to: 'mandy-ligera.png' },
    ],
  },
};

export default config;
