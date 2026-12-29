// Editorial notes describe historical context, never rules for dating a poem.
// Slugs and Arabic display names remain owned by literary_periods.
const cambridgeEarly = 'https://www.cambridge.org/core/books/arabic-literature-to-the-end-of-the-umayyad-period/D1D6E2D4D6F36EBC849CE1BBC9C0BB20';
const metChronology = 'https://www.metmuseum.org/learn/educators/curriculum-resources/art-of-the-islamic-world/introduction/chronology';
const periods = {
  pre_islamic: {
    kind: 'حقبة أدبية', related: ['islamic'],
    context: 'قبل ظهور الإسلام؛ يتناول تاريخ كامبريدج للأدب العربي الشعر الشفهي في القرن السادس الميلادي.',
    references: [['الأدب العربي حتى نهاية العصر الأموي — كامبريدج', cambridgeEarly]]
  },
  islamic: {
    kind: 'حقبة أدبية', related: ['pre_islamic', 'umayyad'],
    context: 'من سياق القرن السابع الميلادي: الهجرة إلى المدينة سنة ٦٢٢م، ثم الخلافة الراشدة بعد سنة ٦٣٢م.',
    references: [['شبه الجزيرة العربية، ٥٠٠–١٠٠٠م — متحف المتروبوليتان', 'https://www.metmuseum.org/ja/toah/ht/06/wap.html']]
  },
  umayyad: {
    kind: 'حقبة مرتبطة بدولة', related: ['islamic', 'abbasid', 'andalusian'],
    context: 'الخلافة الأموية التي اتخذت دمشق عاصمة لها: ٦٦١–٧٥٠م. لا تشمل هذه التواريخ حكم الأمويين اللاحق في الأندلس.',
    introduction: 'تطوّر الشعر في العصر الأموي مع استمرار تقاليد الشعر العربي السابق للإسلام.',
    references: [
      ['الفن في العصر الأموي — متحف المتروبوليتان', 'https://www.metmuseum.org/essays/the-art-of-the-umayyad-period-661-750'],
      ['الشعر الأموي — سلمى الخضراء الجيوسي، كامبريدج', 'https://www.cambridge.org/core/books/abs/arabic-literature-to-the-end-of-the-umayyad-period/umayyad-poetry/EC7DAA3CE168312E717C6A071060B0E2']
    ]
  },
  abbasid: {
    kind: 'حقبة مرتبطة بدولة', related: ['umayyad', 'andalusian', 'mamluk'],
    context: 'يتناول مجلد كامبريدج عن الأدب العباسي الشعر والنثر من منتصف القرن الثامن إلى القرن الثالث عشر الميلادي، في مركز الدولة وأقاليمها.',
    references: [['تاريخ كامبريدج للأدب العربي — مجلد الأدب العباسي', 'https://www.cambridge.org/core/series/cambridge-history-of-arabic-literature/FB07B6179636DC6D968A127B7B20B80B']]
  },
  andalusian: {
    kind: 'تقليد أدبي إقليمي', related: ['umayyad', 'abbasid', 'mamluk'],
    context: 'الأندلس تقليد إقليمي تعاقبت عليه دول عدة؛ ومن محطاته نزول الجيوش العربية والبربرية في شبه الجزيرة الإيبيرية سنة ٧١١م.',
    introduction: 'كتب شعراء الأندلس القصيدة العربية، وبرز فيها كذلك الموشّح والزجل. تتقاطع هذه التقاليد مع عصور المشرق ولا تأتي بعدها في تسلسل واحد.',
    references: [
      ['أمويو الأندلس — متحف المتروبوليتان', 'https://www.metmuseum.org/de/learn/educators/curriculum-resources/art-of-the-islamic-world/unit-five/chapter-one/the-spanish-umayyads'],
      ['القصيدة في الأدب الأندلسي — كامبريدج', 'https://www.cambridge.org/core/books/abs/literature-of-alandalus/qasida/C8C228DFAA4B09773A7C6AAD9AF7DDEF'],
      ['الموشّح — كامبريدج', 'https://www.cambridge.org/core/books/abs/literature-of-alandalus/muwashshah/701AD3E11076A030B662BB8D2E9C63EE']
    ]
  },
  mamluk: {
    kind: 'حقبة مرتبطة بدولة', related: ['abbasid', 'andalusian', 'ottoman'],
    context: 'سلطنة المماليك في مصر والشام: ١٢٥٠–١٥١٧م. هذا نطاق سياسي لا تاريخٌ لكل نص مصنّف هنا.',
    references: [['التسلسل الزمني للدول — متحف المتروبوليتان', metChronology]]
  },
  ottoman: {
    kind: 'حقبة مرتبطة بدولة', related: ['mamluk', 'nahda'],
    context: 'تزامنت القرون الأخيرة من الدولة العثمانية مع بروز النهضة. لا يدل قيام الدولة على وقت دخول كل إقليم عربي في حكمها.',
    references: [
      ['التسلسل الزمني للدول — متحف المتروبوليتان', metChronology],
      ['النهضة — تاريخ كامبريدج للأدب العربي', 'https://www.cambridge.org/core/books/abs/modern-arabic-literature/revival/84F72DF0036499E4F7E4161853AB12A8']
    ]
  },
  nahda: {
    kind: 'حركة ثقافية وأدبية', related: ['ottoman', 'modern'],
    context: 'يؤرّخ أحد فصول كامبريدج للنهضة تقريبًا من منتصف القرن التاسع عشر إلى نهاية الحرب العالمية الأولى، من غير حدّ زمني قاطع.',
    introduction: 'شهدت هذه الحركة تحوّلات في أشكال النثر، واتّسع التجريب في القوالب الشعرية لاحقًا.',
    references: [['النهضة — تاريخ كامبريدج للأدب العربي', 'https://www.cambridge.org/core/books/abs/modern-arabic-literature/revival/84F72DF0036499E4F7E4161853AB12A8']]
  },
  modern: {
    kind: 'تصنيف أدبي زمني', related: ['nahda', 'contemporary'],
    context: 'من محطات الشعر العربي الحديث بعد الحرب العالمية الثانية اتّساع تجارب الشعر الحر وقصيدة النثر. لا يحدّد ذلك بداية التصنيف، ولا يعني أن كل نص حديث يتبع هذين الشكلين.',
    references: [['الشعر: الحداثيون — تاريخ كامبريدج للأدب العربي', 'https://www.cambridge.org/core/books/abs/modern-arabic-literature/poetry-the-modernists/5C322417E40065BB2B45B5E2E1D2075C']]
  },
  contemporary: { kind: 'تصنيف أدبي زمني', related: ['modern'] }
};

function periodNote(slug) {
  return Object.hasOwn(periods, slug) ? periods[slug] : null;
}

module.exports = { periodNote };
