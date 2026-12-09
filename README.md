# The Knight’s Year

An illustrated browser playbook for the Pendragon 5.5 campaign, its yearly-event folio, and the three-page Player Winter Phase handout.

Run this in the project directory, then open [the playbook](http://127.0.0.1:8735).

```sh
python3 -m http.server --bind 127.0.0.1 8735
```

Use the same address in the same browser profile to reopen a saved knight and year. The app has no build step or dependencies. Its campaign record lives in browser local storage.

## Campaign rulings

- A knight who missed the year starts with Summer Solo. Roll an unmodified d20 for the Yearly Event using the app or enter a die result. A 7 leads to Friend. The +2 Knight and +4 Landed modifiers on page 1 belong to Friend.
- Roll one d20 per listed ability. Each success or critical contributes one to the numbered result. Printed critical and fumble consequences apply separately. Basic d20 outcomes use the supplied 5.2 rulebook, printed pages 112–116.
- Treat a trailing plus in `1d6+` or `2d6+` as an ordinary roll. Explicit amounts such as `2d6+6` still apply.
- Each ability can receive one experience roll per campaign year. Mark checks on the Knight Sheet and roll them in Experience. Event awards and rolled checks are locked on the sheet. Campaign history lists their sources.
- Luck, kin events, and kin survival go to the GM. Other gaps, such as the eligibility of a shield beside an outcome-neutral instruction, are flagged where they come up. Table numbers 30 and 33 do not appear in the folio.

## Winter Phase guide

Play and Reference share the nine Winter Phase steps adapted from Player Winter Phase, pp. 1–3. Use Play’s table of contents to switch steps. Expand a heading in Reference for the instructions and tables. Play saves notes, completion, and roll results for each campaign year. Enter birth years to calculate ages for the knight and household. Scores entered through play populate the Knight Sheet. After Economic Circumstances, Year recap provides copyable Discord messages with the events, Winter Phase results, and notes.

## Play logs

Open the browser developer tools and choose **Console** before starting the sequence you want to share. Enable **Preserve log** if it involves a reload. Filter for `[Pendragon]`, then copy the matching lines. Each line includes a timestamp and details for the action, such as the dice, saved score, modifier, matched result, or follow-up table. The logs can include knight names, ability scores, and rulings you entered.

## Verification

Run the rule and persistence tests with `node --test test/playbook.test.mjs`.

## Code layout

The page controller in [app.mjs](js/app.mjs) connects browser events to the campaign record. Campaign rules and table data live in [domain](js/domain/), and [controllers](js/controllers/) handle knight, chapter, and Winter Phase actions. Browser storage and logging live in [platform](js/platform/), and page markup lives in [views](js/views/). Native [components](js/components/) handle the page covers, event chapters, and dice controls. [styles.css](styles.css) imports the shared and feature stylesheets, which use native CSS nesting.

## Illustration

Page covers use ornaments from the two manuscript sprite sheets. Table details and play chapters for the same table use the same emblem and seal.

The built-in ImageGen tool produced [winter-valley.jpg](assets/winter-valley.jpg) from this prompt.

> Create a landscape-format 3:2 watercolor-and-fine-ink illustration for the background of a light Arthurian manuscript web app. Wide view across a still, snowy British valley, a small distant stone castle with pennants at the left, bare trees and ink-drawn evergreens near the outer edges, slate-blue mountains dissolving into mist, a tiny muted warm light at a window. Restrained blue-grey and indigo inks, pale washed ivory and winter blue, antique paper grain. Concentrate details near the bottom and outer edges, especially the lower left. Upper half and center should be almost unpainted warm off-white as negative space so dark overlaid text is easy to read. Very subtle interlaced Celtic and Nordic manuscript knot flourishes confined to two outer corners, no central frame. Editorial book illustration, soft pigment bleeds, delicate impressive draftsmanship, no humans, no lettering, no words, no fonts, no typography.

The built-in ImageGen tool also produced [folio-ornaments.jpg](assets/folio-ornaments.jpg) from this prompt.

> Create one perfectly square production sprite sheet of nine ORIGINAL decorative manuscript tiles, laid out in a precise edge-to-edge 3-column by 3-row grid of equal squares, for the chapter headings of an illustrated Arthurian playbook. Each separate square has its own little inked double-line geometric frame 5 percent inset within its own square. No tile touches or spills into another. Maintain exact equal tiles and perfect grid alignment so each third of the image can be cropped as a square. All tile designs are legible as ornaments at 80px, centered and confidently lit in bold flat hand-painted mineral pigments. Inspired by early Insular vellum illumination, fading Romano-British plaster mosaics and the supplied Arthurian miniature palette. Use honey-yellow orpiment, deep muted woad blue, bright mineral red ochre, small sage and teal accents, brown-black ink, old light ivory vellum. Mostly rich blue, gold and red. Thick confident outer contours, broad interlaced bands, a few fine punctured-dot details and visible matte painted wear. Each tile reads like a symbolic emblem, never realistic or photorealistic. Row 1 left to right: a golden eight-point sun wheel on dark woad with red accents; two mirrored blue-and-red long-beaked birds curling out of a central knot; a white winter stag and simple gold evergreens on woad blue. Row 2 left to right: one red-and-woad Arthurian horse and rider with a pennant in profile; a red-and-gold rosette entwined with broad sage vines; two patterned long hounds in balanced blue and red. Row 3 left to right: a gold stepped cross surrounded by strong blue and red geometric key patterns; a little ochre Romano-British stone arch with red faux-marble pillars against a woad blue mosaic; a coiling ochre and woad serpent around a red center in a bold over-under knot. Never use typography, lettering, numerals, text, watermark, shields, or photographic backgrounds. No overall border around the full sprite sheet, no overlap, no extra cells, no decorative gutters of inconsistent width.


The built-in ImageGen tool produced [folio-ornaments-2.jpg](assets/folio-ornaments-2.jpg) from this prompt.

> Generate a new square second volume of NINE original Insular manuscript miniatures for a Pendragon Arthurian book interface. Match the already established art direction: visible flat mineral pigments, deep muted woad blue, red ochre, honey-yellow orpiment, sage small accents and pale warm vellum, heavily inked flat forms, delicate hand-painted weathering, alternating vellum and deep blue backgrounds. Precise edge-to-edge 3 × 3 grid, every square exactly one third of total height and width. Each square has an independent simple black ink and gold double-line geometric frame, inset about 5% inside its own cell. All designs exactly centered in their own cell, generous breathing room from its own edge, legible at 70px. No artwork across cell edges. No gaps, no overall border. Row 1 left to right: prophetic golden comet with a long curling trail and four small stars in a woad blue sky; a gold feast cup and sprig of ivy against flat red; a crenellated watchtower with a small red pennant and stars against woad blue. Row 2 left to right: two crossed tournament lances with opposing red and blue pennants, layered with an interlace X; two entwined gold wedding rings framed by flowering ochre and sage vines; a broken, fraying blue-and-red interlace knot with a single tear motif, against plain vellum. Row 3 left to right: stylized three gold and bronze coins beside a tied merchant purse; rolled light vellum scroll tied with a single red band and small blue ivy fretwork, absolutely no marks resembling letters; pair of golden medieval riding spurs with red leather straps and geometric gold details on woad blue. Deliberately simple emblem silhouettes and larger fields of pigment, modeled on Insular illumination, Romano-British mosaics and original handmade matte tempera. Strictly no lettering, words, numbers, shields, photorealism, people, watermark, or additional cells.
