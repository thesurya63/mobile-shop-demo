import { cva, type VariantProps } from 'class-variance-authority'
import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib'

export const buttonStyle = cva(
  'inline-flex min-h-12 min-w-12 items-center justify-center gap-2 press rounded-card px-5 font-medium',
  {
    variants: {
      look: {
        strong: 'bg-ink text-white hover:bg-quiet',
        outline: 'border border-quiet bg-white text-quiet',
        pale: 'bg-pale text-ink hover:underline underline-offset-4',
      },
    },
    defaultVariants: { look: 'pale' },
  },
)

export function Button({ className, look, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonStyle>) {
  return <button type="button" className={cn(buttonStyle({ look }), className)} {...props} />
}
