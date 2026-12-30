import type { Product } from '../../lib/schema.ts'
import galaxyS22 from './galaxy-s22.webp'
import galaxyS22Plus from './galaxy-s22-plus.webp'
import galaxyS22Ultra from './galaxy-s22-ultra.webp'
import galaxyS23Ultra from './galaxy-s23-ultra.webp'
import galaxyS24 from './galaxy-s24.webp'
import galaxyS24Fe from './galaxy-s24-fe.webp'
import galaxyS24Plus from './galaxy-s24-plus.webp'
import galaxyS24Ultra from './galaxy-s24-ultra.webp'
import galaxyS25 from './galaxy-s25.webp'
import galaxyS25Plus from './galaxy-s25-plus.webp'
import galaxyS25Ultra from './galaxy-s25-ultra.webp'
import galaxyS26 from './galaxy-s26.webp'
import galaxyS26Fe from './galaxy-s26-fe.webp'
import galaxyS26Plus from './galaxy-s26-plus.webp'
import galaxyS26Big from './galaxy-s26-big.webp'
import galaxyS26Ultra from './galaxy-s26-ultra.webp'
import iphone15 from './iphone-15.webp'
import iphone16 from './iphone-16.webp'
import iphone17 from './iphone-17.webp'
import iphone18Pro from './iphone-18-pro.webp'
import iphone18ProMax from './iphone-18-pro-max.webp'
import iphoneDuo from './iphone-duo.webp'
import iphone17Big from './iphone-17-big.webp'
import iphone17e from './iphone-17e.webp'
import iphoneAir from './iphone-air.webp'

/**
 * Photos with a free licence that allows business use. Each one was checked by eye: the right model, and really the photographer's own work.
 * The licence asks for the name, the link and what was changed, so a photo is never shown without its credit.
 */
export type FreePhoto = { src: string; title: string; by: string; page: string; licence: string; licenceLink: string }

const bySa4 = { licence: 'CC BY-SA 4.0', licenceLink: 'https://creativecommons.org/licenses/by-sa/4.0/' }
const by4 = { licence: 'CC BY 4.0', licenceLink: 'https://creativecommons.org/licenses/by/4.0/' }
const bySa3 = { licence: 'CC BY-SA 3.0', licenceLink: 'https://creativecommons.org/licenses/by-sa/3.0/' }
const cc0 = { licence: 'CC0', licenceLink: 'https://creativecommons.org/publicdomain/zero/1.0/' }
export const freePhotos: Record<string, FreePhoto> = {
  'iphone-15': { src: iphone15, title: 'IPhone 15', by: 'Kyu3', page: 'https://commons.wikimedia.org/wiki/File:IPhone_15.jpg', ...bySa4 },
  'iphone-16': { src: iphone16, title: 'IPhone 16 Ultramarine Rear', by: 'Padgriffin', page: 'https://commons.wikimedia.org/wiki/File:IPhone_16_Ultramarine_Rear.png', ...by4 },
  'iphone-17': { src: iphone17, title: 'Mist Blue iPhone 17 (cropped)', by: 'Ahmad Ali Karim', page: 'https://commons.wikimedia.org/wiki/File:Mist_Blue_iPhone_17_(cropped).jpg', ...cc0 },
  'iphone-18-pro': { src: iphone18Pro, title: 'Apple iPhone 18 Pro (2026-11-13) 2', by: 'Olgierd Rudak', page: 'https://commons.wikimedia.org/wiki/File:Apple_iPhone_18_Pro_(2026-11-13)_2.jpg', ...bySa4 },
  'iphone-18-pro-max': { src: iphone18ProMax, title: 'IPhone 18 Pro Max (burgundy model) - 1', by: 'Kyu3a', page: 'https://commons.wikimedia.org/wiki/File:IPhone_18_Pro_Max_(burgundy_model)_-_1.jpg', ...bySa4 },
  'iphone-duo': { src: iphoneDuo, title: 'IPhone Duo black', by: '茅野ふたば', page: 'https://commons.wikimedia.org/wiki/File:IPhone_Duo_black.jpg', ...bySa4 },
  'iphone-air': { src: iphoneAir, title: 'IPhone Air (Cloud White) - 1', by: 'Kyu3a', page: 'https://commons.wikimedia.org/wiki/File:IPhone_Air_(Cloud_White)_-_1.jpg', ...bySa4 },
  'iphone-17e': { src: iphone17e, title: 'IPhone 17e Soft Pink Model - 1', by: 'Kyu3a', page: 'https://commons.wikimedia.org/wiki/File:IPhone_17e_Soft_Pink_Model_-_1.jpg', ...bySa4 },
  'galaxy-s26-ultra': { src: galaxyS26Ultra, title: 'Galaxy S26 Ultra - 4', by: 'Kyu3a', page: 'https://commons.wikimedia.org/wiki/File:Galaxy_S26_Ultra_-_4.jpg', ...bySa4 },
  'galaxy-s26-plus': { src: galaxyS26Plus, title: 'Galaxy S26 Plus', by: 'Kyu3a', page: 'https://commons.wikimedia.org/wiki/File:Galaxy_S26_Plus.jpg', ...bySa4 },
  'galaxy-s26': { src: galaxyS26, title: 'Galaxy S26', by: 'Kyu3a', page: 'https://commons.wikimedia.org/wiki/File:Galaxy_S26.jpg', ...bySa4 },
  'galaxy-s26-fe': { src: galaxyS26Fe, title: 'Galaxy S26 FE', by: 'Mais2015', page: 'https://commons.wikimedia.org/wiki/File:Galaxy_S26_FE.jpg', ...cc0 },
  'galaxy-s25-ultra': { src: galaxyS25Ultra, title: 'Samsung Galaxy S25 Ultra 2025 (2)', by: 'Captainmorlypogi1959', page: 'https://commons.wikimedia.org/wiki/File:Samsung_Galaxy_S25_Ultra_2025_(2).jpg', ...bySa4 },
  'galaxy-s25-plus': { src: galaxyS25Plus, title: '20250124 삼성 갤럭시 s25+', by: 'Striker9498', page: 'https://commons.wikimedia.org/wiki/File:20250124_%EC%82%BC%EC%84%B1_%EA%B0%A4%EB%9F%AD%EC%8B%9C_s25%2B.jpg', ...cc0 },
  'galaxy-s25': { src: galaxyS25, title: '20250124 삼성 갤럭시 s25', by: 'Striker9498', page: 'https://commons.wikimedia.org/wiki/File:20250124_%EC%82%BC%EC%84%B1_%EA%B0%A4%EB%9F%AD%EC%8B%9C_s25.jpg', ...cc0 },
  'galaxy-s24-ultra': { src: galaxyS24Ultra, title: 'Samsung Galaxy S24 Ultra 2024', by: 'Captainmorlypogi1959', page: 'https://commons.wikimedia.org/wiki/File:Samsung_Galaxy_S24_Ultra_2024.jpg', ...bySa4 },
  'galaxy-s24-plus': { src: galaxyS24Plus, title: 'Samsung Galaxy S24+ 01', by: 'Ganesh Mohan T', page: 'https://commons.wikimedia.org/wiki/File:Samsung_Galaxy_S24%2B_01.jpg', ...bySa4 },
  'galaxy-s24': { src: galaxyS24, title: 'Samsung Galaxy S24, Sperrbildschirm', by: 'C.Stadler/Bwag', page: 'https://commons.wikimedia.org/wiki/File:Samsung_Galaxy_S24,_Sperrbildschirm.JPG', ...bySa4 },
  'galaxy-s24-fe': { src: galaxyS24Fe, title: 'Samsung Galaxy S24 FE 2024 (cropped)', by: 'Captainmorlypogi1959', page: 'https://commons.wikimedia.org/wiki/File:Samsung_Galaxy_S24_FE_2024_(cropped).jpg', ...bySa4 },
  'galaxy-s23-ultra': { src: galaxyS23Ultra, title: 'Samsung Galaxy S23 Ultra (512 GB; 12 GiB RAM) "Phantom Black" 20240217 HOF07519-HDR RAW-Export 000571', by: 'PantheraLeo1359531', page: 'https://commons.wikimedia.org/wiki/File:Samsung_Galaxy_S23_Ultra_(512_GB;_12_GiB_RAM)_%22Phantom_Black%22_20240217_HOF07519-HDR_RAW-Export_000571.png', ...by4 },
  'galaxy-s22-ultra': { src: galaxyS22Ultra, title: '20220210 삼성 갤럭시s22 울트라 (cropped)', by: 'Striker9498', page: 'https://commons.wikimedia.org/wiki/File:20220210_%EC%82%BC%EC%84%B1_%EA%B0%A4%EB%9F%AD%EC%8B%9Cs22_%EC%9A%B8%ED%8A%B8%EB%9D%BC_(cropped).jpg', ...bySa3 },
  'galaxy-s22-plus': { src: galaxyS22Plus, title: '20220210 삼성 갤럭시 S22+', by: 'Striker9498', page: 'https://commons.wikimedia.org/wiki/File:20220210_%EC%82%BC%EC%84%B1_%EA%B0%A4%EB%9F%AD%EC%8B%9C_S22%2B.jpg', ...bySa3 },
  'galaxy-s22': { src: galaxyS22, title: '20220210 삼성 갤럭시s22', by: 'Striker9498', page: 'https://commons.wikimedia.org/wiki/File:20220210_%EC%82%BC%EC%84%B1_%EA%B0%A4%EB%9F%AD%EC%8B%9Cs22.jpg', ...bySa3 },
}

/** The shop's own photo first, then a free one. Null means the drawing. */
export const photoOf = (product: Product): string | null => product.photo ?? freePhotos[product.id]?.src ?? null
/** Sharper copies of the same photos for the banner, where a phone is drawn very large. */
const big: Record<string, string> = { 'iphone-17': iphone17Big, 'galaxy-s26': galaxyS26Big }
export const bigPhotoOf = (product: Product): string | null => product.photo ?? big[product.id] ?? photoOf(product)
/** Only when the free photo is the one on screen. */
export const creditOf = (product: Product): FreePhoto | null => (product.photo ? null : (freePhotos[product.id] ?? null))
