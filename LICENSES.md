# Licences

## 21st.dev parts
Each part needs an MIT licence, and its notice goes here.

### Glass Effect, by cult/ui
- Used in `src/components/ui/glass.tsx` and `src/styles.css`, for the selected card and the bottom bar.
- Page: https://21st.dev/@cult-ui/components/glass-effect
- Source: https://github.com/nolly-studio/cult-ui, where it is called "Distorted Glass". The licence was read there on 25 Dec 2026.
- Changed here: it fills any card, the bends are wider and smoother, and a white layer keeps the words easy to read.
- The notice is also served with the site: `public/glass-effect-licence.txt`.

> MIT License
>
> Copyright (c) 2023 Jordan-Gilliam
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

### Hero Carousel, by Crafter UI
- Used in `src/components/Banner.tsx` and `src/styles.css`, for the banner on the home page.
- Page: https://21st.dev/@crafterui/components/hero-carousel. It says "License: mit", read there on 25 Dec 2026.
- No public source with its own licence file was found, so the usual MIT text is used with the maker's name and no year.
- Kept: the drag with a flick, the arrow, Home and End keys, the 0.7 second fade, the slowly growing picture and the rising words.
- Changed here: rebuilt without framer-motion. The row of small pictures and the mouse wheel control were left out, and everything else in the stage 4 brief was added.
- The notice is also served with the site: `public/hero-carousel-licence.txt`.

> MIT License
>
> Copyright (c) Crafter UI
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Fonts
Anek Latin and Anek Telugu. Copyright 2021 The Anek Project Authors (https://github.com/EkType/Anek).
SIL Open Font License 1.1. The full text is served with the site: `public/anek-fonts-licence.txt`.

## Packages in the site
| Package | Licence |
|---|---|
| react, react-dom | MIT |
| radix-ui | MIT |
| tailwindcss, tailwind-merge, clsx | MIT |
| class-variance-authority | Apache-2.0 |
| lucide-react | ISC |
| zod | MIT |

## Packages used only on the server
| Package | Licence |
|---|---|
| @anthropic-ai/sdk | Apache-2.0 |

## Packages used only for building and testing
| Package | Licence |
|---|---|
| wrangler | MIT or Apache-2.0 |
| @cloudflare/vitest-plugin | MIT |

The full licence of each package is in its folder in `node_modules`.

## Photos
From Wikimedia Commons. Each photographer, original and licence is in the table.
Changed by us: cut out, straightened and made smaller. On galaxy-s25 and galaxy-s25-plus the serial numbers on the screen were covered, and on galaxy-s26 some Japanese words. The `-big` files are larger copies of the same photos. Each changed photo in `src/photos/` is under the same licence as its original. The site shows this at `/photos`.

- CC BY-SA 4.0: https://creativecommons.org/licenses/by-sa/4.0/
- CC BY 4.0: https://creativecommons.org/licenses/by/4.0/
- CC BY-SA 3.0: https://creativecommons.org/licenses/by-sa/3.0/
- CC0: https://creativecommons.org/publicdomain/zero/1.0/

| Photo | By | Licence | Original |
|---|---|---|---|
| iphone-15.webp | Kyu3 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:IPhone_15.jpg |
| iphone-16.webp | Padgriffin | CC BY 4.0 | https://commons.wikimedia.org/wiki/File:IPhone_16_Ultramarine_Rear.png |
| iphone-17.webp | Ahmad Ali Karim | CC0 | https://commons.wikimedia.org/wiki/File:Mist_Blue_iPhone_17_(cropped).jpg |
| iphone-18-pro.webp | Olgierd Rudak | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Apple_iPhone_18_Pro_(2026-11-13)_2.jpg |
| iphone-18-pro-max.webp | Kyu3a | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:IPhone_18_Pro_Max_(burgundy_model)_-_1.jpg |
| iphone-duo.webp | 茅野ふたば | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:IPhone_Duo_black.jpg |
| iphone-air.webp | Kyu3a | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:IPhone_Air_(Cloud_White)_-_1.jpg |
| iphone-17e.webp | Kyu3a | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:IPhone_17e_Soft_Pink_Model_-_1.jpg |
| galaxy-s26-ultra.webp | Kyu3a | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Galaxy_S26_Ultra_-_4.jpg |
| galaxy-s26-plus.webp | Kyu3a | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Galaxy_S26_Plus.jpg |
| galaxy-s26.webp | Kyu3a | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Galaxy_S26.jpg |
| galaxy-s26-fe.webp | Mais2015 | CC0 | https://commons.wikimedia.org/wiki/File:Galaxy_S26_FE.jpg |
| galaxy-s25-ultra.webp | Captainmorlypogi1959 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Samsung_Galaxy_S25_Ultra_2025_(2).jpg |
| galaxy-s25-plus.webp | Striker9498 | CC0 | https://commons.wikimedia.org/wiki/File:20250124_%EC%82%BC%EC%84%B1_%EA%B0%A4%EB%9F%AD%EC%8B%9C_s25%2B.jpg |
| galaxy-s25.webp | Striker9498 | CC0 | https://commons.wikimedia.org/wiki/File:20250124_%EC%82%BC%EC%84%B1_%EA%B0%A4%EB%9F%AD%EC%8B%9C_s25.jpg |
| galaxy-s24-ultra.webp | Captainmorlypogi1959 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Samsung_Galaxy_S24_Ultra_2024.jpg |
| galaxy-s24-plus.webp | Ganesh Mohan T | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Samsung_Galaxy_S24%2B_01.jpg |
| galaxy-s24.webp | C.Stadler/Bwag | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Samsung_Galaxy_S24,_Sperrbildschirm.JPG |
| galaxy-s24-fe.webp | Captainmorlypogi1959 | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Samsung_Galaxy_S24_FE_2024_(cropped).jpg |
| galaxy-s23-ultra.webp | PantheraLeo1359531 | CC BY 4.0 | https://commons.wikimedia.org/wiki/File:Samsung_Galaxy_S23_Ultra_(512_GB;_12_GiB_RAM)_%22Phantom_Black%22_20240217_HOF07519-HDR_RAW-Export_000571.png |
| galaxy-s22-ultra.webp | Striker9498 | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:20220210_%EC%82%BC%EC%84%B1_%EA%B0%A4%EB%9F%AD%EC%8B%9Cs22_%EC%9A%B8%ED%8A%B8%EB%9D%BC_(cropped).jpg |
| galaxy-s22-plus.webp | Striker9498 | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:20220210_%EC%82%BC%EC%84%B1_%EA%B0%A4%EB%9F%AD%EC%8B%9C_S22%2B.jpg |
| galaxy-s22.webp | Striker9498 | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:20220210_%EC%82%BC%EC%84%B1_%EA%B0%A4%EB%9F%AD%EC%8B%9Cs22.jpg |
