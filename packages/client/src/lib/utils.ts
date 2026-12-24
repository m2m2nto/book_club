import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export const sameItems = (a: number[], b: number[]) =>
  a.length === b.length && a.every((item) => b.includes(item));
