import { it } from 'vitest';
import { runSlice } from './matrix';

it('strategy matrix slice 8', () => runSlice(8, 12, process.env.PATHS_OUT || 'tests/paths/out'));
