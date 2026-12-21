import { it } from 'vitest';
import { runSlice } from './matrix';

it('strategy matrix slice 4', () => runSlice(4, 12, process.env.PATHS_OUT || 'tests/paths/out'));
