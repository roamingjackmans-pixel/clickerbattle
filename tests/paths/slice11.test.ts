import { it } from 'vitest';
import { runSlice } from './matrix';

it('strategy matrix slice 11', () => runSlice(11, 12, process.env.PATHS_OUT || 'tests/paths/out'));
