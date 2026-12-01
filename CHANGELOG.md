# Changelog

## Unreleased

- **Every individual event and attribute shows.** Person pages used to show only
  `BIRT`, `CHR`, `BAPM`, `DEAT`, `BURI`, `RESI`, `EMIG`, `OCCU` and `EVEN`, and dropped
  the rest without a word. Now every GEDCOM 7 individual event and attribute shows in
  Life events with its date, place, notes, citations and scans: education, graduated,
  religion, census, property, probate, ordained, immigrated, naturalized, retired, will,
  cremated, adopted and the rest, with an attribute's value after its label. A `FACT`
  is labeled by its `TYPE`, as `EVEN` is. A cremation goes with the burial, and probate
  after them. `SSN` and `IDNO` stay hidden, and `piiValues` now returns them, so
  `findLeaks` reports one that reaches a page. What's new describes the new facts:
  "Added: education Riverbend State College, 1983". The README lists the tags shown and
  hidden. An event's value continued with `CONT`, on a person or a family, used to lose
  every line after the first; now the page keeps its line breaks and What's new joins
  them with "; ". In the sample, Gideon has an education and a two-line description,
  Corwin a business (`FACT`), Fennel a religion, Hollis a naturalization, and Abner
  probate. (#95)

## 0.9.0

- **A family's events show, with their notes, citations and scans.** Only a family's
  `MARR` date and place used to show. Now its other events (engagement, banns, contract,
  license, settlement, divorce filed, divorce, annulment, census, residence and `EVEN`)
  show on both partners' pages under the spouse line, folded like a person's events,
  and the marriage and `NO MARR` show their notes and citations too. Their citations
  share the page's numbering, and a scan on one (how Ancestry and RootsMagic attach a
  marriage license) is copied and shown in Records on both pages instead of being
  reported as "linked from nothing". A divorce or annulment also marks the spouse line:
  "(m. 1890; divorced 1902)". `RESN`, `anonymizeLiving`, `citations: false` and
  `notes: false` cover them as they do a person's events. What's new reports them, and
  their notes and citations, under the first partner: "Added: divorce from Jonas Pell,
  1902". That includes a `NO MARR` added to or removed from a couple. In the sample,
  Corwin and Fennel's marriage has banns, a license with a scan, and a note and
  citation, and Gideon and Saffron divorce in 1952. (#66)
- **A couple who never married are partners, not spouses.** A family with the GEDCOM 7
  non-event `NO MARR` and no `DATE`, and no `MARR`, is now headed "Partner & children"
  instead of "Spouse & children", and the partner's line reads "(not married)". A
  `NO MARR` with a `DATE` period keeps "Spouse & children" and reads "not married as of
  …" (`TO`) or "not married from … to …" (`FROM`). A family with neither stays as it
  was, since many married couples simply have no `MARR` recorded. A `MARR`, even a
  restricted one, outweighs an undated `NO MARR`, and a restricted `NO MARR` is left
  out. In What's new, a couple added or removed with one reads "partnership with"
  rather than "marriage to". In the sample, Hollis Rook has a partner, and Corwin
  Quill has a partner before his marriage, so his page shows both headings. (#90)

## 0.8.0

- **Each login can get their own focus.** The new `viewers` setting maps login emails
  to people. For each of them, the home-page chart and the "Path to ..." breadcrumbs
  center on the viewer instead of `focus`, chosen in the browser by asking the login
  layer (Cloudflare Access by default, set with `identity`) who is logged in. The
  built site holds only hashes of the emails. Without `viewers`, nothing changes. (#3)
- **A fact rewritten and restricted at once stays hidden.** When one edit changed both a
  fact's date and place and marked it `RESN`, What's new reported the old version as
  removed, so it still showed on the deploy that announced it and was named again as
  "Removed". Now, when an edit adds a restricted version of a fact, every shown version
  of it that the same edit took away counts as having become restricted, and drops out
  of past deploys like any other. A version deleted outright in that same edit is
  hidden too, since nothing says which one was rewritten.

## 0.7.0

- **Source details show, in a numbered list of sources.** A source record's author
  (`AUTH`), publication (`PUBL`), text (`TEXT`) and note (`NOTE`) used to be dropped,
  so a citation showed only the source's title. The Sources section at the foot of a
  person page is now the page's list of sources, one entry per source record: title,
  author and publication, "Cited for:" links back to each citation by event, the
  source's text folded, and its note. Citations are numbered by source, so every
  citation of one record shares a number, which links to its entry. Under an event, a
  citation shows only its own page, text, scans and notes. Citations on the person or
  the name shown appear in their source's entry as "For this person". Following a link
  either way opens the folded event or section it lands in and marks the spot. An
  event's "N sources" counts distinct sources. `citations: false` hides them all;
  `notes: false` hides the source's note. Changes to them don't appear in What's new.
  (#76, #79)
- **Links in notes and citations.** A plain `http://` or `https://` URL in a note, a
  citation's page, text or notes, a source's details, an event's value or type, or an
  image caption is now a link, as in What's new entries. Trailing punctuation stays
  outside the link. (#77)
- **An outline on What's new.** With more than two deploys, the page has the same
  outline as person pages: a row of dates under the heading, or a list in the left
  margin on a wide screen that marks the deploy in view. A long list scrolls on its
  own. (#71)
- **The outline marks the right section near the end of a page.** A short section at
  the bottom of a person page or What's new couldn't be marked, and following a link to
  one marked the section above it. Now scrolling to the bottom marks the last section,
  and a followed link stays marked until you scroll again. (#71)
- **What's new splits by year.** `whats-new.html` keeps the newest year and anything
  not yet published. Older years move to pages such as `whats-new-2025.html`, and every
  page has a row of year links. "Updated" links on person pages point at the right
  year's page, and an old shared `whats-new.html#<date>` link is sent on to the page
  that now has it. A site with one year of news looks as it did. (#72)

## 0.6.0

- **The name stays on screen.** Each page's heading, such as a person's name, stays
  pinned to the top of the window as the page scrolls, with a thin line under it once
  it's pinned. Links to a section land below it. On a phone the heading is a little
  smaller, so a long name takes less room.
- **Shorter person pages.** Each part of a person's page is its own section, and
  clicking a heading folds it. Parents, spouse and children and siblings share one
  "Close family" section, which now comes before the life events. Each event is one
  line, such as `Residence 1920 · Kettleby ▸ 2 sources · 1 scan · notes`, that opens
  its citations and notes in place; "Show all sources" opens them all. A page with
  more than two sections has an outline of links to them, in the left margin on a
  wide screen. Section ids are listed in the README. (#62)
- **Life events in date order.** Events between births and deaths sort by year,
  undated ones last, instead of by kind. (#62)

- **Images on citations show up.** An `OBJE` linked from a source citation, as
  Ancestry and RootsMagic store a record's scan, used to appear nowhere and wasn't
  copied. Now the citation ends in a `scan` link that opens the image, and the image
  is in the page's Records gallery. An `OBJE` on a family record shows on both
  partners' pages. With `citations` off or on a restricted event, these images are
  neither shown nor copied; with `anonymizeLiving`, one a living person cites is
  withheld from everyone. (#59, #61)
- **Photos apart from records.** The strip at the top of a person's page shows only
  photos: `MEDI PHOTO` or no type, or a `CROP` of any image. Draft cards,
  certificates, gravestones and anything a citation links go in a Records gallery
  after the life events. "With photos" counts photos only. Two `OBJE` records with
  byte-identical files show once, and the file is copied once; so does one image
  linked twice on a page, unless the second link is a `CROP`. (#61)
- **A warning for unseen images.** The build lists `OBJE` records that no page shows,
  in two lines: files that are missing, and records nothing links. Each names the
  first ten and counts the rest. (#61)

- **More than one marriage record.** A family with several `MARR` lines used to
  keep one, made of the last one's date and place and any of their phrases. Now
  each is kept, with its own phrase. The spouse line shows the first as
  preferred and the rest as alternates, the way births are shown. What's new and
  `kinsite diff` compare marriage versions the way they compare other events: "Preferred
  marriage to … is now …" when the order changes, and an added or removed
  version reads as an added or removed marriage. A marriage whose date and place
  both changed now reads as one removal and one addition, as a burial does,
  instead of one change. (#56)
- **The change list skips versions the page doesn't show.** An empty birth,
  death or residence next to a dated one, or one with only a street address or a
  place of `?`, used to read as "Added: death" and a broken "Preferred death is
  now , not …". A bare burial, christening or other event with nothing to show
  read as "Added: burial", though the page showed nothing. The page and the
  change list now use one rule for which versions count. A bare birth or death
  still counts, since the page shows it as "date unknown". A version with only a
  note or citation still counts too, and when it becomes preferred the line
  reads "one with no date or place".
- **Open a photo in a new tab.** Each photo on a person's page has a small
  new-tab icon in its upper right that opens the whole image file, also for a
  photo that links to its photo page. The photo dialog has the same icon on
  the photo's upper right, wherever the photo sits, as well as its "Open in new
  tab" button. A Cmd- or Ctrl-click (or Shift or Alt) on a photo opens it the
  browser's way instead of in the dialog.

## 0.5.2

- **Photos open over the page.** Clicking a photo of one person, or the big
  photo on a photo page, shows it nearly full screen without leaving the page.
  Esc, × or another click on it closes it. Its footer has the caption and
  buttons to share the image's link, copy it, or open the image in a new tab.
- **One person, one placed box** in `kinsite dev`'s `/who`. Picking someone
  already placed in another box used to place them twice. Now the new box
  becomes a guess and stays one while the other is placed. The lists mark each
  box whose person is in another box. A person already placed twice in a saved
  session gets no GEDCOM lines until all but one box is a guess. A crop changed
  in the GEDCOM now moves the person's placed box rather than a guess for them.
  (#47)

## 0.5.1

- **See a group photo plain.** A photo page has a "Show outlines" box under the
  photo. It starts ticked; untick it to hide the numbered outlines, which can
  crowd a photo of many people.
- **Find someone in a group photo.** On a photo page, hovering a name under "In
  this photo" lights that person's outline and shows their label, even with the
  outlines hidden, and hovering an outline lights the name in the list.
- **A photo's name labels no longer stick after Back.** Clicking a numbered
  outline on a photo page and then going back used to leave that person's name
  showing until something else was clicked. Now a name shows only on hover or
  when the outline is reached with the keyboard. The same goes for the `#` links
  on What's new.

## 0.5.0

- **Identify who's in a photo** with `kinsite dev path/to/kinsite.config.json`, at
  `/who`. Draw a box on each person, see it close up, and search the tree for who
  it is. The search lists the people linked to the photo, then the people alive
  when it was taken. The page gives `OBJE`/`CROP`/`TITL` lines to paste for each
  placed person. Boxes, guesses, unknowns and notes save to `<OBJE id>.json` in a
  `who` folder beside the config, or wherever the new `who` config key says. A crop
  changed in the GEDCOM later updates its box. A session whose photo now has a
  different file is flagged, and isn't saved over until you say its boxes are for
  this photo. The GEDCOM is never written. (#30)
- **`kinsite dev`** runs the dev preview and identify mode from the npm package,
  which now includes the dev server. Before, they were only in a clone of kinsite.
- **Group photos show each person's part.** A `CROP` under a person's `OBJE`
  link shows just that region of a shared photo on their page. The caption gives
  the photo's title with the link's own `TITL` under it, and the alt text reads
  "<name> in <photo title>". No image library and no copies: the size comes from
  the JPEG, PNG, GIF or WebP header (upright, for a JPEG a phone saved sideways)
  and the crop is done in CSS. (#26, #36)
- **A page for each shared photo.** The whole image, with a numbered outline on
  each placed person that shows their name on hover, a list of who's in it, and
  the people linked but not yet placed. Each person's thumbnail links there. (#30)
- **Long URLs wrap on phones.** A long web address in a note or citation used to
  widen the page, so it scrolled sideways on a phone. Now it breaks onto the next
  line. (#40)
- **Link to one deploy.** Each dated heading on What's new has a faint `#` link
  to itself, to copy and share. (#28)

## 0.4.0

- **What's new page.** Set `"news": "news"` in the config and write short
  Markdown entries about each batch of research in that folder, mentioning people
  as `@I12@`. `whats-new.html` shows them newest first, each followed by a
  plain-language list of what changed on the site. The change list is rebuilt on
  every build under that build's privacy settings, so one `news/` folder can feed
  a research site and a public site. (#17)
- **`kinsite news stamp config.json old.ged`** saves the changes since `old.ged`
  at deploy time, so the history doesn't need old GEDCOMs. kinsite never touches
  git; the README gives a deploy recipe. (#17)
- **`kinsite diff config.json old.ged`** prints that change list in the terminal,
  grouped by person, to read before deploying. It stops if the person IDs look
  renumbered. (#16)
- **Preview before deploying.** Build with `SINCE=old.ged` to add a "Not yet
  published" section to What's new. `npm run dev` now takes a config path. (#18)
- **"Updated" note** under a person's name, linking to the latest deploy that
  changed or mentioned them; with `SINCE`, a "Changed since last deploy" link
  too. (#19)
- **Every parent family.** A child listed in more than one family (several
  `FAMC`) used to get the last one as Parents, and the page could contradict
  itself. Now the first `FAMC` not marked `DISPROVEN` is the main family, used by
  Parents, Siblings, the chart and the "Path to" line. The others are listed as
  "Also listed as a child of …", labeled with `PEDI` (adopted, foster, …) and
  `STAT` (challenged, proven, disproven). With `anonymizeLiving`, disproven
  families are left out and Private people show only their main family. (#15)
- **One-sided family links** (a `FAMC` with no matching `CHIL`, or the reverse,
  and the same for spouses) are warned about in the build log. A child link
  recorded on one side still shows on both, labeled "on the family record only"
  or "on the child's record only". (#15)
- **Citations keep their source's ID**, so renaming a source record doesn't
  count as changing every citation to it. (#16)

## 0.3.0

- **Alternate facts.** When a birth, christening, baptism, death or burial is
  recorded more than once, a person page shows every version in file order. The
  first is marked "preferred" and the rest "alternate". Versions with nothing to
  show, or marked private or confidential, are left out. (#10)
- **Event notes and citations.** Notes show under their event. Citations are
  numbered, with source title, page and quoted text. Citations on the person or
  their name go in a Sources list at the foot of the page. Contact details are
  removed from all of these, as from other notes. (#10)
- **Life spans and the birth-year sort** use the first dated version of a birth
  or death that isn't private, so an undated first version no longer hides a
  dated one. (#10)
- **`citations` and `notes` config options**, both on by default. Turn them off
  to hide citations and the Sources list, or person and event notes. A
  citation's own note follows `citations`. The README shows a research-site and
  a public-site config and explains what a public site can still reveal. (#10,
  #12)
- **Config check:** `anonymizeLiving`, `citations` and `notes` must be `true` or
  `false`. A string such as `"false"` is now an error rather than read as on.
- **Build log** says what was hidden, such as `published   : citations hidden,
  notes hidden, living anonymized`.
- **`anonymizeLiving`** now counts every recorded birth when deciding who is
  living, so a private recent birth can't be outweighed by an old alternate.

## 0.2.0

- **`anonymizeLiving` config option.** For public sites: living people stay in the
  tree but appear only as "Private", with their name, dates, places, events,
  notes and media withheld. Their page keeps its address. Photos shared with a
  living person are withheld too. (#7)
- **Sort the people list.** A "Sort by" menu on the home page: name, or birth year
  oldest or newest first. People without a birth year sort last. Without
  JavaScript the list stays A–Z. (#4)
- **Chart first.** The family chart is now at the top of every person page, above
  photos and facts. (#6)
- **Footer link** to the kinsite repo. (#8)
- **Demo site:** the sample tree is published to https://chrismo.github.io/kinsite/
  on every push to main. (#1)
- **`npm run dev`:** a local preview of the sample that rebuilds and reloads on
  change.

## 0.1.0

- First release: GEDCOM 7.0 to static HTML, with a person page for everyone, an
  hourglass chart, contact details removed and a config file.
