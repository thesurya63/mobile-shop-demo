import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// Our own text sizes, so they are not mistaken for colours.
const merge = extendTailwindMerge({ extend: { theme: { text: ['emi', 'title', 'name', 'heading', 'body', 'small'] } } })
export const cn = (...classes: ClassValue[]) => merge(clsx(classes))
