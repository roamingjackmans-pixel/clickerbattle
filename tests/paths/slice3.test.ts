import { it } from 'vitest';
import { runSlice } from './matrix';

it('strategy matrix slice 3', () => runSlice(3, 12, process.env.PATHS_OUT || 'tests/paths/out'));
