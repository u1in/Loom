import { anchor } from './anchor';
import { budget } from './budget';
import { orphanReference } from './orphan-reference';
import { placeholder } from './placeholder';
import type { Check } from '../types';

export const CHECKS: readonly Check[] = [placeholder, budget, orphanReference, anchor];
