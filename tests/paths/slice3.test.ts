import { it } from 'vitest';
import { runSlice } from './matrix';

it('path matrix slice 3', () => runSlice(3, 8, process.env.PATHS_OUT || 'tests/paths/out'));
