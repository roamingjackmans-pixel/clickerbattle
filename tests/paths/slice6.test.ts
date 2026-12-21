import { it } from 'vitest';
import { runSlice } from './matrix';

it('strategy matrix slice 6', () => runSlice(6, 12, process.env.PATHS_OUT || 'tests/paths/out'));
