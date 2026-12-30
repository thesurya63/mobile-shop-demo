import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { loadCatalog } from './catalog.ts'
import { Notice } from './components/Bits.tsx'
import { Button } from './components/ui/button.tsx'
import { firstLanguage, LanguageProvider, useLanguage } from './language.tsx'
import './styles.css'

function NoData() {
  const { text } = useLanguage()
  return (
    <main className="mx-auto max-w-[560px] px-5 py-8">
      <Notice title={text.noData} help={text.noDataHelp}><Button look="strong" onClick={() => location.reload()}>{text.tryAgain}</Button></Notice>
    </main>
  )
}

/** The staff pages come as a separate file, so customers never download them. */
async function page(): Promise<ReactNode> {
  if (/^\/staff(\/|$)/.test(location.pathname)) {
    const { StaffApp } = await import('./staff/StaffApp.tsx')
    return <StaffApp />
  }
  try {
    const [{ App }] = await Promise.all([import('./App.tsx'), loadCatalog()])
    return <App />
  } catch (error) {
    console.warn(error)
    return <NoData />
  }
}

// With the fonts there first, no line of words moves. A slow connection waits a second at most.
const fonts = [document.fonts.load('17px "Anek Latin Variable"', 'Aa1₹')]
if (firstLanguage() === 'te') fonts.push(document.fonts.load('17px "Anek Telugu Variable"', 'త'))
const [content] = await Promise.all([page(), Promise.race([Promise.allSettled(fonts), new Promise((done) => setTimeout(done, 1000))])])

createRoot(document.getElementById('root')!).render(<StrictMode><LanguageProvider>{content}</LanguageProvider></StrictMode>)
