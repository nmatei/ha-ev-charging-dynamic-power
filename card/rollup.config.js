import resolve from '@rollup/plugin-node-resolve';
import terser from '@rollup/plugin-terser';
import typescript from '@rollup/plugin-typescript';

// The built card is committed inside the integration, which serves it to the
// Home Assistant frontend; users install a single thing.
export default {
  input: 'src/ev-charging-plan-card.ts',
  output: {
    file: '../custom_components/ev_charging_dynamic_power/frontend/ev-charging-plan-card.js',
    format: 'es',
  },
  plugins: [
    resolve(),
    typescript({ noEmit: false, allowImportingTsExtensions: false, include: ['src/**/*'] }),
    terser({ format: { comments: false } }),
  ],
};
