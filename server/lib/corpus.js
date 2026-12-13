const { policyFor } = require("./publicationPolicy");

function seedEntries() {
  return require("../data/seed/curated-verses.js");
}

function publishedSeedEntries() {
  return seedEntries().filter(entry => {
    const policy = policyFor(entry);
    return policy.visibility === "public" && policy.publicationStatus === "published";
  });
}

function battleSeedEntries({ mode = "casual" } = {}) {
  if (mode !== "casual") return [];
  return seedEntries().filter(entry => {
    const policy = policyFor(entry);
    return policy.visibility === "public" && policy.publicationStatus === "published"
      && policy.battleEligible;
  });
}

module.exports = { seedEntries, publishedSeedEntries, battleSeedEntries };
