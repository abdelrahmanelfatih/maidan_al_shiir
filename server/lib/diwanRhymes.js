const RAWI_TAXONOMY = [
  ['hamza','ء','hamza'],['alif','ا','alif'],['ba','ب','ba'],['ta','ت','ta'],['tha','ث','tha'],['jim','ج','jim'],
  ['ha','ح','ha'],['kha','خ','kha'],['dal','د','dal'],['dhal','ذ','dhal'],['ra','ر','ra'],['zay','ز','zay'],
  ['sin','س','sin'],['shin','ش','shin'],['sad','ص','sad'],['dad','ض','dad'],['ta-emphatic','ط','ṭa'],
  ['za-emphatic','ظ','ẓa'],['ayn','ع','ayn'],['ghayn','غ','ghayn'],['fa','ف','fa'],['qaf','ق','qaf'],
  ['kaf','ك','kaf'],['lam','ل','lam'],['mim','م','mim'],['nun','ن','nun'],['ha-final','ه','ha'],['waw','و','waw'],['ya','ي','ya']
].map(([slug, arabicName, transliteratedName], displayOrder) => ({
  slug, arabicName, transliteratedName, displayOrder: displayOrder + 1,
  description: 'حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.'
}));
module.exports = { RAWI_TAXONOMY };
