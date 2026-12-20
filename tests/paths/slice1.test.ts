import { it } from 'vitest';
import { runSlice } from './matrix';

it('path matrix slice 1', () => runSlice(1, 8, process.env.PATHS_OUT || 'tests/paths/out'));
