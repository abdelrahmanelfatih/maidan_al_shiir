# 'Arud rules

STATUS: READY
<!-- SCOPE OF "READY": only what is written below. Everything not written below is NOT covered; the analyzer must return a warning for it instead of guessing. Never add, infer, or "complete" rules from memory. If a rule you need is missing, stop and ask. -->

## Reference used
- Primary and only reference: Al-Azhar secondary-school textbook "العروض والقافية" (second secondary year), published by Al-Azhar's curriculum portal.
- URL: https://mtrl.azhar.gov.eg/education/books-2025/sec/sec2/العروض%20القافية.pdf
- Page numbers below are PDF pages as marked in the text ("X n"). The whole PDF was read (pp. 2-117): it contains only 'arud, ending with exercises on zihafat and 'ilal. Despite the title, this file has no qafiya chapters; see `docs/qafiya-rules.md` (still INCOMPLETE).

## Verification note (read before implementing)
- This file was compiled from text extracted from the PDF, where Arabic vowel marks were scrambled. Rules, definitions, and tafa'il compositions are taken from the book. The letter-level strings were computed from those definitions and cross-checked against the names the book gives to each altered form (for example the book's "فعلاتن" for Kamil's maqtu' darb has the same letter string as the computed one).
- The book is a school textbook, so it may omit rare variants. Treat any form not listed here as "unknown": return a warning, not a failure.
- The final check is the owner's verified fixtures in `tests/fixtures/scansion.json`. If a verified fixture disagrees with this file, the fixture wins and this file must be corrected by the owner.

## Notation (book, p. 15)
- Letter level: `/` = mutaharrik (vowelled letter), `o` = sakin (letter with sukun, or a long-vowel letter).
- The tafa'il below are written as letter strings in this notation. Zihafat and 'ilal in the book are defined as operations on letter positions, so the analyzer should work at letter level, then (optionally) convert to long/short for the `-` / `u` fixtures.
- Convention for the long/short conversion (reviewer's convention, not stated in the book as such): a mutaharrik followed by a sakin forms one long syllable `-`; a mutaharrik followed by another mutaharrik is a short syllable `u`. A final extra sakin (as after qasr) joins the previous syllable.

## 1. Arudi writing (الكتابة العروضية), pp. 14-15
1. Principle: write what is pronounced, not what is spelled. "كل ما ينطق يكتب، وما لا ينطق لا يكتب" (p. 14).
2. Shadda: a doubled letter is written as two letters, the first sakin and the second mutaharrik (فك الإدغام). Book examples: مَدَّ and قَدَّرَ are written مدْدَ and قدْدَرَ (p. 14).
3. Tanwin: written as a sakin nun. Book examples: جالٍ, جالسًا, شاعرٍ are written جالِنْ, جالِسَنْ, شاعِرِنْ (pp. 8, 15).
4. Letters that are written though not spelled (added): the book's table (p. 15) shows هذا as هاذا, ذلك as ذالك, لكن as لاكن, الرحمن as الرحمان, الله as اللاه, داود as داوود, طاووس for طاوس. The extraction of this table is partly garbled; the owner should confirm each row against the PDF page.
5. Letters spelled but not written (dropped): the table (p. 15) shows hamzat al-wasl dropped after a vowel-final word (واعمل as وعمل; فاستغفر as فستغفر); and the sun-letter lam is not written (فالسعادة as فسّعادة, with the following letter doubled). With a moon letter the lam is written (والعلم as ولعلم). Confirm the rows against the PDF.
6. Lengthening: the harakah of the final rawi letter can be lengthened into a vowel letter of its own kind: fatha to alif, damma to waw, kasra to ya (p. 15). The book also shows the pronoun ha being lengthened: له as لهو, به as بهي (p. 15).
7. Mapping: each mutaharrik letter is marked `/`, each sakin letter `o` (p. 15). The book's printed scansion lines run right-to-left; the strings in this file are written left-to-right.

## 2. Syllable units (pp. 7-9)
| unit | definition | notation | book examples |
|---|---|---|---|
| sabab khafif | mutaharrik + sakin | `/o` | هَلْ، مَنْ، عَنْ، لَنْ |
| sabab thaqil | two mutaharrik | `//` | لَكَ، بِكَ |
| watad majmu' | two mutaharrik + sakin | `//o` | نَعَمْ، لَكُمْ، دَعا |
| watad mafruq | two mutaharrik with a sakin between | `/o/` | لَيْتَ، لَيْسَ، حَيْثُ |
| fasila sughra | three mutaharrik + sakin | `///o` | not used below |
| fasila kubra | four mutaharrik + sakin | `////o` | not used below |

The book also notes that the letters tafa'il are built from are called "أحرف التقطيع" and are ten in number (p. 9). Not needed for the analyzer.

## 3. Tafa'il (pp. 9-12)
The book counts ten. Letter strings below are computed from the compositions the book states.

| tafila | composition (book) | letter string |
|---|---|---|
| فعولن | watad majmu' + sabab khafif | `//o/o` |
| فاعلن | sabab khafif + watad majmu' | `/o//o` |
| مفاعيلن | watad majmu' + 2 sabab khafif | `//o/o/o` |
| مفاعلتن | watad majmu' + sabab thaqil + sabab khafif | `//o///o` |
| فاعلاتن (watad mafruq first) | watad mafruq + 2 sabab khafif | `/o//o/o` |
| مستفعلن | 2 sabab khafif + watad majmu' | `/o/o//o` |
| فاع لاتن (sabab first) | sabab khafif + watad majmu' + sabab khafif | `/o//o/o` |
| متفاعلن | sabab thaqil + sabab khafif + watad majmu' | `///o//o` |
| مستفع لن | sabab khafif + watad mafruq + sabab khafif | `/o/o//o` |
| مفعولات | 2 sabab khafif + watad mafruq | `/o/o/o/` |

Notes:
- Several tafa'il have identical letter strings (for example فاعلاتن and فاع لاتن). They differ only in which letters count as "second letter of a sabab", which decides where zihafat may apply (pp. 11-12). The book says the sabab-first forms (فاع لاتن, مستفع لن as used below) occur in Madid, Ramal, Khafif, Mujtathth (Khafif for مستفع لن).
- Zihafat apply only to the second letter of a sabab, never to a watad (p. 12, p. 111). For the tafa'il used below that means: positions 2, 4, 5, 7 of the tafila string, but only when that letter is the second letter of a sabab in that tafila's composition.

## 4. Zihafat and 'ilal (pp. 110-115)
General rules (pp. 111-112, 114-115):
- Zihaf: a change that affects only the second letters of sababs (positions 2, 4, 5, 7). It may occur in the hashw, the 'arud, and the darb. If it occurs in the first verse of a poem it is not required in later verses.
- 'Illa: a change that affects sababs and awtad, only in the 'arud or the darb. If it occurs in the first verse, the poet must keep it in all later verses.
- A zihaf can behave like an 'illa when it is required in the 'arud or darb (examples: qabd in the 'arud of Tawil; khabn in the 'arud of tam Basit).
- An 'illa can behave like a zihaf when it is optional and may also occur in the hashw (examples: tash'ith in Khafif tam; hadhf in some Mutaqarib forms).

Single zihafat (p. 112):
| name | operation | example |
|---|---|---|
| khabn | delete the 2nd sakin letter | فاعلن to فعلن |
| idmar | make the 2nd mutaharrik sakin | متفاعلن to متْفاعلن |
| waqs | delete the 2nd mutaharrik | متفاعلن to مفاعلن |
| tayy | delete the 4th sakin | مستفعلن to مستعلن |
| qabd | delete the 5th sakin | فعولن to فعولُ; مفاعيلن to مفاعلن |
| 'asb | make the 5th mutaharrik sakin | مفاعلتن to مفاعلْتن |
| 'aql | delete the 5th mutaharrik | مفاعلتن to مفاعتن |
| kaff | delete the 7th sakin | مفاعيلن to مفاعيلُ; فاعلاتن to فاعلاتُ |

Double zihafat (p. 112):
| name | operation | example |
|---|---|---|
| khabl | khabn + tayy | مستفعلن to متعلن |
| khazl | idmar + tayy | متفاعلن to متفعلن |
| shakl | khabn + kaff | فاعلاتن to فعلاتُ |
| naqs | 'asb + kaff | مفاعلتن to مفاعلْتُ |

'Ilal by addition (pp. 113; only in majzu' meters, not needed for the tam forms below): tarfil (add a sabab khafif), tadhyil (add a sakin letter to a tafila ending in a watad majmu'), tasbigh (add a sakin letter to a tafila ending in a sabab khafif).

'Ilal by deletion (pp. 113-114):
| name | operation |
|---|---|
| waqf | make the 7th mutaharrik sakin |
| kasf | delete the 7th mutaharrik |
| qasr | delete the sakin of the final sabab khafif and make its mutaharrik sakin |
| qat' | delete the sakin of the final watad majmu' and make the letter before it sakin |
| hadhf | delete the final sabab khafif |
| hadhdh | delete the final watad majmu' |
| salm | delete the final watad mafruq |
| batr | hadhf + qat' |
| qatf | hadhf + 'asb |

Tash'ith (p. 115): delete the first letter of the watad majmu' in فاع لاتن (the book prints the result as فالاتن; its letter string is `/o/o/o`). It is optional and acts like a zihaf. Used in Khafif tam (darb sahih).

## 5. Verse parts (pp. 17-19)
- Sadr: first half. 'Ajuz: second half. 'Arud: last tafila of the sadr (feminine). Darb: last tafila of the 'ajuz (masculine). Hashw: every other tafila.
- Tam: all tafa'il present. Majzu': 'arud and darb deleted. Mashtur: half the verse deleted. Manhuk: two thirds deleted. Mudawwar: the 'arud and the first tafila of the second half share one word.
- Musarra' (tasri'): the 'arud altered to match the darb, usually in the first verse of a poem, to match in meter and rhyme (p. 18).

## 6. Meters (tam forms only)
Only the six meters that appear in the project's corpus are recorded. Majzu', mashtur, manhuk, and other variants of these meters are NOT recorded: return a warning for them.
For each meter: tafila strings per half-verse, then the hashw changes the book allows, then the allowed 'arud and darb. Page references are to the PDF.

### Tawil (pp. 72-75), used tam only (the book says it is used complete as a requirement)
- Per half: `//o/o` `//o/o/o` `//o/o` `//o/o/o` (فعولن مفاعيلن فعولن مفاعيلن).
- Hashw: qabd on فعولن (to `//o/`); qabd on مفاعيلن (to `//o//o`) or kaff on مفاعيلن (to `//o/o/`).
- 'Arud: one form, مفاعلن (qabd of مفاعيلن), `//o//o`. This qabd is required (zihaf acting as 'illa).
- Darb, three forms: sahih `//o/o/o`; maqbud `//o//o` (same as the 'arud); mahdhuf, from hadhf of مفاعيلن, `//o/o` (the book says it becomes فعولن).

### Basit (pp. 87-94), tam
- Per half: `/o/o//o` `/o//o` `/o/o//o` `/o//o` (مستفعلن فاعلن مستفعلن فاعلن).
- Hashw: مستفعلن may take khabn (to `//o//o`), tayy (to `/o///o`), or khabl (to `////o`). فاعلن may take khabn (to `///o`).
- 'Arud: one form, فعلن (khabn of فاعلن), `///o`. This khabn is required.
- Darb, two forms: makhbun `///o`; maqtu' (qat' of فاعلن) `/o/o` (the book writes it as فعْلن).

### Kamil (pp. 29-35), tam
- Per half: `///o//o` ×3 (متفاعلن ×3).
- Hashw: idmar (to `/o/o//o`), waqs (to `//o//o`), khazl (to `/o///o`).
- 'Arud 1: sahiha `///o//o`, with three darbs: sahih `///o//o`; maqtu' `///o/o` (the book writes it as فعلاتن); ahadd mudmar `/o/o` (the book's "متْفا" turning into فعْلن).
- 'Arud 2: hadhdha `///o` (the book's "متفا", turning into فعِلن), with two darbs: ahadd mumathil `///o`; ahadd mudmar `/o/o`.

### Mutaqarib (pp. 60-65), tam
- Per half: `//o/o` ×4 (فعولن ×4).
- Hashw: qabd (to `//o/`).
- 'Arud: sahiha `//o/o` (the only 'arud the book gives for the tam form).
- Darb, four forms: sahih `//o/o`; maqsur (qasr) `//oo`; mahdhuf (hadhf) `//o`; abtar (batr) `/o`.

### Wafir (pp. 22-25), tam
- Per half: `//o///o` ×3 (مفاعلتن ×3).
- Hashw: 'asb (to `//o/o/o`).
- 'Arud: one form, maqtufa (qatf), `//o/o` (the book says it becomes فعولن).
- Darb: one form, the same as the 'arud, `//o/o`.
- The book also lists 'aql and naqs in its Wafir table; their placement beyond the above is not recorded here. Treat 'aql and naqs as UNDECIDED.

### Khafif (pp. 98-105), tam
- Per half: `/o//o/o` `/o/o//o` `/o//o/o` (فاع لاتن مستفع لن فاع لاتن).
- Hashw: فاع لاتن may take khabn (to `///o/o`), kaff (to `/o//o/`), or shakl (to `///o/`). مستفع لن may take khabn (to `//o//o`). Tayy is not allowed on مستفع لن (its 4th letter is part of a watad; p. 12).
- 'Arud, two forms: sahiha `/o//o/o` (the book notes khabn may occur there but is not required); mahdhufa `/o//o` (hadhf).
- Darb, three in total: with 'arud sahiha: sahih `/o//o/o` (tash'ith optional, to `/o/o/o`) or mahdhuf `/o//o`; with 'arud mahdhufa: mahdhuf `/o//o`.

## 7. Not covered (the analyzer must return a warning, not a verdict)
- Any meter other than the six above, and the majzu', mashtur, manhuk, and mukhalla' forms of those six.
- Any 'arud or darb form not listed above.
- 'Aql and naqs in Wafir (see its section).
- Exceptions and poetic licenses (الضرورات الشعرية) that the book mentions in its aims but that were not recorded here.
- Words whose arudi writing is not given by the rules in section 1. In particular, the table in section 1 item 4 is only partly confirmed.
- The final letter of a half-verse when it is mutaharrik (for example the mim with damma ending "والقلمُ"). Section 1 item 6 says a final harakah can be lengthened into a vowel letter (damma to waw), and scanning the Mutanabbi example only works if the final mim is treated as lengthened. The text read does not state whether scanning must always do this. UNDECIDED until the owner confirms it against p. 15 and records the decision here; until then the analyzer should return a warning for verses whose result depends on it.
- Text without full diacritics: meter scanning needs vowels. See the owner's decision on input policy in `maidan-next-steps-for-copilot.md`, section 5.

## 8. Implementation notes (reviewer's suggestions, not rules from the book)
- Suggested procedure: arudi writing (section 1) to a string of letters marked `/` and `o`; then try to match that string against the meter's half-verse strings in section 6, allowing only the hashw changes listed for that meter, and only the listed 'arud and darb forms at the ends.
- Check the sadr against the meter's tafila sequence ending in an allowed 'arud form, and the 'ajuz against the sequence ending in an allowed darb form.
- If matching fails, report which tafila failed and why, as a warning when the cause could be a missing rule (section 7) and as `possible_error` only when the verse is fully covered by the rules above.
