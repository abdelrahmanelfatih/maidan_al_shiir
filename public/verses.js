// Corpus of Arabic poetry.
// type: "bayt"   → classical two-hemistich verse; uses sadr + ajuz fields.
// type: "stanza" → free verse / prose poetry; uses text field (may contain \n).
// standalone: true  → included in the random pool.
// poet: "—" marks the author's own unpublished work.
const VERSES = [

  // ─── CLASSICAL BAYTS ────────────────────────────────────────────────────────

  {
    id: 1,
    type: "bayt",
    poet: "المتنبي",
    poem: "الخيل والليل والبيداء",
    sadr: "الخيلُ والليلُ والبيداءُ تعرفُني",
    ajuz: "والسيفُ والرمحُ والقرطاسُ والقلمُ",
    standalone: true,
    bahr: "بحر البسيط",
    bahrStatus: "probable",
    rhyme: "مُ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 2,
    type: "bayt",
    poet: "المتنبي",
    poem: "على قدر أهل العزم",
    sadr: "على قدرِ أهلِ العزمِ تأتي العزائمُ",
    ajuz: "وتأتي على قدرِ الكرامِ المكارمُ",
    standalone: true,
    bahr: "بحر الطويل",
    bahrStatus: "probable",
    rhyme: "مُ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 3,
    type: "bayt",
    poet: "المتنبي",
    poem: "ومن نكد الدنيا",
    sadr: "ومن نكدِ الدنيا على الحرِّ أن يرى",
    ajuz: "عدوًّا له ما من صداقتهِ بدُّ",
    standalone: true,
    bahr: "بحر الطويل",
    bahrStatus: "probable",
    rhyme: "دُّ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 4,
    type: "bayt",
    poet: "المتنبي",
    poem: "أنا الذي نظر الأعمى",
    sadr: "أنا الذي نظرَ الأعمى إلى أدبي",
    ajuz: "وأسمعتْ كلماتي من به صممُ",
    standalone: true,
    bahr: "بحر البسيط",
    bahrStatus: "probable",
    rhyme: "مُ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 5,
    type: "bayt",
    poet: "المتنبي",
    poem: "لكل امرئ",
    sadr: "لكلِّ امرئٍ من دهرهِ ما تعوَّدا",
    ajuz: "وعادةُ سيفِ الدولةِ الطعنُ في العدا",
    standalone: true,
    bahr: "بحر الطويل",
    bahrStatus: "probable",
    rhyme: "دا",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 6,
    type: "bayt",
    poet: "امرؤ القيس",
    poem: "معلقة امرئ القيس",
    sadr: "قفا نبكِ من ذكرى حبيبٍ ومنزلِ",
    ajuz: "بسِقطِ اللِّوى بينَ الدَّخولِ فحوملِ",
    standalone: true,
    bahr: "بحر الطويل",
    bahrStatus: "probable",
    rhyme: "لِ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 7,
    type: "bayt",
    poet: "أبو القاسم الشابي",
    poem: "إرادة الحياة",
    sadr: "إذا الشعبُ يومًا أرادَ الحياةَ",
    ajuz: "فلا بدَّ أن يستجيبَ القدرُ",
    standalone: true,
    bahr: "بحر المتقارب",
    bahrStatus: "probable",
    rhyme: "رُ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 8,
    type: "bayt",
    poet: "أبو القاسم الشابي",
    poem: "إرادة الحياة",
    sadr: "ومن لا يُحبُّ صعودَ الجبالِ",
    ajuz: "يعشْ أبدَ الدهرِ بينَ الحُفَرْ",
    standalone: true,
    bahr: "بحر المتقارب",
    bahrStatus: "probable",
    rhyme: "رْ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },

  // ─── أبو ذؤيب الهذلي ────────────────────────────────────────────────────────

  {
    id: 9,
    type: "bayt",
    poet: "أبو ذؤيب الهذلي",
    poem: "قصيدة في رثاء أبنائه",
    sadr: "والنفسُ راغبةٌ إذا رغَّبتَها",
    ajuz: "وإذا تُردُّ إلى قليلٍ تقنعُ",
    standalone: true,
    bahr: "بحر الكامل",
    bahrStatus: "probable",
    rhyme: "عُ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 10,
    type: "bayt",
    poet: "أبو ذؤيب الهذلي",
    poem: "عيون المها",
    sadr: "أمِنَ المنونِ ورَيبِها تتوجَّعُ",
    ajuz: "والدهرُ ليسَ بمعتبٍ من يجزعُ",
    standalone: true,
    bahr: "بحر الكامل",
    bahrStatus: "probable",
    rhyme: "عُ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 11,
    type: "bayt",
    poet: "أبو ذؤيب الهذلي",
    poem: "عيون المها",
    sadr: "والعيشُ ناقصةٌ وكلُّ زيادةٍ",
    ajuz: "حتفٌ يُقرِّبُها وإن لم تُشعِرِ",
    standalone: true,
    bahr: "بحر الكامل",
    bahrStatus: "probable",
    rhyme: "رِ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    needsVerification: true,
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 12,
    type: "bayt",
    poet: "أبو ذؤيب الهذلي",
    poem: "عيون المها",
    sadr: "وإذا المنيةُ أنشبتْ أظفارَها",
    ajuz: "ألفيتَ كلَّ تميمةٍ لا تنفعُ",
    standalone: true,
    bahr: "بحر الكامل",
    bahrStatus: "probable",
    rhyme: "عُ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 13,
    type: "bayt",
    poet: "أبو ذؤيب الهذلي",
    poem: "عيون المها",
    sadr: "وتجلُّدي للشامتينَ أريهمُ",
    ajuz: "أنّي لريبِ الدهرِ لا أتضعضعُ",
    standalone: true,
    bahr: "بحر الكامل",
    bahrStatus: "probable",
    rhyme: "عُ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },

  // ─── المعلقات والجاهليون ────────────────────────────────────────────────────

  {
    id: 14,
    type: "bayt",
    poet: "زهير بن أبي سُلمى",
    poem: "معلقة زهير",
    sadr: "سئمتُ تكاليفَ الحياةِ ومن يعشْ",
    ajuz: "ثمانينَ حولًا لا أبا لكَ يسأمِ",
    standalone: true,
    bahr: "بحر الطويل",
    bahrStatus: "probable",
    rhyme: "مِ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 15,
    type: "bayt",
    poet: "زهير بن أبي سُلمى",
    poem: "معلقة زهير",
    sadr: "ومن يكُ ذا فضلٍ فيبخلْ بفضلهِ",
    ajuz: "على قومهِ يُستغنَ عنهُ ويُذممِ",
    standalone: true,
    bahr: "بحر الطويل",
    bahrStatus: "probable",
    rhyme: "مِ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 16,
    type: "bayt",
    poet: "طرفة بن العبد",
    poem: "معلقة طرفة",
    sadr: "ستُبدي لكَ الأيامُ ما كنتَ جاهلًا",
    ajuz: "ويأتيكَ بالأخبارِ من لم تُزوِّدِ",
    standalone: true,
    bahr: "بحر الطويل",
    bahrStatus: "probable",
    rhyme: "دِ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 17,
    type: "bayt",
    poet: "عنترة بن شداد",
    poem: "معلقة عنترة",
    sadr: "ولقد أبيتُ على الطَّوى وأظلُّهُ",
    ajuz: "حتى أنالَ بهِ كريمَ المأكلِ",
    standalone: true,
    bahr: "بحر الكامل",
    bahrStatus: "probable",
    rhyme: "لِ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 18,
    type: "bayt",
    poet: "عنترة بن شداد",
    poem: "معلقة عنترة",
    sadr: "هلّا سألتِ الخيلَ يا ابنةَ مالكٍ",
    ajuz: "إن كنتِ جاهلةً بما لم تعلمي",
    standalone: true,
    bahr: "بحر الكامل",
    bahrStatus: "probable",
    rhyme: "مِ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 19,
    type: "bayt",
    poet: "لبيد بن ربيعة",
    poem: "معلقة لبيد",
    sadr: "ألا كلُّ شيءٍ ما خلا اللهَ باطلُ",
    ajuz: "وكلُّ نعيمٍ لا محالةَ زائلُ",
    standalone: true,
    bahr: "بحر الطويل",
    bahrStatus: "probable",
    rhyme: "لُ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },

  // ─── العصر العباسي ──────────────────────────────────────────────────────────

  {
    id: 20,
    type: "bayt",
    poet: "أبو تمام",
    poem: "فتح عمورية",
    sadr: "السيفُ أصدقُ إنباءً من الكتبِ",
    ajuz: "في حدِّهِ الحدُّ بينَ الجدِّ واللعبِ",
    standalone: true,
    bahr: "بحر البسيط",
    bahrStatus: "probable",
    rhyme: "بِ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 21,
    type: "bayt",
    poet: "البحتري",
    poem: "وصف الربيع",
    sadr: "أتاكَ الربيعُ الطلقُ يختالُ ضاحكًا",
    ajuz: "منَ الحُسنِ حتى كادَ أن يتكلَّما",
    standalone: true,
    bahr: "بحر الطويل",
    bahrStatus: "probable",
    rhyme: "ما",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 22,
    type: "bayt",
    poet: "أبو العلاء المعري",
    poem: "اللزوميات",
    sadr: "فيا موتُ زُرني إن الحياةَ ذميمةٌ",
    ajuz: "ولا تُعجلَنْ قبلَ التمامِ لِعاذلِ",
    standalone: true,
    bahr: "بحر الطويل",
    bahrStatus: "probable",
    rhyme: "لِ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 23,
    type: "bayt",
    poet: "أبو العلاء المعري",
    poem: "اللزوميات",
    sadr: "غيرُ مُجدٍ في ملَّتي واعتقادي",
    ajuz: "نوحُ باكٍ ولا ترنُّمُ شادي",
    standalone: true,
    bahr: "بحر الخفيف",
    bahrStatus: "probable",
    rhyme: "دِ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },

  // ─── العصر الأندلسي ─────────────────────────────────────────────────────────

  {
    id: 24,
    type: "bayt",
    poet: "ابن زيدون",
    poem: "من أندلسية",
    sadr: "بنتُم وبِنّا فما ابتلَّت جوانحُنا",
    ajuz: "شوقًا إليكم ولا جفَّت مآقينا",
    standalone: true,
    bahr: "بحر البسيط",
    bahrStatus: "probable",
    rhyme: "نا",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 25,
    type: "bayt",
    poet: "لسان الدين ابن الخطيب",
    poem: "جادك الغيث",
    sadr: "جادَكَ الغيثُ إذا الغيثُ هما",
    ajuz: "يا زمانَ الوصلِ بالأندلسِ",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: "سِ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "andalusian",
    source_url: ""
  },

  // ─── الشعر الحديث ───────────────────────────────────────────────────────────

  {
    id: 26,
    type: "bayt",
    poet: "نزار قباني",
    poem: "الحب لا يعرف الحساب",
    sadr: "أنا في الحبِّ لا أُحسنُ نصفَ حبٍّ",
    ajuz: "ولا أُحسنُ أن أُحبَّ إذا أحببتُ إلّا كثيرًا",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "curated",
    verseType: "modern",
    needsVerification: true,
    license: "copyright-protected-likely",
    publicDomainStatus: "unknown",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 27,
    type: "bayt",
    poet: "محمود درويش",
    poem: "على هذه الأرض",
    sadr: "على هذهِ الأرضِ ما يستحقُّ الحياةَ",
    ajuz: "على هذهِ الأرضِ سيِّدةُ الأرضِ",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "curated",
    verseType: "modern",
    license: "copyright-protected-likely",
    publicDomainStatus: "unknown",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 28,
    type: "bayt",
    poet: "محمود درويش",
    poem: "بطاقة هوية",
    sadr: "سجِّلْ… أنا عربيٌّ",
    ajuz: "ورقمُ بطاقتي خمسونَ ألفْ",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "curated",
    verseType: "modern",
    license: "copyright-protected-likely",
    publicDomainStatus: "unknown",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 29,
    type: "bayt",
    poet: "أحمد مطر",
    poem: "لافتات",
    sadr: "لن يموتَ الحرُّ وإن طالَ السجنُ",
    ajuz: "إنَّ الحرَّ حرٌّ خلفَ القضبانِ",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "curated",
    verseType: "modern",
    needsVerification: true,
    license: "copyright-protected-likely",
    publicDomainStatus: "unknown",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 30,
    type: "bayt",
    poet: "إيليا أبو ماضي",
    poem: "الطلاسم",
    sadr: "جئتُ لا أعلمُ من أينَ ولكنّي أتيتُ",
    ajuz: "ولقد أبصرتُ قُدّامي طريقًا فمشيتُ",
    standalone: true,
    bahr: "بحر الرمل",
    bahrStatus: "probable",
    rhyme: "تُ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    license: "copyright-protected-likely",
    publicDomainStatus: "unknown",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 31,
    type: "bayt",
    poet: "إيليا أبو ماضي",
    poem: "كن بلسمًا",
    sadr: "لستَ تدري كم بقلبي من جراحٍ",
    ajuz: "حيَّةٍ تأكلُ نفسي أكلَ نارِ",
    standalone: true,
    bahr: "بحر الرمل",
    bahrStatus: "probable",
    rhyme: "رِ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    license: "copyright-protected-likely",
    publicDomainStatus: "unknown",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 32,
    type: "bayt",
    poet: "جبران خليل جبران",
    poem: "النبي",
    sadr: "أطفالُكم ليسوا أطفالَكم",
    ajuz: "هم أبناءُ الحياةِ المشتاقةِ إلى نفسِها",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "curated",
    verseType: "modern",
    needsVerification: true,
    license: "copyright-protected-likely",
    publicDomainStatus: "unknown",
    languageVariant: "MSA",
    source_url: ""
  },

  // ─── أبيات مشهورة متفرقة ────────────────────────────────────────────────────

  {
    id: 33,
    type: "bayt",
    poet: "الشافعي",
    poem: "ديوان الشافعي",
    sadr: "وما منَ الموتِ مهربٌ لامرئٍ",
    ajuz: "وإن سُدَّتِ الطُّرقُ وأُعطيَ الأمانَا",
    standalone: true,
    bahr: "بحر الوافر",
    bahrStatus: "probable",
    rhyme: "نَا",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    needsVerification: true,
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 34,
    type: "bayt",
    poet: "الشافعي",
    poem: "ديوان الشافعي",
    sadr: "تغرَّبْ عن الأوطانِ في طلبِ العُلا",
    ajuz: "وسافِرْ ففي الأسفارِ خمسُ فوائدِ",
    standalone: true,
    bahr: "بحر الطويل",
    bahrStatus: "probable",
    rhyme: "دِ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 35,
    type: "bayt",
    poet: "ابن القيم",
    poem: "الكافية الشافية",
    sadr: "وإذا أرادَ اللهُ نشرَ فضيلةٍ",
    ajuz: "طُويتْ أتاحَ لها لسانَ حسودِ",
    standalone: true,
    bahr: "بحر الكامل",
    bahrStatus: "probable",
    rhyme: "دِ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    needsVerification: true,
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 36,
    type: "bayt",
    poet: "الحارث بن عبيد",
    poem: "أبيات مشهورة",
    sadr: "وإنّي لأستحيي من اللهِ أن أرى",
    ajuz: "أخا ثقةٍ عندي وأكذبُ آملَهْ",
    standalone: true,
    bahr: "بحر الطويل",
    bahrStatus: "probable",
    rhyme: "لَهْ",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    needsVerification: true,
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 37,
    type: "bayt",
    poet: "المتنبي",
    poem: "في الرثاء",
    sadr: "لكلِّ داءٍ دواءٌ يُستطبُّ بهِ",
    ajuz: "إلّا الحماقةَ أعيتْ من يُداويها",
    standalone: true,
    bahr: "بحر البسيط",
    bahrStatus: "probable",
    rhyme: "ها",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    needsVerification: true,
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 38,
    type: "bayt",
    poet: "المتنبي",
    poem: "في الحكمة",
    sadr: "وإذا لم يكن من الموتِ بدٌّ",
    ajuz: "فمنَ العجزِ أن تكونَ جبانا",
    standalone: true,
    bahr: "بحر الخفيف",
    bahrStatus: "probable",
    rhyme: "نا",
    rhymeStatus: "probable",
    provenance: "curated",
    verseType: "classical",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 39,
    type: "bayt",
    poet: "صلاح عبد الصبور",
    poem: "أحلام الفارس القديم",
    sadr: "منذُ أن كنتُ طفلًا وقلبي حزينٌ",
    ajuz: "ولستُ أدري لمَ القلبُ يحزنُ",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "curated",
    verseType: "modern",
    license: "copyright-protected-likely",
    publicDomainStatus: "unknown",
    languageVariant: "MSA",
    source_url: ""
  },

  // ─── قصائد الشاعر (قصائدك أنت) ─────────────────────────────────────────────
  // type: "stanza" — عروض حر؛ النص كاملًا في حقل text

  {
    id: 100,
    type: "stanza",
    poet: "الشاعر",
    poem: "العصفور",
    text:
      "في القفصِ طيرٌ، وفي عينيهِ نافذةٌ\n" +
      "تُطلُّ منها على الدنيا وما فيها\n\n" +
      "تمرُّ صورُهم من هاتفٍ بيدهِ\n" +
      "كأنَّها العمرُ يمضي ثم يُقصيهِ",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "user_generated",
    verseType: "stanza",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 101,
    type: "stanza",
    poet: "الشاعر",
    poem: "العصفور",
    text:
      "فيمدُّ قلبَهُ نحوَ الناسِ منتظرًا،\n" +
      "ويحسبُ البابَ يومًا سوفَ يُدنيهِ.\n\n" +
      "ولكنْ...\n" +
      "لا أحدٌ يسألُ: أينَ غابَ صاحبُنا؟\n" +
      "ولا أحدٌ يقولُ: تعالَ، نُحييهِ.",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "user_generated",
    verseType: "stanza",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 102,
    type: "stanza",
    poet: "الشاعر",
    poem: "العصفور",
    text:
      "ويغلقُ الشاشةَ السوداءَ في يدهِ،\n" +
      "فيعودُ صمتُهُ القديمُ يُلاقيهِ.\n\n" +
      "والقمرُ خارجَ القفصِ يمرُّ فوقَهُ،\n" +
      "ولا يراهُ أحدٌ.",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "user_generated",
    verseType: "stanza",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 103,
    type: "stanza",
    poet: "الشاعر",
    poem: "العصفور",
    text:
      "فما القفصُ الذي حولَ الجناحينِ هوَ\n" +
      "وحدَهُ الذي أتعبَ الطيرَ وأرداهُ؛\n\n" +
      "ولكنْ أن يرى أبوابَ دنيا واسعةً\n" +
      "ويشعرَ أنَّ مكانَهُ لا يُؤويهِ.",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "user_generated",
    verseType: "stanza",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 104,
    type: "stanza",
    poet: "الشاعر",
    poem: "العصفور",
    text:
      "وإن وجدَ قلبًا يحنُّ إليهِ،\n" +
      "فأضيقُ القفصِ في الدنيا سيكفيهِ.\n\n" +
      "كانَ يريدُ فقط بابًا يُفتحُ لهُ،\n" +
      "وقلبًا يقولُ لهُ يومًا:\n" +
      "تعالَ إلينا... فإنَّ مكانَكَ بيننا.",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "user_generated",
    verseType: "stanza",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 105,
    type: "stanza",
    poet: "الشاعر",
    poem: "سافرتُ وحدي",
    text:
      "سافرتُ وحدي في دربٍ طويلْ\n" +
      "أعدُّ الخطى، والليالي تسيرْ\n\n" +
      "وقفتُ في منتصفِ الطريقْ\n" +
      "وأصواتُهم في داخلي في تدوير\n" +
      "أسائلُ نفسي: من أكونُ أنا؟",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "user_generated",
    verseType: "stanza",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 106,
    type: "stanza",
    poet: "الشاعر",
    poem: "سافرتُ وحدي",
    text:
      "ومشيتُ أكثر… ثم أدركتُ\n" +
      "بأنَّ الكلامَ كثيرٌ يطيرْ\n\n" +
      "ولستُ الحقيقةَ في قولهم\n" +
      "ولكنَّني ما أراهُ أُصيرْ",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "user_generated",
    verseType: "stanza",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 107,
    type: "stanza",
    poet: "الشاعر",
    poem: "سافرتُ وحدي",
    text:
      "فانظرْ لنفسكَ في هدوءٍ\n" +
      "بعيدًا عن كلِّ قولٍ يثيرْ\n\n" +
      "ففي وجهِكَ الصدقُ إن تأمَّلتَ\n" +
      "وفي عينِكَ الحكمُ والتفسيرْ\n\n" +
      "وتذكَّرْ دائمًا حين تراها:\n" +
      "المرآةُ لا تكذبُ، بل إنها تُنيرْ",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "user_generated",
    verseType: "stanza",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 108,
    type: "stanza",
    poet: "الشاعر",
    poem: "منو علّمك",
    text:
      "منو علمك تكره خشونة شعرك؟\n" +
      "منو علمك تكره لون بشرتك؟\n" +
      "لحدي ما بقيت تهرب من روحك\n" +
      "وتفتش في لون ما لونك؟",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "user_generated",
    verseType: "stanza",
    languageVariant: "sudanese_arabic",
    source_url: ""
  },
  {
    id: 109,
    type: "stanza",
    poet: "الشاعر",
    poem: "منو علّمك",
    text:
      "أنت سوداني، ودي ملامحك\n" +
      "ودي لهجتك، ودا صوتك\n" +
      "الحاجة البخلوك تخجل منها\n" +
      "هي ذاتها البتعرّفك\n\n" +
      "لو يوم حاولت تغيّرها\n" +
      "تبقى منو\n" +
      "لو ضيّعت نفسك؟",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "user_generated",
    verseType: "stanza",
    languageVariant: "sudanese_arabic",
    source_url: ""
  },
  {
    id: 110,
    type: "stanza",
    poet: "الشاعر",
    poem: "كيف لي أن أعتاد",
    text:
      "كيفَ لي أن أعتادَ هذا الغيابْ\n" +
      "وأنتِ التي كانتْ تملأُ أيّامي دفئًا بلا حسابْ؟\n\n" +
      "أشتاقُ إليكِ… رغمَ أنَّ بيننا ماضٍ\n" +
      "يوقظُ داخلي ألفَ ارتيابْ",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "user_generated",
    verseType: "stanza",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 111,
    type: "stanza",
    poet: "الشاعر",
    poem: "كيف لي أن أعتاد",
    text:
      "أريدُ فقط… أن أطمئنَّ معكِ دونَ خوفْ\n" +
      "أن أحبَّكِ… دونَ أن أشعرَ أنّني سأفقدُكِ\n" +
      "عندَ أوّلِ منعطفٍ أو خلافْ",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "user_generated",
    verseType: "stanza",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 112,
    type: "stanza",
    poet: "الشاعر",
    poem: "كيف لي أن أعتاد",
    text:
      "ما زلتُ حينَ أراكِ، أشعرُ بشيءٍ يشبهُ النجاةْ\n" +
      "كأنَّ روحي، رغمَ تعبها،\n" +
      "ما زالتْ تجدُ فيكِ بيتًا،\n" +
      "وشيئًا من الحياةْ",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "user_generated",
    verseType: "stanza",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 113,
    type: "stanza",
    poet: "الشاعر",
    poem: "يا إلهي",
    text:
      "يا إلهي… أمرتني أن أُسلِّمَ بالقَدَرْ\n" +
      "وأنا قلبي—رغم إيماني—تعبانٌ ويحتضرْ\n\n" +
      "تعلمُ الشوقَ الذي أضناني، تعلمُ ضعفيَ الذي\n" +
      "كلما قاومتُه… عاد أقوى وانفجرْ",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "user_generated",
    verseType: "stanza",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 114,
    type: "stanza",
    poet: "الشاعر",
    poem: "يا إلهي",
    text:
      "فاهدِ قلبي… لا تُحمِّلني صراعًا لا أرى\n" +
      "آخرَ الدربِ بهِ…\n\n" +
      "واجعلِ الصبرَ يقينًا… لا انتظارًا مُرهقًا\n" +
      "واجعلِ الدمعَ دعاءً… لا اعتراضًا يُحتضرْ",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "user_generated",
    verseType: "stanza",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 115,
    type: "stanza",
    poet: "الشاعر",
    poem: "ما لي أجد نفسي",
    text:
      "ما لي أجدُ نفسي في هذهِ المواقفِ في انزلاقْ\n" +
      "أُعطي الجميعَ، وأنسى نفسي في زحامِ الاختناقْ",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "user_generated",
    verseType: "stanza",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 116,
    type: "stanza",
    poet: "الشاعر",
    poem: "ما لي أجد نفسي",
    text:
      "تعبتُ من كوني الملجأَ… دونَ أن أجدَ لي أيَّ استحقاقْ\n" +
      "ومن كوني الحاضرَ دائمًا…\n" +
      "دونَ أن أجدَ من يبقى حتى آخرِ اتفاقْ",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "user_generated",
    verseType: "stanza",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 117,
    type: "stanza",
    poet: "الشاعر",
    poem: "ما لي أجد نفسي",
    text:
      "وإن كنتُ سأمشي، فلن أمشي هذهِ المرّةِ بانجرافْ\n" +
      "بل بخطوةٍ واعيةٍ،\n" +
      "إمّا أصلُ أو أحفظُ نفسي من الغرقِ في الأعماقْ",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "user_generated",
    verseType: "stanza",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 118,
    type: "stanza",
    poet: "الشاعر",
    poem: "في سكون الليل",
    text:
      "ها أنا ذا في سكونِ الليلِ يحتضنُني\n" +
      "أُخفي الحنينَ وأحزانًا تُبعثرُني\n\n" +
      "أرى الوجوهَ لها كفٌّ تُصافحُها\n" +
      "وأقفُ وحدي… فلا كفٌّ يُصافحُني",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "user_generated",
    verseType: "stanza",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 119,
    type: "stanza",
    poet: "الشاعر",
    poem: "في سكون الليل",
    text:
      "كلُّ الذي أبتغي قلبٌ يُصدِّقُني\n" +
      "وأذنُ صدقٍ إذا ما ضِقتُ تُصغي لي\n\n" +
      "أريدُ روحًا إذا ما الليلُ داهمني\n" +
      "تقولُ: لستَ وحيدًا، إنني معكَ",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "user_generated",
    verseType: "stanza",
    languageVariant: "MSA",
    source_url: ""
  },
  {
    id: 120,
    type: "stanza",
    poet: "الشاعر",
    poem: "في سكون الليل",
    text:
      "سلَّمتُ أمري لإلهِ الودِّ متَّكلًا\n" +
      "فلعلَّ لطفَ إلهي سوفَ يختارُني\n\n" +
      "فإن تأخَّرَ صحبٌ في دروبِهمُ\n" +
      "فاللهُ أولى بمن في القلبِ يسكنُني",
    standalone: true,
    bahr: null,
    bahrStatus: "unknown",
    rhyme: null,
    rhymeStatus: "unknown",
    provenance: "user_generated",
    verseType: "stanza",
    languageVariant: "MSA",
    source_url: ""
  }
];

if (typeof module !== 'undefined' && module.exports) module.exports = VERSES;
