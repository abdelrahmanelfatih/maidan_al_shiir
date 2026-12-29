const PURPOSE_TAXONOMY = [
  ['madh', 'المدح', 'مدح الأشخاص أو الجماعات أو القيم', 'praise'],
  ['hija', 'الهجاء', 'ذمّ شخص أو جماعة أو سلوك', 'satire'],
  ['ritha', 'الرثاء', 'تأبين الميت واستحضار مناقبه والحزن عليه', 'elegy'],
  ['ghazal', 'الغزل', 'التعبير عن الحب والوجد ووصف المحبوب', 'love poetry'],
  ['fakhr', 'الفخر', 'الاعتزاز بالنفس أو النسب أو الجماعة', 'boasting'],
  ['hamasa', 'الحماسة', 'الشجاعة والإقدام والقتال ومكارم البطولة', 'heroic poetry'],
  ['hikma', 'الحكمة', 'التأمل والنصح والأمثال والخبرة الإنسانية', 'wisdom'],
  ['wasf', 'الوصف', 'تصوير الأشخاص أو الأشياء أو الطبيعة أو الوقائع', 'description'],
  ['zuhd', 'الزهد', 'التذكير بفناء الدنيا والتقلل منها', 'ascetic poetry'],
  ['itab', 'العتاب', 'لوم المحبوب أو الصديق مع بقاء الصلة', 'reproach'],
  ['hanin', 'الحنين', 'الشوق إلى الوطن أو الأهل أو الماضي', 'nostalgia'],
  ['khamriyyat', 'الخمريات', 'وصف الخمر ومجالسها وآثارها في الشعر', 'wine poetry']
].map(([slug, arabicName, description, transliteratedName], displayOrder) => ({
  slug, arabicName, description, transliteratedName, displayOrder: displayOrder + 1,
  reference: 'https://drive.uqu.edu.sa/_/asmohamed/files/Adab%20Gahlee.pdf#page=17'
}));

const PURPOSE_BY_SLUG = new Map(PURPOSE_TAXONOMY.map(item => [item.slug, item]));
module.exports = { PURPOSE_TAXONOMY, PURPOSE_BY_SLUG };
