// Run the repository's offline tests against the bundled Playwright browser,
// or the Chromium executable explicitly selected by the developer.
const pw=require('playwright'),fs=require('node:fs');
fs.mkdirSync(require('node:path').join(__dirname,'out'),{recursive:true});
const chromium={launch:options=>pw.chromium.launch({...options,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{})})};
module.exports={chromium};
