import { it } from 'vitest';
import { runSlice } from './matrix';

it('strategy matrix slice 5', () => runSlice(5, 12, process.env.PATHS_OUT || 'tests/paths/out'));
