import { it } from 'vitest';
import { runSlice } from './matrix';

it('path matrix slice 7', () => runSlice(7, 8, process.env.PATHS_OUT || 'tests/paths/out'));
