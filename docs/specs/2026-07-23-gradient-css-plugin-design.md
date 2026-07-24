# Figma Dev Mode плагин «Gradient CSS» — дизайн

Дата: 2026-07-23

## Проблема

Figma Dev Mode экспортирует CSS градиентов с потерями: угол linear'а и позиции
стопов пересчитаны неверно на неквадратных боксах, radial/diamond подгоняются
криво. Пример багованного вывода (radial, угловой глоу):

```
background: radial-gradient(122.29% 83.54% at 99.89% 100%, #1EDB73 0%, rgba(26, 30, 47, 0.00) 100%), #1A1E2F;
```

## Цель

Плагин для Figma **Dev Mode** (codegen), который читает сырые данные заливки
ноды (`gradientStops` + `gradientTransform`) и генерирует корректный CSS прямо
в панели Inspect, рядом с багованным экспортом. Плюс отдельный блок с сырым
представлением градиента (как хранит Figma) для передачи ИИ.

## Решения (зафиксировано на брейншторме)

- Тип: Dev Mode плагин, интеграция через **codegen** (`capabilities: ["codegen"]`),
  без своего iframe-UI. Нативная кнопка Copy на каждом блоке.
- Стратегия непредставимых кейсов: **best-effort CSS + warning** (повёрнутый/скошенный
  эллипс, diamond).
- Охват: одиночный fill-градиент, **стек нескольких fills** в один `background`,
  учёт opacity стопа и `Paint.opacity`, **градиент по тексту** (`background-clip:text`),
  сырой JSON-дамп градиента. Градиентные обводки — отдельным блоком (без border-image).
- TEXT-нода с per-character заливкой (`fills === figma.mixed`) → warning + пропуск.
- Размещение: отдельный каталог `~/Projects/figma-gradient-css/`, свой git.
- Стек: TypeScript + esbuild, `@figma/plugin-typings`. Без `async/await`, без
  optional chaining (правила проекта пользователя).

## Архитектура

Принцип: вся математика — чистые функции, не зависящие от Figma API. Вход —
plain-объекты, выход — строки CSS + список предупреждений. Тестируются изолированно.

```
figma-gradient-css/
  manifest.json
  package.json
  tsconfig.json
  esbuild.config.mjs
  src/
    code.ts                 # entry: figma.codegen.on("generate") → блоки
    gradient/
      types.ts              # PaintLike, GradientStopLike, Result {css, warnings}
      matrix.ts             # инверсия 2×3 аффинной; применение к точке
      color.ts              # RGBA → #hex | rgba(); умножение alpha на opacity
      linear.ts             # {paint, w, h} → Result
      radial.ts
      angular.ts            # → conic-gradient
      diamond.ts            # best-effort radial + warning
      paintToCss.ts         # диспатч по paint.type
      nodeToCss.ts          # стек fills → background; strokes отдельно
    figma/
      readNode.ts           # node → сырой paint[]; guard mixed/empty
  docs/specs/…
  test/
    matrix.test.ts
    color.test.ts
    linear.test.ts
    radial.test.ts
    angular.test.ts
    nodeToCss.test.ts
```

`code.ts` тонкий: берёт `event.node`, вытаскивает `fills`/`strokes`, зовёт
`nodeToCss`, формирует codegen-блоки. Логики в нём нет.

## Математика

Общий шаг: `gradientTransform` (T, 2×3) инвертируем как 3×3 аффинную (нижняя
строка `[0,0,1]`) → `Tinv`. Канонические точки gradient-space прогоняем через
`Tinv` в normalized object-space [0..1], умножаем на `(W, H)` → пиксели.

### linear

1. `s = Tinv·(0, 0.5, 1)`, `e = Tinv·(1, 0.5, 1)` — нормализованные концы.
2. Пиксели: `S = (s.x·W, s.y·H)`, `E = (e.x·W, e.y·H)`. Вектор `d = E − S`.
3. CSS-угол (0deg = вверх, по часовой): `θ = atan2(d.x, −d.y)`, нормализовать в [0,360).
   Проверка: `d=(0,1)`→180deg (to bottom), `d=(1,0)`→90deg (to right), `d=(0,−1)`→0deg.
4. **Пересчёт стопов на CSS-линию** (то, что Figma врёт): CSS-линия проходит
   через центр `(W/2, H/2)` под углом θ, длина `L = |W·sinθ| + |H·cosθ|`,
   единичный вектор `û = d/|d|`, начало оси `O = центр − (L/2)·û`.
   Для стопа с исходной позицией `p`: пиксельная точка `P = S + p·d`,
   новая позиция `f = dot(P − O, û) / L`, в CSS `f·100%`. Значения вне [0,100]
   валидны и корректны — не клампим.
5. Вывод: `linear-gradient(<θ>deg, <color> <pos%>, …)`.

### radial

1. `C = Tinv·(0.5,0.5)`, `RXe = Tinv·(1,0.5)`, `RYe = Tinv·(0.5,1)` → пиксели.
2. `rxVec = RX − C`, `ryVec = RY − C`; `rx = |rxVec|`, `ry = |ryVec|`.
3. Проверки best-effort:
   - поворот `atan2(rxVec.y, rxVec.x)`; если `|поворот| > 0.5°` и `rx ≠ ry` → warning
     «поворот эллипса N° не выразим в CSS radial-gradient».
   - скос: угол между `rxVec` и `ryVec` ≠ 90° → warning «скос не выразим».
4. Вывод: `radial-gradient(<rx/W·100>% <ry/H·100>% at <C.x_n·100>% <C.y_n·100>%, стопы)`.
   Стопы: `position·100%` напрямую.

### angular → conic

1. `C = Tinv·(0.5,0.5)`; стартовый угол из вектора `Tinv·(1,0.5) − C`, конвертировать
   в CSS-конвенцию (0deg вверх, по часовой).
2. Неравномерный масштаб/эллипс → warning «conic не тянет эллипс».
3. Вывод: `conic-gradient(from <deg> at <cx>% <cy>%, <color> <pos·100>%, …)`.

### diamond

Нет CSS-аналога → best-effort как radial от центра + warning «diamond приближён radial».

## Цвет

- Стоп: `{r,g,b,a}` в 0..1. `effA = a · (paint.opacity ?? 1)`.
- `effA >= 1` → `#RRGGBB` (компоненты `round(x·255)` в hex, 2 знака, uppercase как Figma).
- иначе → `rgba(round(r·255), round(g·255), round(b·255), <effA, 2 знака>)`.

## Стек fills → `background`

- `fills` = массив; фильтр `visible !== false`.
- CSS-порядок = **реверс** массива Figma (index 0 = низ → в CSS последний слой; верхний
  Figma-fill → первый CSS-слой).
- По слою:
  - GRADIENT_* → gradient-функция.
  - SOLID → если это нижний (последний CSS-слой) → трейлинг `background-color`;
    иначе `linear-gradient(<c>, <c>)`.
  - IMAGE → пропуск + warning «image fill не поддержан».
- Итог одной строкой: `background: <слой1>, <слой2>, …[, #bgcolor];`.

### TEXT

`node.type === "TEXT"` и заливка градиент → добавить:
`-webkit-background-clip: text; background-clip: text; color: transparent;`.
Если `fills === figma.mixed` → warning «заливка разная по символам, выдели однородный
фрагмент» + пропуск (CSS-блок не формируем).

### strokes

Если `node.strokes` содержит градиент → отдельный блок **Stroke** с gradient-функцией
(без сборки border-image).

## Вывод codegen

`figma.codegen.on("generate", …)` возвращает массив блоков (все рендерятся сразу):

1. **CSS** (`language: "css"`) — собранный `background` (+ клип для текста).
   Warnings — строкой-комментарием сверху: `/* ⚠ … */`.
2. **Figma raw** (`language: "json"`) — сырой массив paint'ов
   (`type` + `gradientStops` + `gradientTransform`) для отдачи ИИ.
3. **Stroke** (опц., `language: "css"`) — если есть stroke-градиент.

Если у ноды нет ни одного градиента (fill/stroke) → один блок-заметка
«нет градиента на ноде». Позиции/радиусы — в `%` (resolution-independent, как Figma).
Тумблеров форматов нет (чистый codegen); при необходимости добавим iframe через
`codegenPreferences` позже (YAGNI).

## Guards

- Источник ноды — `event.node` из codegen-события (одиночная нода гарантирована).
- Нет свойства `fills`/`strokes` → блок-заметка.
- `fills === figma.mixed` (не TEXT) → warning + пропуск.

## manifest.json (черновик; поля codegen сверить с актуальной докой Figma при реализации)

```json
{
  "name": "Gradient CSS",
  "id": "TBD-при-публикации",
  "api": "1.0.0",
  "editorType": ["dev"],
  "capabilities": ["codegen"],
  "codegenLanguages": [{ "label": "Gradient CSS", "value": "css" }],
  "main": "code.js"
}
```

## Тесты

vitest на `gradient/*`:

- `matrix`: инверсия известных матриц, применение к точке.
- `color`: opaque→hex, alpha→rgba, умножение на `paint.opacity`.
- `linear`: горизонталь/вертикаль/диагональ на квадратном и неквадратном боксе;
  проверка пересчёта позиций стопов (главный фикс).
- `radial`: по осям (точно), повёрнутый (→ warning), скошенный (→ warning).
- `angular`: старт-угол, эллипс → warning.
- `nodeToCss`: стек «radial + solid» повторяет `background: grad, #color`;
  реверс порядка; opacity; text-clip; mixed → warning.

Golden-кейсы точности к рендеру Figma собираем из **реальных дампов** (кнопка
«Figma raw» даёт сырой paint из настоящего файла → фиксируем ожидаемый CSS).

## Захваченный эталон #1 (Luck-Rewards / dashboard)

Снят через Figma MCP (`use_figma` → `node.fills`), файл `L90TOhRI3gPJis5oYhS9kN`,
нода `I1488:15207;1250:138889` «dashboard», FRAME **296×54**.

Fill (снизу вверх):
1. SOLID `#1A1E2F` (rgb 0.1019/0.1176/0.1843), opacity 1 → трейлинг `background-color`.
2. GRADIENT_RADIAL:
   - stops: `#1EDB73` @0 (a=1) → `rgba(26,30,47,0)` @1 (a=0).
   - `gradientTransform = [[-0.8041527,-0.14852366,1.4518208],[0.44857952,-0.33292216,0.3848199]]`.

Stroke: GRADIENT_RADIAL, stops `#1EDB73` @0 → `rgba(40,47,64,0.4)` @1,
`gradientTransform = [[-1.2462990,-0.11156382,1.7347134],[-0.08094291,-0.07219230,0.61266375]]`.

**Ручная проверка алгоритма на fill-градиенте:**
- `center = T⁻¹·(0.5,0.5) = (0.9989, 1.0001)` → `at 99.89% 100%` — **совпадает** с
  Figma-экспортом. Конвенция матрицы (center/rx/ry через `T⁻¹` канонических точек) верна.
- В пикселях: `rxVec ≈ (−147.4, −36.2)`, `ryVec ≈ (65.7, −64.9)`. Эллипс **повёрнут
  ≈14°** (`atan2(rxVec.y, rxVec.x)`) и **скошен** (`rxVec·ryVec ≠ 0`) → CSS
  `radial-gradient` точно не выразит → срабатывает best-effort + warning.

Вывод: этот реальный кейс — не axis-aligned; и Figma, и честный CSS обязаны
приближать. Нужен golden-тест на best-effort-формулу радиусов при повороте/скосе
(сверять с рендером через screenshot), плюс проверка, что warning выставляется.
Точная формула радиусов в best-effort (магнитуды vs проекции на оси) фиксируется
в плане реализации по этому эталону.

## Эталонный набор (8 нод, сотни градиентов)

Снято через Figma MCP из 8 нод Luck-Rewards. Курированный дедуп различимых
паттернов — в `scratchpad/golden-cases.md` (seed для golden-тестов). Покрытие:

- RADIAL: повёрнутый+скошенный (WARN), **точный axis-aligned** (off-diag=0, EXACT),
  широкий слегка-повёрнутый (WARN), radial-stroke с 3 стопами.
- LINEAR: вертикаль 90° (`[[0,1,0],[-1,0,1]]`, проверено вручную → `180deg`),
  горизонталь-identity, scale>1 с трансляцией (под-диапазон стопов), произвольный
  поворот с midpoint-стопом, 7 стопов, near-90° поворот+масштаб на ELLIPSE.
- Модификаторы: `paint.opacity` = 0.2/0.4/0.5/0.7/0.8 (массово), стоп-alpha,
  трансляция, обводки-градиенты (badges), текст-градиенты (много TEXT).
- Вырожденные: ноды `w=0`/`h=0`.

### Уточнения дизайна по данным

- **Guard w=0/h=0**: в пиксельном переводе возможно деление на ноль (угол/длина
  линии) — при вырожденном боксе отдаём сырьё + warning, CSS не считаем.
- **Точный radial существует** (off-diagonal = 0) → не все radial уходят в WARN;
  ветка EXACT обязательна и тестируется (кейс R2).
- **scale>1 в linear** → стопы попадают в под-диапазон [f0..f1], CSS сам расширяет
  крайними цветами — совпадает с рендером Figma (клампинг за хендлами). Пересчёт
  позиций это уже покрывает, отдельной логики не нужно.
- **paint.opacity обязателен** — умножение alpha каждого стопа подтверждено массово.
- Сырые фикстуры (stop.a без умножения + `paint.opacity` отдельно) добираются
  точечно на этапе реализации; компакт-снимки в scratchpad — с уже свёрнутой alpha.

## Не входит (YAGNI)

- Тумблеры hex/rgba, px/%.
- SVG-фолбэк для непредставимых (только warning).
- Поддержка image-заливок (только warning).
- Автопоиск градиента в потомках (рассмотрен, отклонён — плагин работает по выбранной ноде).

## Финальные изменения (после ручного тестирования в Figma)

Что разошлось с первичным дизайном и стало финальным:

- **radial — размеры через габариты по осям экрана**, а не длины радиус-векторов:
  `rx = √(rxVx² + ryVx²)`, `ry = √(rxVy² + ryVy²)`. Axis-aligned остаётся точным
  (R2 не изменился), повёрнутый/скошенный — ближе к реальному охвату свечения.
  Длины векторов по-прежнему используются для детекции поворота/скоса.
- **Градиентная обводка — совмещённый блок fill+border** через
  `padding-box`/`border-box` (заменяет отвергнутый ранее вариант «только отдельный
  слой»). border-image НЕ используем: он игнорирует `border-radius`. Техника:
  `box-sizing: border-box; border: Npx solid transparent;` + `background:` со слоями
  заливки в `padding-box` и градиентом обводки в `border-box`. Скругление сохраняется,
  поддержка во всех браузерах. Проверено визуально на реальной карточке.
- **Чтение с ноды дополнено**: `strokeWeight` (ширина border), `cornerRadius`
  (border-radius), `strokeAlign` (INSIDE → box-sizing:border-box; CENTER/OUTSIDE → warning).
- **Набор codegen-блоков**: `CSS (fill + border)` (совмещённый, при наличии
  градиент-обводки), `CSS`/`CSS (fill)` (заливка), `Stroke (raw gradient)` (голая
  функция обводки для ручной сборки), `Figma raw` (JSON). Пустые css-слои
  (вырожденная/неизвестная трансформа) в `background` не попадают.
- **manifest** `editorType: ["figma", "dev"]` — Figma требует `"figma"` для импорта.
```

## Финал v2 — inline SVG для linear/radial (после сравнения в браузере)

- **linear/radial → inline SVG data-URI** (`<linearGradient>`/`<radialGradient>`,
  `gradientUnits="objectBoundingBox"`, `gradientTransform` = матрица Figma). SVG нативно
  хранит поворот и скос эллипса → пиксель-в-пиксель, БЕЗ варнингов про поворот/скос.
  Заменяет прежнее axis-aligned приближение radial (экстенты): оно давало видимое
  расхождение на сильно повёрнутых обводках (~37°). Подтверждено рендером в браузере.
- `objectBoundingBox` = нормализованное 0..1 пространство ноды (как у Figma),
  resolution-independent, масштабируется с элементом; хендлы берутся в нормализованном
  пространстве (без пикселей, без W/H).
- **expandStops**: промежуточные стопы по прямой (straight-alpha) интерполяции на сегментах,
  где меняются И цвет, И alpha. Иначе CSS/SVG идут premultiplied и прячут «прозрачный»
  полутон (синий→прозрачный фиолетовый без фикса виден только синим). На сегментах с
  постоянной alpha/цветом не трогаем.
- **angular(conic)/diamond**: SVG их не поддерживает → остаются CSS-приближением + warning.
- **combined fill+border**: слои-градиенты = SVG `url()` в `padding-box` (fill) и `border-box`
  (обводка), солид = `linear-gradient(c,c)`; box-sizing/border-radius как раньше.
- Тесты: добавлены `svg.test.ts`, `stops.test.ts`; golden/linear/radial проверяют SVG-структуру
  (decodeURIComponent → содержимое). Итог 37/37.

## Финал v3 — тайлинг и самодостаточная рамка

- **Тайлинг SVG-фона**: у inline-SVG нет внутреннего размера, часть движков размножает
  его как фон. Фикс: `background-repeat: no-repeat; background-size: 100% 100%;` в
  combined- и fill-блоках. Проверено рендером (тайлинга нет).
- **Блок «Gradient border»** (бывший «Stroke (raw gradient)»): голый `url()` не
  самодостаточен (браузер не ест без свойства). Теперь это готовый сниппет —
  градиентная рамка через mask: обводка в `border-box`, центр вырезан
  (`-webkit-mask: linear-gradient(#000 0 0) padding-box, linear-gradient(#000 0 0)` +
  `mask-composite: exclude`/`-webkit-mask-composite: xor`), прозрачный центр,
  скругление сохраняется. Вставляется как есть.
- Итоговый набор блоков codegen: `CSS (fill + border)`, `CSS`/`CSS (fill)`,
  `Gradient border`, `Figma raw`.

## Финал v4 — солид-обводка и border-radius в CSS-блоке

- Раньше плагин игнорировал **солид-обводку** (обрабатывал только градиентную) —
  на кнопках с одноцветной рамкой бордер пропадал. Теперь: если у ноды видимая
  SOLID-обводка и нет градиент-обводки → в CSS-блок добавляется
  `box-sizing: border-box; border: <strokeWeight>px solid <hex>;`.
- В CSS-блок (не-TEXT) добавляется `border-radius: <cornerRadius>px;` (когда > 0) —
  раньше скругление отдавалось только в combined-блоке.

## Финал v5 — блок «Figma CSS» (нативные стили)

- Codegen-плагин перекрывает нативную секцию кода в Inspect (виден один источник).
  Чтобы не терять родные стили, плагин последним блоком отдаёт **«Figma CSS»** —
  результат `node.getCSSAsync()` как есть (layout/паддинги/шрифт/тени/border-radius).
- Хендлер стал `async` (для этого плагина ограничение «без async» снято).
- Блок добавляется всегда (в т.ч. когда градиента нет) — плагин не прячет нативку.
- Итоговый порядок: `CSS (fill + border)` / `CSS`(`(fill)`) / `Gradient border` /
  `Figma raw` / `Figma CSS`.

## Финал v6 — тоггл Compose (сборка из поддерева)

Дизайнеры иногда кладут fill и border на РАЗНЫЕ слои (напр. слой-подложка «рамка»
+ слой «фон» поверх). Плагин работает по одной ноде — по отдельности не собрать.

- Добавлен **codegen-тоггл** «Источник» (`codegenPreferences`, select): `single`
  (по умолчанию) / `compose`. Значение читается из
  `figma.codegen.preferences.customSettings["mode"]`.
- В режиме **compose** плагин обходит поддерево (`readSubtree`, DFS pre-order,
  без TEXT и невидимых) и собирает один стиль (`buildComposedCss`):
  - все видимые **fills** со всех слоёв → стек `background` (реверс порядка рендера);
  - **обводка самого крупного по площади слоя** → border (gradient → border-box,
    solid → `border: Npx solid #hex`);
  - `border-radius` = макс. cornerRadius среди слоёв; толщина = strokeWeight слоя-рамки.
- Рабочий процесс: скопировать карточку, удалить лишние слои (иконки/текст/кнопки),
  оставить fill- и border-слои, выбрать в Compose. Проверено рендером на card promocode.
- Блоки в compose: `CSS (composed)` + `Figma raw` (сырьё поддерева) + `Figma CSS`.

## Финал v7 — детект пилюли (border-radius)

- Раньше плагин отдавал точный `cornerRadius` в px. У пилюль (кнопки-стадионы)
  Figma хранит радиус >= половины высоты и клампит до пилюли на своём размере.
  Точный px (напр. 12px на 18px-высоте) на большом боксе смотрелся «квадратным».
- Фикс: `radiusValue(radius, w, h)` — если `radius >= min(w,h)/2`, отдаём
  `border-radius: 999px` (останется пилюлей при любом размере); иначе точный px.
- Применяется в CSS-блоке, combined и compose. Проверено рендером (пилюля на
  маленьком и большом боксе).

## Финал v8 — border-radius только при наличии границы

- Для чистого fill-градиента (без обводки) плагин больше НЕ отдаёт `border-radius`:
  его задаёт потребитель на своём блоке, и он сам обрезает фон (любой background,
  включая SVG, клипается по border-radius элемента).
- `border-radius` отдаётся только там, где плагин сам строит границу
  (solid-border, combined, gradient-border/mask, compose с бордером) — там он
  структурно нужен. Детект пилюли (v7) сохраняется в этих случаях.

## Финал v9 — плагин НЕ отдаёт border-radius (отменяет v7/v8)

Принцип: плагин копирует градиент/обводку 1:1 из Figma и **не скругляет углы** —
это дело `border-radius` на элементе (или его отсутствия).

- `border-radius` убран из всех выводов: CSS-блок (fill/solid-border), combined,
  gradient-border (mask), compose. Детект пилюли (v7) и «radius только с границей»
  (v8) сняты — радиуса нет вообще.
- Остаются `box-sizing: border-box` + `border: Npx solid …` (воспроизведение
  обводки, не скругление). `radiusValue` удалён.
- Скругление любой формы (обычный радиус, пилюля) пользователь задаёт на своём
  блоке; SVG-фон и border-box/mask-рамка обрезаются по нему автоматически.

## Финал v10 — hex в нижнем регистре

- `colorToCss`/`solidToCss` теперь выдают hex в нижнем регистре (`#1edb73`
  вместо `#1EDB73`). Отменяет прежнее «uppercase как Figma».
