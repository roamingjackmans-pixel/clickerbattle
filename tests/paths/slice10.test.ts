import { it } from 'vitest';
import { runSlice } from './matrix';

it('strategy matrix slice 10', () => runSlice(10, 12, process.env.PATHS_OUT || 'tests/paths/out'));
