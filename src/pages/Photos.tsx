import { catalog } from '../catalog.ts'
import { useLanguage } from '../language.tsx'
import { creditOf } from '../photos/index.ts'
import { Link } from '../router.tsx'

const link = 'inline-flex min-h-12 min-w-12 items-center underline underline-offset-4'

/** Who took each free photo, and its licence. */
export function Photos() {
  const { text } = useLanguage()
  return (
    <div className="grid max-w-[70ch] gap-6 pt-6">
      <h1>{text.photos.title}</h1>
      <p>{text.photos.help}</p>
      <ul className="grid gap-4">
        {catalog.products.map((product) => {
          const photo = creditOf(product)
          return photo && (
            <li key={product.id} className="flex items-center gap-4 rounded-card border border-quiet/30 p-4">
              <img src={photo.src} alt="" loading="lazy" className="h-28 w-14 shrink-0 object-contain" />
              <div className="min-w-0">
                <h2 className="text-name font-bold">{product.name}</h2>
                <p>{text.photos.by(photo.by)}</p>
                <p className="flex flex-wrap gap-x-5">
                  <a className={link} href={photo.page} target="_blank" rel="noreferrer" aria-label={`${text.photos.original}: ${photo.title}`}>{text.photos.original}</a>
                  <a className={link} href={photo.licenceLink} target="_blank" rel="noreferrer" aria-label={`${photo.licence}: ${photo.title}`}>{photo.licence}</a>
                </p>
              </div>
            </li>
          )
        })}
      </ul>
      <p><Link href="/" className="press inline-flex min-h-12 items-center rounded-card bg-ink px-5 font-medium text-white">{text.seeAll}</Link></p>
    </div>
  )
}
