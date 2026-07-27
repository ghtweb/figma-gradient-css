# Gradient CSS — Figma Dev Mode плагин

Codegen-плагин для **Figma Dev Mode**, который отдаёт корректный CSS градиентов
прямо в панели Inspect. Читает сырые данные заливки/обводки ноды
(`gradientStops` + `gradientTransform`) и генерирует точный CSS, вместо
багованного нативного экспорта Figma.

## Зачем

Нативный экспорт градиентов в Figma Dev Mode неточен: угол linear'а и позиции
стопов пересчитаны неверно на неквадратных боксах, а повёрнутые/скошенные radial
подгоняются криво. Пример багованного вывода Figma:

```css
background: radial-gradient(122.29% 83.54% at 99.89% 100%, #1EDB73 0%, rgba(26, 30, 47, 0.00) 100%), #1A1E2F;
```

Плагин считает геометрию сам и рендерит `linear`/`radial` как **inline SVG**
(`gradientTransform` = матрица Figma), поэтому поворот и скос сохраняются
пиксель-в-пиксель.

## Что делает

- **linear / radial → inline SVG data-URI.** SVG нативно хранит аффинную матрицу
  градиента, поэтому результат точный на любом соотношении сторон, без
  приближений и предупреждений о повороте.
- **angular (conic) / diamond → CSS-приближение** + warning (SVG их не умеет).
- **Стек нескольких заливок** в один `background` (реверс порядка Figma, нижний
  solid → трейлинг `background-color`).
- **Прозрачные fade как в Figma.** Между стопами, где меняются и цвет, и alpha,
  вставляются промежуточные стопы по прямой (straight-alpha) интерполяции —
  иначе premultiplied-интерполяция CSS прячет полутон (напр. синий → прозрачный
  фиолетовый показал бы только синий).
- **Градиентная рамка со скруглением** — совмещённый блок fill + border
  (`padding-box`/`border-box`) и самостоятельный сниппет рамки (mask).
- **Солид-обводка** → обычный `border`, `border-radius` из `cornerRadius`.
- **Градиент по тексту** → `background-clip: text`.
- **Сырой JSON-дамп** градиента — для передачи ИИ.
- **Нативный Figma CSS** отдельным блоком (`getCSSAsync`) — чтобы не терять
  layout/шрифт/тени, которые плагин перекрывает как источник codegen.

## Установка и импорт в Figma

```bash
git clone <repo-url> figma-gradient-css
cd figma-gradient-css
npm install
npm run build   # создаёт code.js (уже закоммичен, но так можно пересобрать)
```

В Figma-десктопе: **Plugins → Development → Import plugin from manifest…** →
выбрать `manifest.json` из каталога.

> `manifest.json` содержит `id` для локальной разработки. При публикации в Figma
> Community id назначается автоматически.

## Использование

1. Переключиться в **Dev Mode**.
2. В панели **Inspect** в секции кода выбрать источником codegen «**Gradient CSS**»
   (дропдаун в шапке секции).
3. Выбрать ноду с градиентом — плагин отдаст блоки CSS.

Codegen-плагин заменяет нативную секцию кода (виден один источник за раз).
Чтобы вернуть родной Figma-CSS — переключить дропдаун обратно на «CSS», либо
смотреть блок «Figma CSS», который плагин отдаёт последним.

### Режим Compose (сборка из поддерева)

В шестерёнке настроек плагина (в шапке codegen-секции) есть тоггл **«Источник»**:

- **Одна нода** (по умолчанию) — плагин читает только выбранную ноду.
- **Всё поддерево (compose)** — плагин обходит поддерево выбранной ноды и собирает
  один стиль: все заливки → стек `background`, обводка самого крупного слоя → border.
  Скругление углов задаёт элемент — плагин `border-radius` не навязывает.

Полезно, когда дизайнер разложил фон и рамку на **разные** слои. Рабочий процесс:
скопировать карточку, удалить лишние слои (иконки, текст, кнопки), оставить только
слои фона и рамки, выбрать родителя в режиме Compose.

## Блоки вывода

| Блок | Когда | Что |
|------|-------|-----|
| `CSS (fill + border)` | есть градиент-обводка | карточка целиком одним элементом (padding-box/border-box) |
| `CSS` / `CSS (fill)` | есть градиент-заливка | заливка (+ `border`/`border-radius` при солид-обводке, `background-clip:text` для TEXT) |
| `Gradient border` | есть градиент-обводка | самостоятельная градиентная рамка (mask, прозрачный центр, скругление) |
| `Figma raw` | есть градиент | сырой JSON заливок/обводок (`gradientStops` + `gradientTransform`) |
| `CSS (composed)` | режим Compose | один стиль, собранный из всего поддерева (fills-стек + border крупнейшего слоя) |
| `Figma CSS` | всегда | нативный CSS ноды от Figma (`getCSSAsync`) — layout/шрифт/тени/радиус |

## Ограничения

- **angular (conic) / diamond** — SVG не поддерживает, отдаётся CSS-приближение
  (`conic-gradient` / `radial-gradient`) + warning.
- **strokeAlign CENTER/OUTSIDE** — CSS рисует границу внутрь (`box-sizing:
  border-box`); смещение наружу не передаётся точно, выводится warning.
- **Самостоятельная рамка** использует `mask-composite` (для Safari нужен
  `-webkit-mask-composite: xor`) — поддержка во всех современных браузерах.
- Вырожденные ноды (`w=0`/`h=0`) — CSS не считается, отдаётся сырьё + warning.

## Разработка

```bash
npm run watch      # esbuild в режиме наблюдения (пересобирает code.js)
npm test           # vitest: юнит-тесты чистого ядра
npm run typecheck  # tsc --noEmit
npm run build      # разовая сборка code.js
```

Ядро (`src/gradient/*`) — чистые функции без зависимостей от Figma API, покрыты
тестами. Слой `src/figma/*` + `src/code.ts` читает ноду и регистрирует
codegen-хендлер.

## Структура

```
src/
  code.ts              # entry: figma.codegen.on("generate")
  figma/readNode.ts    # SceneNode → plain-объекты + сырой дамп
  gradient/
    types.ts
    matrix.ts          # инверсия/применение аффинной 2×3
    color.ts           # RGBA → #hex | rgba()
    stops.ts           # expandStops (straight-alpha fade)
    svg.ts             # linear/radial → inline SVG data-URI
    linear.ts radial.ts angular.ts diamond.ts
    paintToCss.ts      # диспатч по типу
    nodeToCss.ts       # стек заливок, combined, рамка, солид-border
test/                  # vitest
docs/                  # дизайн-спека и план реализации
manifest.json
code.js                # артефакт сборки (коммитится для быстрого импорта)
```

## Лицензия

Copyright (C) 2026 Ivan Pletnev

**GNU GPL-3.0-or-later** — см. [LICENSE](LICENSE). Copyleft: если распространяешь
форк или изменённую версию, обязан открыть исходник под GPL. Использование без
распространения — без обязательств. Гарантий нет.
