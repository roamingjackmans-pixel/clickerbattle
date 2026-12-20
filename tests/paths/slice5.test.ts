import { it } from 'vitest';
import { runSlice } from './matrix';

it('path matrix slice 5', () => runSlice(5, 8, process.env.PATHS_OUT || 'tests/paths/out'));
