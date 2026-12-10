import { z } from 'zod';

export const activeFiltersSchema = z.array(z.string());
