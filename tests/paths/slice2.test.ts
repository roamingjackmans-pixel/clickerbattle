import { it } from 'vitest';
import { runSlice } from './matrix';

it('path matrix slice 2', () => runSlice(2, 8, process.env.PATHS_OUT || 'tests/paths/out'));
