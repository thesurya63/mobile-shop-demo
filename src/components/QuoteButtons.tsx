import { MessageCircle, Volume2 } from 'lucide-react'
import { cn } from '@/lib'
import { whatsappLink } from '../../lib/quote.ts'
import { catalog } from '../catalog.ts'
import { useLanguage } from '../language.tsx'
import { ShopCall } from './ShopCall.tsx'
import { Button, buttonStyle } from './ui/button.tsx'

/** Sends nothing itself: it opens WhatsApp with the message filled in, and the customer presses send. */
export function QuoteButtons({ message, onSend }: { message: string | null; onSend: () => void }) {
  const { text } = useLanguage()
  const { shop } = catalog
  const canSend = shop.whatsapp !== null && message !== null
  return (
    <div className="grid gap-3">
      {canSend ? (
        <div className="grid gap-2">
          <a href={whatsappLink(shop.whatsapp!, message)} target="_blank" rel="noopener noreferrer" onClick={onSend} onAuxClick={(e) => e.button === 1 && onSend()} className={cn(buttonStyle({ look: 'strong' }), 'min-h-14 text-center')}>
            <MessageCircle className="size-5 shrink-0" aria-hidden="true" />{text.sendQuote}
          </a>
          <p className="text-small text-quiet">{text.sharesNumber} {text.savesQuote}</p>
        </div>
      ) : <ShopCall />}
      {message && <Button disabled look="outline"><Volume2 className="size-5" aria-hidden="true" />{text.listen}. {text.notYet}</Button>}
    </div>
  )
}
