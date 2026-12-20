import { it } from 'vitest';
import { runSlice } from './matrix';

it('path matrix slice 0', () => runSlice(0, 8, process.env.PATHS_OUT || 'tests/paths/out'));
