import { it } from 'vitest';
import { runSlice } from './matrix';

it('strategy matrix slice 7', () => runSlice(7, 12, process.env.PATHS_OUT || 'tests/paths/out'));
