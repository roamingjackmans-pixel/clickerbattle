import { it } from 'vitest';
import { runSlice } from './matrix';

it('path matrix slice 4', () => runSlice(4, 8, process.env.PATHS_OUT || 'tests/paths/out'));
