import { it } from 'vitest';
import { runSlice } from './matrix';

it('strategy matrix slice 0', () => runSlice(0, 12, process.env.PATHS_OUT || 'tests/paths/out'));
