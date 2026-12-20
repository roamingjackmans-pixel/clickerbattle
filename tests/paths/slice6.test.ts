import { it } from 'vitest';
import { runSlice } from './matrix';

it('path matrix slice 6', () => runSlice(6, 8, process.env.PATHS_OUT || 'tests/paths/out'));
