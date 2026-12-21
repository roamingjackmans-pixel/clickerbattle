import { it } from 'vitest';
import { runSlice } from './matrix';

it('strategy matrix slice 9', () => runSlice(9, 12, process.env.PATHS_OUT || 'tests/paths/out'));
