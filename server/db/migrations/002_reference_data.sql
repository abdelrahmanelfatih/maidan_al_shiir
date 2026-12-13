INSERT INTO literary_periods (slug, broad_category, name_ar, name_en, display_order) VALUES
 ('pre_islamic','classical','الجاهلي','Pre-Islamic',1),
 ('islamic','classical','صدر الإسلام','Early Islamic',2),
 ('umayyad','classical','الأموي','Umayyad',3),
 ('abbasid','classical','العباسي','Abbasid',4),
 ('andalusian','classical','الأندلسي','Andalusian',5),
 ('mamluk','post_classical','المملوكي','Mamluk',6),
 ('ottoman','post_classical','العثماني','Ottoman',7),
 ('nahda','modern','عصر النهضة','Nahda',8),
 ('modern','modern','الحديث','Modern',9),
 ('contemporary','contemporary','المعاصر','Contemporary',10),
 ('unknown','unknown','غير معروف','Unknown',11);

INSERT INTO meters (slug, arabic_name, transliterated_name) VALUES
 ('tawil','بحر الطويل','al-Tawil'), ('madid','بحر المديد','al-Madid'), ('basit','بحر البسيط','al-Basit'),
 ('wafir','بحر الوافر','al-Wafir'), ('kamil','بحر الكامل','al-Kamil'), ('hazaj','بحر الهزج','al-Hazaj'),
 ('rajaz','بحر الرجز','al-Rajaz'), ('ramal','بحر الرمل','al-Ramal'), ('sari','بحر السريع','al-Sari'),
 ('munsarih','بحر المنسرح','al-Munsarih'), ('khafif','بحر الخفيف','al-Khafif'), ('mudari','بحر المضارع','al-Mudari'),
 ('muqtadab','بحر المقتضب','al-Muqtadab'), ('mujtath','بحر المجتث','al-Mujtath'),
 ('mutaqarib','بحر المتقارب','al-Mutaqarib'), ('mutadarik','بحر المتدارك','al-Mutadarik');

INSERT INTO themes (slug, name_ar, name_en) VALUES
 ('love','الحب','Love'), ('wisdom','الحكمة','Wisdom'), ('grief','الرثاء','Grief'), ('courage','الشجاعة','Courage'),
 ('nature','الطبيعة','Nature'), ('religion','الدين','Religion'), ('society','المجتمع','Society'), ('identity','الهوية','Identity');
