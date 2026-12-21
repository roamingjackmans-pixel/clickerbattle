import { it } from 'vitest';
import { runSlice } from './matrix';

it('strategy matrix slice 1', () => runSlice(1, 12, process.env.PATHS_OUT || 'tests/paths/out'));
